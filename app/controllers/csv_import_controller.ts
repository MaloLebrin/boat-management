import OrganizationService from '#services/organization_service'
import BoatHullService from '#services/boat_hull_service'
import QuotaService from '#services/quota_service'
import CsvImportQueueService from '#services/csv_import_queue_service'
import FeatureFlagService from '#services/feature_flag_service'
import OrganizationPolicy from '#policies/organization_policy'
import { BoatNotFoundError } from '#exceptions/boat_errors'
import { TableFileUnreadableError } from '#exceptions/csv_errors'
import { prepareImportPreview, runImport } from '#services/csv_import_service'
import { parseUploadedTable } from '#services/table_file_parser_service'
import { csvPreviewValidator, csvConfirmValidator } from '#validators/csv_import'
import {
  isBoatScopedImportType,
  type CsvBoatOption,
  type CsvImportGuideProps,
  type CsvImportPreviewData,
  type CsvImportRows,
  type CsvImportType,
  type CsvPreviewRow,
} from '#shared/types/csv'
import {
  CSV_IMPORT_ASYNC_THRESHOLD,
  CSV_IMPORT_MAX_ROWS,
  CSV_IMPORT_PREVIEW_ROWS,
  CSV_IMPORT_QUEUED_STALE_HOURS,
} from '#shared/constants/csv_import'
import PendingImportService from '#services/pending_import_service'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type User from '#models/user'
import type Boat from '#models/boat'
import { BILLING_SETTINGS_PATH } from '#shared/constants/billing'
import { DateTime } from 'luxon'

@inject()
export default class CsvImportController {
  constructor(
    private boatService: BoatHullService,
    private quotaService: QuotaService,
    private importQueueService: CsvImportQueueService,
    private organizationService: OrganizationService,
    private pendingImportService: PendingImportService,
    private featureFlagService: FeatureFlagService
  ) {}

  /**
   * Guide de préparation d'un fichier bateaux ou clients (#872). Contenu
   * statique : colonnes, alias et bornes sont lus côté page dans les
   * constantes partagées que le parse applique. Aucune donnée de
   * l'organisation, donc aucun garde au-delà de l'authentification.
   * `canOpenImport` reprend la règle d'entrée de `show` : sans import ni
   * export, la page ne propose pas un écran qui renverrait sur la facturation.
   */
  async guide({ inertia, auth, bouncer }: HttpContext) {
    const user = await auth.authenticate()
    await this.organizationService.loadForUser(user)

    const importTypes: CsvImportType[] = (await bouncer
      .with(OrganizationPolicy)
      .allows('runImport'))
      ? await this.quotaService.importableTypes(user.organization)
      : []
    const canImport = importTypes.length > 0
    const props: CsvImportGuideProps = {
      canOpenImport: canImport || this.quotaService.canExport(user.organization),
    }
    return inertia.render('settings/import_guide', props)
  }

  /**
   * L'écran `/settings/import` sert **deux** fonctions : les exports CSV
   * (`canExport`, ouvert dès le plan Pro et à tous les rôles) et l'import
   * (admin, avec un palier par type : dépenses dès Pro, historique d'entretien
   * en Entreprise — `CSV_IMPORT_PLAN_FLAGS`). Il reste donc ouvert à qui n'a
   * que les exports — `importTypes` liste les types que le plan **et** le rôle
   * autorisent, `canImport` (au moins un) décide de la section d'import, côté
   * front comme sur les trois routes qui agissent. Personne n'y arrive les
   * mains vides : sans import ni export, on repart sur la facturation avec
   * l'upsell.
   *
   * `?type=expenses&boatId=N` présélectionne le formulaire — c'est le
   * raccourci « Importer des dépenses » de la page budget. Un type inconnu ou
   * non autorisé, ou un bateau hors de la flotte de l'utilisateur, sont
   * simplement ignorés.
   */
  async show({ inertia, session, auth, bouncer, response, i18n, request }: HttpContext) {
    const user = await auth.authenticate()
    await this.organizationService.loadForUser(user)

    // Flag `csvImport` (#1104) : coupé, l'écran reste ouvert pour les exports
    // mais l'import n'est plus proposé — sans upsell, ce n'est pas le plan.
    const importUnavailable = !(await this.featureFlagService.isEnabled(
      'csvImport',
      user.organizationId
    ))
    const importTypes: CsvImportType[] =
      !importUnavailable && (await bouncer.with(OrganizationPolicy).allows('runImport'))
        ? await this.quotaService.importableTypes(user.organization)
        : []
    const canImport = importTypes.length > 0

    if (!importUnavailable && !canImport && !this.quotaService.canExport(user.organization)) {
      session.flash('error', i18n.t('flash.quota.exportExceeded'))
      session.flash('errorAction', BILLING_SETTINGS_PATH)
      return response.redirect(BILLING_SETTINGS_PATH)
    }

    const fleet = await this.boatService.listForUser(user)
    const boats: CsvBoatOption[] = fleet.map((b) => ({ id: b.id, name: b.name }))
    const rawPreview = session.flashMessages.get('importPreview') as string | undefined

    // L'attente fait foi en base depuis #774, plus en session : un `confirm`
    // joué dans un autre onglet laissait `hasPendingImport` à `true` et
    // l'écran proposait de confirmer un import déjà consommé.
    const pendingImport = canImport ? await this.pendingImportService.findForUser(user.id) : null
    // Un import confié au job (#934) n'est plus confirmable : l'écran dit
    // qu'il tourne au lieu de proposer un nouveau fichier.
    const importInProgress = pendingImport?.status === 'queued'
    // Un import en échec est gardé pour le support (#1365) : rien à confirmer.
    const hasPendingImport = pendingImport?.status === 'awaiting_confirmation'

    const { initialType, initialBoatId } = this.readPreselection(request.qs(), boats, importTypes)

    return inertia.render('settings/import', {
      boats,
      canExport: this.quotaService.canExport(user.organization),
      preview: rawPreview ? (JSON.parse(rawPreview) as CsvImportPreviewData) : null,
      hasPendingImport,
      importInProgress,
      canImport,
      importUnavailable,
      importTypes,
      initialType,
      initialBoatId,
    })
  }

  private readPreselection(
    qs: Record<string, unknown>,
    boats: CsvBoatOption[],
    importTypes: CsvImportType[]
  ): { initialType: CsvImportType | null; initialBoatId: number | null } {
    const rawType = typeof qs.type === 'string' ? qs.type : null
    const initialType = (importTypes as readonly string[]).includes(rawType ?? '')
      ? (rawType as CsvImportType)
      : null

    const rawBoatId = typeof qs.boatId === 'string' ? Number(qs.boatId) : Number.NaN
    const initialBoatId = boats.some((b) => b.id === rawBoatId) ? rawBoatId : null

    return { initialType, initialBoatId }
  }

  /**
   * Garde des trois routes qui agissent (#715) : plan **puis** capability
   * `import.run` (admin seul). Avant, seul `middleware.auth()` les couvrait —
   * un `mechanic`, et même un `boat_owner` qui n'a aucune capability,
   * écrivaient en masse dans l'historique d'entretien de n'importe quel bateau
   * de leur organisation.
   *
   * Depuis #872, tous les plans importent au moins leur flotte
   * (`canImportFleet`) : la garde de plan sans type ne refuse plus que
   * l'utilisateur sans organisation, et c'est la capability qui écarte un
   * non-admin — un `mechanic` Starter reçoit le refus de rôle (flash et retour
   * en arrière de Bouncer), plus l'upsell vers la facturation. Le palier du
   * **type** demandé (dépenses dès Pro, historique en Entreprise, clients avec
   * le CRM) se vérifie ensuite par `preview` et `confirm`, une fois le type
   * connu — un admin Pro passe cette garde et se voit refuser un import de
   * maintenance avec le flash dédié, pas un formulaire qui accepte pour rien.
   */
  private async authorizeImport({
    auth,
    bouncer,
  }: Pick<HttpContext, 'auth' | 'bouncer'>): Promise<User> {
    const user = await auth.authenticate()
    await this.organizationService.loadForUser(user)

    await this.quotaService.assertCanImport(user.organization)
    await bouncer.with(OrganizationPolicy).authorize('runImport')

    return user
  }

  async preview({ request, response, session, auth, bouncer, i18n }: HttpContext) {
    const user = await this.authorizeImport({ auth, bouncer })

    const payload = await request.validateUsing(csvPreviewValidator)
    await this.quotaService.assertCanImport(user.organization, payload.type)

    // Le `preview` remplace l'attente de l'utilisateur : sur un import en
    // file (#934), il effacerait les lignes que le job s'apprête à insérer.
    if (await this.importQueueService.hasQueued(user.id)) {
      session.flash('error', i18n.t('flash.csv.importInProgress'))
      return response.redirect('/settings/import')
    }

    // Seuls la maintenance et les dépenses s'écrivent sur un bateau ; la
    // flotte et les clients s'écrivent sur l'organisation (#872).
    let boat: Boat | null = null
    if (isBoatScopedImportType(payload.type)) {
      try {
        boat = await this.boatService.getForUserOrFail(user, payload.boatId ?? 0)
      } catch (error) {
        if (error instanceof BoatNotFoundError) {
          session.flash('error', i18n.t('flash.csv.boatNotFound'))
          return response.redirect('/settings/import')
        }
        throw error
      }
    }

    let table
    try {
      table = await parseUploadedTable(payload.file)
    } catch (error) {
      if (error instanceof TableFileUnreadableError) {
        session.flash('error', i18n.t('flash.csv.fileUnreadable'))
        return response.redirect('/settings/import')
      }
      throw error
    }

    const { previewRows, validRows, totalRows, missingHeaders, tooManyRows, duplicateRows } =
      await prepareImportPreview(payload.type, table, {
        organizationId: user.organization.id,
        boatId: boat?.id ?? null,
      })

    if (tooManyRows) {
      session.flash(
        'error',
        i18n.t('flash.csv.tooManyRows', {
          count: String(totalRows),
          limit: String(CSV_IMPORT_MAX_ROWS),
        })
      )
      return response.redirect('/settings/import')
    }

    if (missingHeaders.length > 0) {
      session.flash(
        'error',
        i18n.t('flash.csv.missingHeaders', { headers: missingHeaders.join(', ') })
      )
      return response.redirect('/settings/import')
    }

    // Plafond de bateaux vérifié **avant** la confirmation (#872) : mieux
    // vaut refuser l'aperçu que laisser confirmer un import voué à l'échec.
    if (payload.type === 'boats') {
      const overflow = await this.quotaService.boatImportOverflow(
        user.organization,
        validRows.length
      )
      if (overflow) {
        session.flash(
          'error',
          i18n.t('flash.csv.boatQuotaExceeded', {
            count: String(validRows.length),
            limit: String(overflow.limit),
            remaining: String(overflow.remaining),
          })
        )
        session.flash('errorAction', BILLING_SETTINGS_PATH)
        return response.redirect('/settings/import')
      }
    }

    const rows: CsvPreviewRow[] = previewRows.slice(0, CSV_IMPORT_PREVIEW_ROWS).map((row) => ({
      line: row.line,
      raw: row.raw,
      status: row.status,
      errors: row.errors.map((error) => ({
        column: error.column,
        message: i18n.t(error.key, error.params),
      })),
    }))

    const previewData: CsvImportPreviewData = {
      type: payload.type,
      boatId: boat?.id ?? null,
      boatName: boat?.name ?? null,
      totalRows,
      validRows: validRows.length,
      invalidRows: totalRows - validRows.length - duplicateRows,
      duplicateRows,
      rows,
    }

    // Les lignes vont en base, pas en session (#774) : avec
    // `SESSION_DRIVER=cookie`, quelques centaines de lignes dépassaient les
    // ~4 Ko d'un cookie, et l'utilisateur obtenait un aperçu correct suivi
    // d'un `confirm` qui ne trouvait rien — sans message expliquant pourquoi.
    // La session ne garde plus que l'identifiant.
    const pending = await this.pendingImportService.replaceForUser({
      userId: user.id,
      organizationId: user.organization.id,
      boatId: boat?.id ?? null,
      type: payload.type,
      // `prepareImportPreview` renvoie l'union ; la colonne `type` écrite
      // juste au-dessus dit laquelle des deux formes ces lignes ont.
      rows: validRows as CsvImportRows,
    })

    session.put('pendingImportId', pending.id)
    session.put('hasPendingImport', true)
    session.flash('importPreview', JSON.stringify(previewData))

    return response.redirect('/settings/import')
  }

  async confirm({ request, response, session, auth, bouncer, i18n }: HttpContext) {
    const user = await this.authorizeImport({ auth, bouncer })

    await request.validateUsing(csvConfirmValidator)

    const pendingId = session.get('pendingImportId')
    // La propriété se prouve en base, pas par la seule session : un
    // identifiant recopié ne doit pas confirmer l'import d'autrui.
    const pending =
      typeof pendingId === 'number'
        ? await this.pendingImportService.findOwned(pendingId, user.id)
        : null

    // En échec (#1365), l'attente ne sert plus qu'au support : le client repart
    // d'un nouvel aperçu, qui la remplace.
    if (!pending || pending.status === 'failed') {
      session.flash('error', i18n.t('flash.csv.previewExpired'))
      return response.redirect('/settings/import')
    }

    // Double clic, ou confirmation depuis un autre onglet : l'import est déjà
    // confié au job.
    if (pending.status === 'queued') {
      session.flash('error', i18n.t('flash.csv.importInProgress'))
      return response.redirect('/settings/import')
    }

    // Doublons et plafond ont été vérifiés contre l'organisation de l'aperçu :
    // un utilisateur qui a changé d'organisation depuis n'écrit pas dans la
    // nouvelle (#872). L'attente est supprimée, l'erreur traduite par le handler.
    await this.pendingImportService.assertSameOrganization(pending, user.organization.id)

    // Le type en attente se re-vérifie pour son propre compte : une
    // prévisualisation préparée avant un changement de plan ne doit pas
    // écrire un historique que le plan courant refuse.
    await this.quotaService.assertCanImport(user.organization, pending.type)
    // La flotte a pu grossir depuis l'aperçu (#872). Refus rapide ici, avant
    // une éventuelle mise en file ; le contrôle qui fait foi est rejoué sous
    // verrou dans `BoatImportService.importRows`.
    if (pending.type === 'boats') {
      await this.quotaService.assertCanAddBoats(user.organization, pending.rows.length)
    }

    let boat: Boat | null = null
    if (pending.boatId !== null) {
      try {
        boat = await this.boatService.getForUserOrFail(user, pending.boatId)
      } catch (error) {
        if (error instanceof BoatNotFoundError) {
          session.flash('error', i18n.t('flash.csv.boatNotFound'))
          return response.redirect('/settings/import')
        }
        throw error
      }
    }
    const organizationId = pending.organizationId ?? boat?.organizationId ?? user.organization.id

    // Au-delà du seuil, l'import quitte la requête HTTP (#934) : le job
    // l'exécute et notifie le demandeur à la fin.
    if (pending.rows.length > CSV_IMPORT_ASYNC_THRESHOLD) {
      await this.importQueueService.queue(pending, organizationId)
      session.forget('pendingImportId')
      session.forget('hasPendingImport')
      session.flash('success', i18n.t('flash.csv.queued', { count: String(pending.rows.length) }))
      return response.redirect('/settings/import')
    }

    await runImport(
      pending.type,
      { organizationId, userId: user.id, boatId: boat?.id ?? null },
      pending.rows,
      i18n
    )

    const importedCount = pending.rows.length
    await this.pendingImportService.discard(pending)
    session.forget('pendingImportId')
    session.forget('hasPendingImport')
    session.flash('success', i18n.t('flash.csv.imported', { count: String(importedCount) }))
    return response.redirect('/settings/import')
  }

  async cancel({ response, session, auth, bouncer, i18n }: HttpContext) {
    const user = await this.authorizeImport({ auth, bouncer })

    // Un import en file ne s'annule pas — le job peut être en pleine
    // transaction — sauf s'il attend depuis plus de
    // `CSV_IMPORT_QUEUED_STALE_HOURS` : le worker est alors probablement
    // arrêté, et c'est la seule sortie de l'écran (#934).
    const staleBefore = DateTime.now().minus({ hours: CSV_IMPORT_QUEUED_STALE_HOURS })
    if (await this.importQueueService.hasQueued(user.id, staleBefore)) {
      session.flash('error', i18n.t('flash.csv.importInProgress'))
      return response.redirect('/settings/import')
    }

    await this.pendingImportService.clearForUser(user.id)
    session.forget('pendingImportId')
    session.forget('hasPendingImport')
    return response.redirect('/settings/import')
  }
}

import { ImportOrganizationChangedError } from '#exceptions/csv_errors'
import PendingImport from '#models/pending_import'
import type { PendingImportInput } from '#shared/types/csv'
import { inject } from '@adonisjs/core'

/**
 * Attentes d'import CSV (#774) : les lignes validées par le `preview`
 * attendent en base la confirmation de l'utilisateur. Une attente au plus par
 * utilisateur. Sorti de `CsvImportController` (#1066) : le controller ne
 * touche plus au modèle.
 *
 * La mise en file (`queued`, #934) reste dans `CsvImportQueueService`.
 */
@inject()
export default class PendingImportService {
  /** L'attente de l'utilisateur, ou `null`. */
  async findForUser(userId: number): Promise<PendingImport | null> {
    return await PendingImport.query().where('userId', userId).first()
  }

  /**
   * L'attente `id` si elle appartient à `userId`. La propriété se prouve en
   * base, pas par la seule session : un identifiant recopié ne doit pas
   * confirmer l'import d'autrui.
   */
  async findOwned(id: number, userId: number): Promise<PendingImport | null> {
    return await PendingImport.query().where('id', id).where('userId', userId).first()
  }

  /** Remplace l'attente de l'utilisateur par une nouvelle. */
  async replaceForUser(input: PendingImportInput): Promise<PendingImport> {
    await this.clearForUser(input.userId)
    return await PendingImport.create({
      userId: input.userId,
      organizationId: input.organizationId,
      boatId: input.boatId,
      type: input.type,
      rows: input.rows,
    })
  }

  /**
   * L'attente a été préparée contre une autre organisation que celle du
   * demandeur aujourd'hui (#872) : doublons et plafond n'ont pas été vérifiés
   * pour la nouvelle. L'attente est supprimée et l'import refusé. Une attente
   * antérieure à la colonne (`organizationId` nul) passe.
   */
  async assertSameOrganization(pending: PendingImport, organizationId: number): Promise<void> {
    if (pending.organizationId === null || pending.organizationId === organizationId) return
    await pending.delete()
    throw new ImportOrganizationChangedError()
  }

  /** Supprime une attente consommée par un import synchrone. */
  async discard(pending: PendingImport): Promise<void> {
    await pending.delete()
  }

  /** Supprime l'attente de l'utilisateur, s'il en a une. */
  async clearForUser(userId: number): Promise<void> {
    await PendingImport.query().where('userId', userId).delete()
  }
}

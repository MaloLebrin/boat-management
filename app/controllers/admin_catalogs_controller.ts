import AdminCatalogService from '#services/admin_catalog_service'
import AdminCatalogWriteService from '#services/admin_catalog_write_service'
import { ADMIN_CATALOG_DEFAULT_KIND } from '#shared/constants/admin_catalog'
import { countryOptions } from '#shared/helpers/countries'
import type { PlatformAdminActor } from '#shared/types/admin'
import type {
  AdminCatalogFormProps,
  AdminCatalogKind,
  AdminCatalogsIndexProps,
  AdminCatalogValues,
  AdminSharedCatalogKind,
} from '#shared/types/admin_catalog'
import { toAdminCatalogEntry } from '#transformers/admin_catalog_transformer'
import { adminCatalogValidators } from '#validators/admin_catalog'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Back-office plateforme : référentiels partagés par tous les clients, à
 * consulter, corriger et compléter (#1362). Monté derrière
 * `middleware.platformAdmin()` — 404 pour tout autre visiteur. Le segment
 * `:kind` est borné par la route ; les ports, qui appartiennent aux
 * organisations, n'ont pas de route d'écriture.
 */
@inject()
export default class AdminCatalogsController {
  constructor(
    private adminCatalogService: AdminCatalogService,
    private adminCatalogWriteService: AdminCatalogWriteService
  ) {}

  async index({ inertia, params, request }: HttpContext) {
    const kind: AdminCatalogKind = params.kind ?? ADMIN_CATALOG_DEFAULT_KIND
    const filters = this.adminCatalogService.normalizeFilters(request.qs())
    const [entries, parents] = await Promise.all([
      this.adminCatalogService.search(kind, filters),
      this.adminCatalogService.parentOptions(kind, { usedOnly: true }),
    ])
    const props: AdminCatalogsIndexProps = {
      kind,
      entries,
      // La page servie peut différer de la page demandée (au-delà de la dernière).
      filters: { ...filters, page: entries.meta.currentPage },
      parents,
    }
    return inertia.render('admin/catalogs/index', props)
  }

  async create({ inertia, i18n, params, request }: HttpContext) {
    const kind: AdminSharedCatalogKind = params.kind
    const props: AdminCatalogFormProps = {
      kind,
      entry: null,
      parents: await this.adminCatalogService.parentOptions(kind, { usedOnly: false }),
      parentId: this.adminCatalogService.parentId(request.qs().parent),
      countryOptions: countryOptions(i18n.locale),
    }
    return inertia.render('admin/catalogs/form', props)
  }

  async store(ctx: HttpContext) {
    const kind: AdminSharedCatalogKind = ctx.params.kind
    const { parentId, ...values } = (await ctx.request.validateUsing(
      adminCatalogValidators[kind].create
    )) as AdminCatalogValues & { parentId?: number }
    const name = await this.adminCatalogWriteService.create(
      kind,
      { parentId, values },
      this.#actor(ctx)
    )
    ctx.session.flash('success', ctx.i18n.t('flash.admin.catalogs.created', { name }))
    // La liste s'ouvre sur l'entrée ajoutée.
    return ctx.response.redirect().withQs({ q: name }).toRoute('admin.catalogs.index', { kind })
  }

  async edit({ inertia, i18n, params }: HttpContext) {
    const kind: AdminSharedCatalogKind = params.kind
    const id = Number(params.id)
    const [row, values] = await Promise.all([
      this.adminCatalogService.find(kind, id),
      this.adminCatalogWriteService.values(kind, id),
    ])
    const props: AdminCatalogFormProps = {
      kind,
      entry: toAdminCatalogEntry(row, values),
      parents: [],
      parentId: row.parentId,
      countryOptions: countryOptions(i18n.locale),
    }
    return inertia.render('admin/catalogs/form', props)
  }

  async update(ctx: HttpContext) {
    const kind: AdminSharedCatalogKind = ctx.params.kind
    const values = (await ctx.request.validateUsing(
      adminCatalogValidators[kind].update
    )) as AdminCatalogValues
    await this.adminCatalogWriteService.update(
      kind,
      Number(ctx.params.id),
      values,
      this.#actor(ctx)
    )
    ctx.session.flash('success', ctx.i18n.t('flash.admin.catalogs.updated'))
    return ctx.response.redirect().back()
  }

  #actor({ auth, request }: HttpContext): PlatformAdminActor {
    return { userId: auth.getUserOrFail().id, ipAddress: request.ip() }
  }
}

import OrganizationService from '#services/organization_service'
import ClientPolicy from '#policies/client_policy'
import ClientService from '#services/client_service'
import { ClientNotFoundError } from '#exceptions/client_errors'
import MediaService from '#services/media_service'
import { MediaNotFoundError } from '#exceptions/media_errors'
import QuotaService from '#services/quota_service'
import { QuotaExceededError, quotaFlashKey } from '#exceptions/quota_errors'
import { CloudinaryFolders, CloudinaryService } from '#services/cloudinary_service'
import { storeBoatDocumentsValidator } from '#validators/media'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type Client from '#models/client'
import type Organization from '#models/organization'
import { BILLING_SETTINGS_PATH } from '#shared/constants/billing'
import type User from '#models/user'
import { contentDisposition } from '#shared/helpers/content_disposition'
import { contentTypeForMediaFormat } from '#shared/constants/media'

@inject()
export default class ClientMediaController {
  constructor(
    private clientService: ClientService,
    private mediaService: MediaService,
    private cloudinaryService: CloudinaryService,
    private quotaService: QuotaService,
    private organizationService: OrganizationService
  ) {}

  /**
   * Loads the org (asserting the Enterprise gate) and the org-scoped client, or
   * flashes + redirects and returns null. Mirrors the guards of ClientsController.
   */
  private async loadClient(
    ctx: Pick<HttpContext, 'auth' | 'session' | 'response' | 'i18n' | 'params'>
  ): Promise<{ user: User; org: Organization; client: Client } | null> {
    const user = ctx.auth.getUserOrFail()
    await this.organizationService.loadForUser(user)

    try {
      await this.quotaService.assertCanManageClients(user.organization)
    } catch (error) {
      if (error instanceof QuotaExceededError) {
        ctx.session.flash('error', ctx.i18n.t(quotaFlashKey(error)))
        ctx.response.redirect(BILLING_SETTINGS_PATH)
        return null
      }
      throw error
    }

    const org = user.organization
    try {
      const client = await this.clientService.getForOrganizationOrFail(org, Number(ctx.params.id))
      return { user, org, client }
    } catch (error) {
      if (error instanceof ClientNotFoundError) {
        ctx.session.flash('error', ctx.i18n.t('flash.clients.notFound'))
        ctx.response.redirect('/clients')
        return null
      }
      throw error
    }
  }

  async storeDocument({ request, response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.loadClient({ auth, session, response, i18n, params })
    if (!loaded) return

    const { user, org, client } = loaded
    await bouncer.with(ClientPolicy).authorize('update')

    const payload = await request.validateUsing(storeBoatDocumentsValidator)

    const { uploaded, failed } = await this.mediaService.uploadMany(
      user,
      payload.files,
      {
        folder: CloudinaryFolders.clientDocuments(org.slug, client.id),
        entityType: 'client',
        entityId: client.id,
        kind: 'document',
        caption: payload.caption ?? null,
      },
      org
    )

    if (failed.length === 0) {
      session.flash(
        'success',
        i18n.t('flash.clients.documentsAdded', { count: String(uploaded.length) })
      )
    } else if (uploaded.length > 0) {
      session.flash(
        'success',
        i18n.t('flash.clients.documentsAddedPartial', {
          succeeded: String(uploaded.length),
          failed: String(failed.length),
        })
      )
    } else {
      session.flash('error', i18n.t('flash.clients.documentsAddFailed'))
    }
    response.redirect(`/clients/${client.id}`)
  }

  async destroy({ response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.loadClient({ auth, session, response, i18n, params })
    if (!loaded) return

    const { org, client } = loaded
    await bouncer.with(ClientPolicy).authorize('update')

    try {
      await this.mediaService.deleteForEntity(Number(params.mediaId), 'client', client.id, org)
    } catch (error) {
      if (error instanceof MediaNotFoundError) {
        response.redirect(`/clients/${client.id}`)
        return
      }
      throw error
    }

    session.flash('success', i18n.t('flash.clients.documentDeleted'))
    response.redirect(`/clients/${client.id}`)
  }

  async downloadMedia({ response, auth, params, bouncer, session, i18n }: HttpContext) {
    await auth.authenticate()
    const loaded = await this.loadClient({ auth, session, response, i18n, params })
    if (!loaded) return

    const { client } = loaded
    // Permis, pièce d'identité : même seuil que la fiche client (#846). Le
    // scoping organisation de `loadClient` ne suffit pas — un mechanic est de
    // la même organisation, mais le CRM lui est fermé.
    await bouncer.with(ClientPolicy).authorize('view')

    const media = await this.mediaService.getForEntity(Number(params.mediaId), 'client', client.id)

    if (!media) {
      response.redirect(`/clients/${client.id}`)
      return
    }

    const resourceType = media.format === 'pdf' ? 'raw' : 'image'
    const buffer = await this.cloudinaryService.downloadAsBuffer(
      media.cloudinaryPublicId,
      resourceType,
      media.format
    )

    // `attachment` (défaut, pas d'`inline`) fait partie de la garde (#784).
    // Le type vient de l'allowlist sur `media.format`, jamais de Cloudinary.
    // Avant un aperçu dans le navigateur, revoir `contentTypeForMediaFormat`.
    response.header('Content-Type', contentTypeForMediaFormat(media.format))
    response.header(
      'Content-Disposition',
      contentDisposition(`${media.originalFilename}.${media.format}`)
    )
    return response.send(buffer)
  }
}

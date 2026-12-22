import { stat } from 'node:fs/promises'
import { MediaNotFoundError } from '#exceptions/media_errors'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import type { MediaEntityType, MediaKind } from '#shared/constants/media'
import type { UploadMediaPayload } from '#shared/types/media'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import Media from '#models/media'
import type Organization from '#models/organization'
import User from '#models/user'
import { CloudinaryService } from '#services/cloudinary_service'
import QuotaService from '#services/quota_service'

export type { UploadMediaPayload }

export function resourceTypeFromKind(kind: MediaKind, format?: string): 'image' | 'raw' {
  if (kind === 'photo') return 'image'
  if (format === 'pdf') return 'raw'
  return 'raw'
}

@inject()
export default class MediaService {
  constructor(
    private cloudinary: CloudinaryService,
    private quotaService: QuotaService
  ) {}

  async upload(
    user: User,
    file: MultipartFile,
    payload: UploadMediaPayload,
    org?: Organization
  ): Promise<Media> {
    // Guard: org absent for a non-user entity means a caller forgot to pass it — log a warning.
    if (!org && payload.entityType !== 'user') {
      logger.warn(
        { entityType: payload.entityType, entityId: payload.entityId },
        'MediaService.upload called without org for a non-user entity — storage quota not enforced'
      )
    }

    // assertCanUpload uses the pre-upload size as an optimistic guard; the counter is updated
    // with uploaded.bytes (post-Cloudinary, after potential PDF compression). For compressed PDFs
    // the guard may be slightly conservative, but this avoids uploading a file that is certain to
    // exceed the limit.
    //
    // #764 — `file.size` peut valoir 0 quand l'analyse multipart ne l'a pas
    // renseignée. La garde était alors **sautée**, et un fichier de taille
    // inconnue partait chez Cloudinary sans contrôle préalable. On mesure
    // désormais le fichier temporaire plutôt que de renoncer : le repli sur 0
    // ne vaut que si le chemin est illisible, auquel cas l'envoi échouera de
    // toute façon juste après.
    if (org && payload.entityType !== 'user') {
      const size = file.size || (await measureTmpFile(file.tmpPath))
      if (size) {
        this.quotaService.assertCanUpload(org, size)
      }
    }

    const resourceType = resourceTypeFromKind(payload.kind)

    const uploaded =
      resourceType === 'image'
        ? await this.cloudinary.uploadImage(file, payload.folder)
        : await this.cloudinary.uploadDocument(file, payload.folder)

    const position = await this.nextPosition(payload.entityType, payload.entityId)

    const media = await Media.create({
      entityType: payload.entityType,
      entityId: payload.entityId,
      organizationId: org?.id ?? user.organizationId,
      kind: payload.kind,
      cloudinaryPublicId: uploaded.publicId,
      secureUrl: uploaded.secureUrl,
      originalFilename: uploaded.originalFilename,
      format: uploaded.format,
      bytes: uploaded.bytes,
      width: uploaded.width ?? null,
      height: uploaded.height ?? null,
      position,
      caption: payload.caption?.trim() || null,
      uploadedById: user.id,
    })

    // Update storage usage after successful upload
    if (org && payload.entityType !== 'user') {
      await this.quotaService.updateStorageUsed(org, uploaded.bytes)
    }

    return media
  }

  /**
   * Uploads files one at a time so a failure partway through (quota exceeded,
   * a single corrupt file) doesn't discard files that already succeeded.
   * Sequential, not parallel: `updateStorageUsed` refreshes `org` in place
   * after each upload, so the next iteration's quota check sees the up-to-date
   * usage instead of a stale snapshot.
   */
  async uploadMany(
    user: User,
    files: MultipartFile[],
    payload: UploadMediaPayload,
    org?: Organization
  ): Promise<{ uploaded: Media[]; failed: Array<{ filename: string; reason: string }> }> {
    const uploaded: Media[] = []
    const failed: Array<{ filename: string; reason: string }> = []

    for (const file of files) {
      try {
        uploaded.push(await this.upload(user, file, payload, org))
      } catch (error) {
        failed.push({
          filename: file.clientName,
          reason: error instanceof Error ? error.message : 'Unknown error',
        })
      }
    }

    return { uploaded, failed }
  }

  /**
   * Archive un document produit par l'app (PDF d'état des lieux signé, #889).
   * Il compte dans le stockage de l'organisation, mais un quota plein ne
   * bloque pas la signature : le document fait foi, il doit exister.
   */
  async storeGeneratedDocument(
    user: User,
    buffer: Buffer,
    filename: string,
    payload: Omit<UploadMediaPayload, 'kind'>,
    org: Organization
  ): Promise<Media> {
    const uploaded = await this.cloudinary.uploadBuffer(buffer, filename, payload.folder)
    const position = await this.nextPosition(payload.entityType, payload.entityId)

    const media = await Media.create({
      entityType: payload.entityType,
      entityId: payload.entityId,
      organizationId: org.id,
      kind: 'document',
      cloudinaryPublicId: uploaded.publicId,
      secureUrl: uploaded.secureUrl,
      originalFilename: uploaded.originalFilename,
      format: uploaded.format,
      bytes: uploaded.bytes,
      width: null,
      height: null,
      position,
      caption: payload.caption?.trim() || null,
      uploadedById: user.id,
    })

    await this.quotaService.updateStorageUsed(org, uploaded.bytes)
    return media
  }

  async listForEntity(entityType: MediaEntityType, entityId: number): Promise<Media[]> {
    return await Media.query()
      .where('entityType', entityType)
      .where('entityId', entityId)
      .orderBy('position', 'asc')
  }

  /**
   * Gets a media by ID for a specific entity or returns null.
   */
  async getForEntity(
    mediaId: number,
    entityType: MediaEntityType,
    entityId: number
  ): Promise<Media | null> {
    return await Media.query()
      .where('id', mediaId)
      .where('entityType', entityType)
      .where('entityId', entityId)
      .first()
  }

  async deleteForEntity(
    mediaId: number,
    entityType: MediaEntityType,
    entityId: number,
    org: Organization | null
  ): Promise<MediaKind> {
    const media = await Media.query()
      .where('id', mediaId)
      .where('entityType', entityType)
      .where('entityId', entityId)
      .first()
    if (!media) throw new MediaNotFoundError()

    if (org === null && media.entityType !== 'user') {
      logger.warn(
        { mediaId, entityType: media.entityType },
        'MediaService.deleteForEntity called without org — storage quota not decremented'
      )
    }

    const bytes = media.bytes ?? 0

    await this.cloudinary.deleteFile(
      media.cloudinaryPublicId,
      resourceTypeFromKind(media.kind, media.format)
    )
    await media.delete()

    if (org !== null) {
      await this.quotaService.updateStorageUsed(org, -bytes)
    }
    return media.kind
  }

  /**
   * Supprime tous les médias d'une entité : Cloudinary, puis lignes et quota.
   *
   * Renvoie `false` si Cloudinary a échoué alors que des médias existent : leurs
   * lignes et le quota sont gardés (#1236). Une entité supprimée ensuite les
   * laisse à la réconciliation (#859) ; un appelant qui **garde** l'entité doit
   * traiter ce `false`, rien d'autre ne les reprendrait.
   */
  async deleteAllForEntity(
    entityType: MediaEntityType,
    entityId: number,
    folderPath: string,
    org: Organization | null
  ): Promise<boolean> {
    if (org === null) {
      logger.warn(
        { entityType, entityId },
        'MediaService.deleteAllForEntity called without org — storage quota not decremented'
      )
    }

    try {
      await this.cloudinary.deleteFolder(folderPath)
    } catch (err) {
      logger.warn(
        { entityType, entityId, folderPath, err },
        'MediaService.deleteAllForEntity: Cloudinary deletion failed — media rows kept'
      )
      const kept = await Media.query()
        .where('entityType', entityType)
        .where('entityId', entityId)
        .select('id')
        .first()
      return kept === null
    }

    const totalBytes = await db.transaction(async (trx) => {
      const medias = await Media.query({ client: trx })
        .where('entityType', entityType)
        .where('entityId', entityId)
        .select('bytes')
      const bytes = medias.reduce((sum, m) => sum + (m.bytes ?? 0), 0)
      await Media.query({ client: trx })
        .where('entityType', entityType)
        .where('entityId', entityId)
        .delete()
      return bytes
    })

    if (org !== null && totalBytes > 0) {
      await this.quotaService.updateStorageUsed(org, -totalBytes)
    }
    return true
  }

  async reorder(mediaIds: number[]): Promise<void> {
    await db.transaction(async (trx) => {
      for (const [index, id] of mediaIds.entries()) {
        await Media.query({ client: trx }).where('id', id).update({ position: index })
      }
    })
  }

  /**
   * Remplace l'avatar d'un utilisateur (#1060).
   *
   * Cloudinary ne connaît pas le rollback : l'ordre des appels porte seul la
   * cohérence. Le nouveau fichier est envoyé **avant** la transaction, l'ancien
   * supprimé **après** le commit. Un envoi qui échoue ne touche donc ni la
   * base ni l'ancien fichier ; une transaction qui échoue laisse l'ancien
   * avatar en place et retire le fichier qu'on venait d'envoyer.
   */
  async replaceAvatar(user: User, file: MultipartFile, folder: string): Promise<Media> {
    const uploaded = await this.cloudinary.uploadImage(file, folder)

    let replacedPublicIds: string[]
    let media: Media
    try {
      const committed = await db.transaction(async (trx) => {
        // Verrou sur l'utilisateur, pas sur ses médias : un `FOR UPDATE` sur
        // zéro ligne ne retient rien, et deux premiers avatars envoyés en même
        // temps laisseraient deux lignes.
        await User.query({ client: trx }).where('id', user.id).forUpdate().select('id').first()

        const existing = await Media.query({ client: trx })
          .where('entityType', 'user')
          .where('entityId', user.id)
          .where('kind', 'photo')

        for (const previous of existing) {
          await previous.useTransaction(trx).delete()
        }

        const created = await Media.create(
          {
            entityType: 'user',
            entityId: user.id,
            organizationId: user.organizationId,
            kind: 'photo',
            cloudinaryPublicId: uploaded.publicId,
            secureUrl: uploaded.secureUrl,
            originalFilename: uploaded.originalFilename,
            format: uploaded.format,
            bytes: uploaded.bytes,
            width: uploaded.width ?? null,
            height: uploaded.height ?? null,
            position: 0,
            caption: null,
            uploadedById: user.id,
          },
          { client: trx }
        )

        return { created, publicIds: existing.map((previous) => previous.cloudinaryPublicId) }
      })
      media = committed.created
      replacedPublicIds = committed.publicIds
    } catch (error) {
      await this.deleteCloudinaryFileQuietly(uploaded.publicId, 'replaceAvatar: rollback cleanup')
      throw error
    }

    for (const publicId of replacedPublicIds) {
      await this.deleteCloudinaryFileQuietly(publicId, 'replaceAvatar: previous avatar cleanup')
    }

    return media
  }

  /**
   * Suppression Cloudinary qui ne doit pas faire échouer l'appelant : la base
   * est déjà dans son état final, un fichier resté chez Cloudinary n'est
   * qu'un orphelin — signalé dans les logs.
   */
  private async deleteCloudinaryFileQuietly(publicId: string, context: string): Promise<void> {
    try {
      await this.cloudinary.deleteFile(publicId, 'image')
    } catch (err) {
      logger.warn({ publicId, err }, `MediaService.${context} failed — orphaned Cloudinary file`)
    }
  }

  private async nextPosition(entityType: MediaEntityType, entityId: number): Promise<number> {
    const result = await Media.query()
      .where('entityType', entityType)
      .where('entityId', entityId)
      .max('position as maxPosition')
      .first()

    const max = result?.$extras.maxPosition as number | string | null | undefined
    return max === null || max === undefined ? 0 : Number(max) + 1
  }
}

/**
 * Taille réelle du fichier temporaire, quand l'analyse multipart n'a pas
 * renseigné `file.size` (#764). Rend `0` si le chemin est absent ou illisible.
 */
async function measureTmpFile(tmpPath: string | undefined): Promise<number> {
  if (!tmpPath) return 0
  try {
    const stats = await stat(tmpPath)
    return stats.size
  } catch {
    return 0
  }
}

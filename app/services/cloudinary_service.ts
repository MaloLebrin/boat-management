import cloudinary from '#config/cloudinary'
import {
  CloudinaryDownloadError,
  MissingTmpPathError,
  PdfCompressionTimeoutError,
} from '#exceptions/media_errors'
import { PdfService } from '#services/pdf_service'
import type { CloudinaryUploadOptions } from '#shared/types/media'
import { inject } from '@adonisjs/core'
import type { UploadApiResponse } from 'cloudinary'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'

function envPrefix(): string {
  return app.inProduction ? 'fleetai/production' : 'fleetai/dev'
}

export interface CloudinaryUploadResult {
  publicId: string
  url: string
  secureUrl: string
  format: string
  resourceType: string
  bytes: number
  width?: number
  height?: number
  originalFilename: string
}

export const CloudinaryFolders = {
  /** Racine d'une organisation : purge à sa suppression (#886). */
  organization: (orgSlug: string) => `${envPrefix()}/organizations/${orgSlug}`,

  boat: (orgSlug: string, boatId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}`,

  boatPhotos: (orgSlug: string, boatId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/photos`,

  boatDocuments: (orgSlug: string, boatId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/documents`,

  boatEngine: (orgSlug: string, boatId: number, engineId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/engines/${engineId}`,

  boatEnginePhotos: (orgSlug: string, boatId: number, engineId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/engines/${engineId}/photos`,

  boatEngineDocuments: (orgSlug: string, boatId: number, engineId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/engines/${engineId}/documents`,

  boatSail: (orgSlug: string, boatId: number, sailId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/sails/${sailId}`,

  boatSailPhotos: (orgSlug: string, boatId: number, sailId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/sails/${sailId}/photos`,

  boatSailDocuments: (orgSlug: string, boatId: number, sailId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/sails/${sailId}/documents`,

  boatRig: (orgSlug: string, boatId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/rig`,

  boatRigPhotos: (orgSlug: string, boatId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/rig/photos`,

  boatRigDocuments: (orgSlug: string, boatId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/rig/documents`,

  boatEnginePart: (orgSlug: string, boatId: number, engineId: number, partId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/engines/${engineId}/parts/${partId}`,

  boatEnginePartPhotos: (orgSlug: string, boatId: number, engineId: number, partId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/engines/${engineId}/parts/${partId}/photos`,

  boatEnginePartDocuments: (orgSlug: string, boatId: number, engineId: number, partId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/engines/${engineId}/parts/${partId}/documents`,

  boatGenericEquipment: (orgSlug: string, boatId: number, itemId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/generic-equipment/${itemId}`,

  boatGenericEquipmentPhotos: (orgSlug: string, boatId: number, itemId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/generic-equipment/${itemId}/photos`,

  boatSafetyEquipment: (orgSlug: string, boatId: number, itemId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/safety-equipment/${itemId}`,

  boatSafetyEquipmentPhotos: (orgSlug: string, boatId: number, itemId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/safety-equipment/${itemId}/photos`,

  boatIncident: (orgSlug: string, boatId: number, incidentId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/incidents/${incidentId}`,

  boatIncidentPhotos: (orgSlug: string, boatId: number, incidentId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/incidents/${incidentId}/photos`,

  maintenance: (orgSlug: string, boatId: number, eventId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/maintenance/${eventId}`,

  maintenancePhotos: (orgSlug: string, boatId: number, eventId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/maintenance/${eventId}/photos`,

  maintenanceDocuments: (orgSlug: string, boatId: number, eventId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/maintenance/${eventId}/documents`,

  inspectionPhotos: (orgSlug: string, boatId: number, reservationId: number, kind: string) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/reservations/${reservationId}/inspections/${kind}`,

  /** PDF d'état des lieux signé (#889), sous le dossier des photos du même `kind`. */
  inspectionSignedPdf: (orgSlug: string, boatId: number, reservationId: number, kind: string) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/reservations/${reservationId}/inspections/${kind}/signed`,

  rentalContractSignedDocument: (orgSlug: string, boatId: number, reservationId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/boats/${boatId}/reservations/${reservationId}/contract/signed`,

  clientDocuments: (orgSlug: string, clientId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/clients/${clientId}/documents`,

  userAvatar: (orgSlug: string, userId: number) =>
    `${envPrefix()}/organizations/${orgSlug}/users/${userId}/avatar`,

  orgLogo: (orgSlug: string) => `${envPrefix()}/organizations/${orgSlug}/logo`,
}

@inject()
export class CloudinaryService {
  constructor(private pdfService: PdfService) {}
  async uploadImage(
    file: MultipartFile,
    folder: string,
    options: CloudinaryUploadOptions = {}
  ): Promise<CloudinaryUploadResult> {
    return this.upload(file, folder, 'image', options)
  }

  async uploadDocument(
    file: MultipartFile,
    folder: string,
    options: CloudinaryUploadOptions = {}
  ): Promise<CloudinaryUploadResult> {
    if (file.extname === 'pdf') {
      return this.uploadCompressedPdf(file, folder, options)
    }
    return this.upload(file, folder, 'raw', options)
  }

  private async uploadCompressedPdf(
    file: MultipartFile,
    folder: string,
    options: CloudinaryUploadOptions
  ): Promise<CloudinaryUploadResult> {
    if (!file.tmpPath) {
      throw new MissingTmpPathError()
    }

    let compressedResult: { outputPath: string; cleanup: () => Promise<void> } | null = null

    try {
      compressedResult = await this.pdfService.compress(file.tmpPath)
      return await this.uploadFromPath(
        compressedResult!.outputPath,
        file.clientName,
        folder,
        'raw',
        options
      )
    } catch (error) {
      if (error instanceof PdfCompressionTimeoutError) {
        // Journalisé à part (#772) : un pic de timeouts est un signal d'abus,
        // il ne doit pas se noyer dans les avertissements de compression.
        logger.warn(
          { error, reason: 'pdf_compression_timeout' },
          'PDF compression timed out, uploading original file'
        )
      } else {
        logger.warn({ error }, 'PDF compression failed, uploading original file')
      }
      return this.upload(file, folder, 'raw', options)
    } finally {
      if (compressedResult) {
        await compressedResult.cleanup()
      }
    }
  }

  private async uploadFromPath(
    filePath: string,
    originalFilename: string,
    folder: string,
    resourceType: 'image' | 'raw',
    options: CloudinaryUploadOptions
  ): Promise<CloudinaryUploadResult> {
    const result = await cloudinary.uploader.upload(filePath, {
      folder,
      resource_type: resourceType,
      public_id: options.publicId,
      tags: options.tags,
      transformation: options.transformation,
      use_filename: true,
      unique_filename: true,
    })

    const ext = originalFilename.split('.').pop() ?? ''
    return {
      publicId: result.public_id,
      url: result.url,
      secureUrl: result.secure_url,
      format: result.format || ext,
      resourceType: result.resource_type,
      bytes: result.bytes,
      width: result.width,
      height: result.height,
      originalFilename: originalFilename.replace(/\.[^.]+$/, ''),
    }
  }

  /**
   * Ramène les octets, rien d'autre. Le `Content-Type` annoncé par Cloudinary
   * n'est pas renvoyé : un en-tête venu de l'extérieur ne doit pas décider
   * comment le navigateur interprète un contenu servi depuis notre origine
   * (#784). L'appelant déduit le type de `media.format` via
   * `contentTypeForMediaFormat`.
   */
  async downloadAsBuffer(
    publicId: string,
    resourceType: 'image' | 'raw',
    format: string
  ): Promise<Buffer> {
    const downloadUrl = cloudinary.utils.private_download_url(publicId, format, {
      resource_type: resourceType,
      type: 'upload',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    })

    const fetchResponse = await fetch(downloadUrl)
    if (!fetchResponse.ok) {
      throw new CloudinaryDownloadError(fetchResponse.status, fetchResponse.statusText)
    }

    return Buffer.from(await fetchResponse.arrayBuffer())
  }

  /**
   * Envoie un document produit par l'app (PDF d'état des lieux signé, #889) :
   * pas de fichier temporaire, le tampon part tel quel en `raw`.
   */
  async uploadBuffer(
    buffer: Buffer,
    filename: string,
    folder: string
  ): Promise<CloudinaryUploadResult> {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder, resource_type: 'raw', public_id: filename, unique_filename: true },
        (error, response) => {
          if (error || !response) return reject(error ?? new Error('Cloudinary upload failed'))
          resolve(response)
        }
      )
      stream.end(buffer)
    })

    return {
      publicId: result.public_id,
      url: result.url,
      secureUrl: result.secure_url,
      format: result.format || 'pdf',
      resourceType: result.resource_type,
      bytes: result.bytes,
      originalFilename: filename.replace(/\.[^.]+$/, ''),
    }
  }

  /**
   * Vignette JPEG d'une photo, redimensionnée par Cloudinary (#889) — pdfkit ne
   * lit ni le HEIC ni le WebP. `null` si elle ne vient pas : le PDF l'omet
   * plutôt que d'échouer.
   */
  async fetchThumbnail(publicId: string): Promise<Buffer | null> {
    const url = cloudinary.url(publicId, {
      secure: true,
      resource_type: 'image',
      format: 'jpg',
      transformation: [{ width: 480, height: 480, crop: 'limit', quality: 'auto' }],
    })
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
      if (!response.ok) return null
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      logger.warn({ err: error, publicId }, 'inspection photo thumbnail unavailable')
      return null
    }
  }

  async deleteFile(publicId: string, resourceType: 'image' | 'raw' = 'image'): Promise<void> {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType })
  }

  /**
   * Supprime tous les fichiers d'un dossier, puis le dossier (#1236).
   *
   * - Le préfixe Cloudinary est **textuel** : sans `/` final, `boats/1`
   *   viserait aussi `boats/10`.
   * - L'API ne vise qu'un type à la fois, `image` par défaut : les documents,
   *   envoyés en `raw`, demandent leur propre appel.
   *
   * Lève si la suppression des fichiers échoue. Un dossier vide qui subsiste,
   * ou qui n'a jamais existé, est sans conséquence.
   */
  async deleteFolder(folderPath: string): Promise<void> {
    const prefix = `${folderPath.replace(/\/+$/, '')}/`
    for (const resourceType of ['image', 'raw'] as const) {
      await cloudinary.api.delete_resources_by_prefix(prefix, { resource_type: resourceType })
    }
    try {
      await cloudinary.api.delete_folder(folderPath)
    } catch (error) {
      logger.info(
        { folderPath, err: error },
        'Cloudinary folder not removed (missing or not empty)'
      )
    }
  }

  private async upload(
    file: MultipartFile,
    folder: string,
    resourceType: 'image' | 'raw',
    options: CloudinaryUploadOptions
  ): Promise<CloudinaryUploadResult> {
    if (!file.tmpPath) {
      throw new MissingTmpPathError()
    }

    const result = await cloudinary.uploader.upload(file.tmpPath, {
      folder,
      resource_type: resourceType,
      public_id: options.publicId,
      tags: options.tags,
      transformation: options.transformation,
      use_filename: true,
      unique_filename: true,
    })

    const ext = (file.clientName ?? '').split('.').pop() ?? ''
    return {
      publicId: result.public_id,
      url: result.url,
      secureUrl: result.secure_url,
      format: result.format || ext,
      resourceType: result.resource_type,
      bytes: result.bytes,
      width: result.width,
      height: result.height,
      originalFilename: result.original_filename,
    }
  }
}

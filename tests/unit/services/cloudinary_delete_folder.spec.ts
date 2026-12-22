import cloudinary from '#config/cloudinary'
import { CloudinaryService } from '#services/cloudinary_service'
import { PdfService } from '#services/pdf_service'
import { test } from '@japa/runner'

/** Un fichier du compte Cloudinary simulé. */
interface StoredFile {
  publicId: string
  resourceType: 'image' | 'raw'
}

/**
 * Remplace l'API d'administration par un stockage en mémoire, avec la sémantique
 * de Cloudinary : préfixe **textuel**, type `image` par défaut.
 */
function stubAdminApi(
  files: StoredFile[],
  failures: { resources?: boolean; folder?: boolean } = {}
) {
  const api = cloudinary.api as unknown as Record<string, unknown>
  const original = {
    delete_resources_by_prefix: api.delete_resources_by_prefix,
    delete_folder: api.delete_folder,
  }
  let stored = [...files]
  api.delete_resources_by_prefix = async (
    prefix: string,
    options: { resource_type?: string } = {}
  ) => {
    if (failures.resources) throw new Error('Cloudinary down')
    const type = options.resource_type ?? 'image'
    stored = stored.filter((f) => !(f.resourceType === type && f.publicId.startsWith(prefix)))
  }
  api.delete_folder = async () => {
    if (failures.folder) throw new Error('Folder not found')
  }
  return {
    remaining: () => stored.map((f) => f.publicId),
    restore: () => Object.assign(api, original),
  }
}

test.group('CloudinaryService.deleteFolder (#1236)', () => {
  const service = new CloudinaryService(new PdfService())

  test('deletes raw files (PDF) as well as images', async ({ assert, cleanup }) => {
    const stub = stubAdminApi([
      { publicId: 'orgs/acme/clients/1/documents/permis', resourceType: 'image' },
      { publicId: 'orgs/acme/clients/1/documents/permis.pdf', resourceType: 'raw' },
    ])
    cleanup(() => void stub.restore())

    await service.deleteFolder('orgs/acme/clients/1/documents')

    assert.deepEqual(stub.remaining(), [])
  })

  test('never touches a folder that merely shares the prefix', async ({ assert, cleanup }) => {
    const stub = stubAdminApi([
      { publicId: 'orgs/acme/boats/1/photos/a', resourceType: 'image' },
      { publicId: 'orgs/acme/boats/10/photos/b', resourceType: 'image' },
      { publicId: 'orgs/acme/boats/10/documents/c.pdf', resourceType: 'raw' },
    ])
    cleanup(() => void stub.restore())

    await service.deleteFolder('orgs/acme/boats/1')

    assert.deepEqual(stub.remaining(), [
      'orgs/acme/boats/10/photos/b',
      'orgs/acme/boats/10/documents/c.pdf',
    ])
  })

  test('tolerates a missing folder but not a failed file deletion', async ({ assert, cleanup }) => {
    const missing = stubAdminApi([], { folder: true })
    cleanup(() => void missing.restore())
    await service.deleteFolder('orgs/acme/boats/1')
    missing.restore()

    const down = stubAdminApi([], { resources: true })
    cleanup(() => void down.restore())
    await assert.rejects(() => service.deleteFolder('orgs/acme/boats/1'), 'Cloudinary down')
  })
})

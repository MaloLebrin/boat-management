import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import AiProviderRegistry from '#services/ai/ai_provider_registry'
import MistralProvider from '#services/ai/providers/mistral_provider'
import { AI_PROVIDERS, type AiProviderRequest } from '#shared/types/ai'
import { CloudinaryService } from '#services/cloudinary_service'
import {
  restoreFakeAiProvider,
  restoreCloudinary,
  swapFakeAiProvider,
  swapFakeCloudinary,
} from '#tests/support/fakes'

/** Fichier multipart minimal — le fake n'en lit que le dossier cible. */
const FILE = { tmpPath: '/tmp/fake', clientName: 'photo.jpg', extname: 'jpg' } as never

test.group('tests/support/fakes — swapFakeCloudinary', (group) => {
  group.each.teardown(() => restoreCloudinary())

  test('captures uploads with their folder and returns a plausible result', async ({ assert }) => {
    const fake = swapFakeCloudinary({ prefix: 'unit' })
    const service = await app.container.make(CloudinaryService)

    const image = await service.uploadImage(FILE, 'org/boats/1/photos')
    const doc = await service.uploadDocument(FILE, 'org/boats/1/documents')

    assert.deepEqual(fake.uploaded, ['unit-0', 'unit-1'])
    assert.deepEqual(fake.uploadedFolders, ['org/boats/1/photos', 'org/boats/1/documents'])
    assert.equal(image.resourceType, 'image')
    assert.equal(image.format, 'jpg')
    assert.equal(image.width, 800)
    assert.equal(doc.resourceType, 'raw')
    assert.equal(doc.format, 'pdf')
    assert.match(doc.secureUrl, /^https:\/\/res\.cloudinary\.com\/unit-1\.pdf$/)
  })

  test('failUploadAt makes the nth upload throw without recording it', async ({ assert }) => {
    const fake = swapFakeCloudinary({ failUploadAt: 2 })
    const service = await app.container.make(CloudinaryService)

    await service.uploadImage(FILE, 'a')
    await assert.rejects(() => service.uploadImage(FILE, 'b'), 'Cloudinary upload failed')
    await service.uploadDocument(FILE, 'c')

    assert.deepEqual(fake.uploadedFolders, ['a', 'c'])
  })

  test('records deletions (files with resource type, and folders)', async ({ assert }) => {
    const fake = swapFakeCloudinary()
    const service = await app.container.make(CloudinaryService)

    await service.deleteFile('pid-1')
    await service.deleteFile('pid-2', 'raw')
    await service.deleteFolder('org/boats/1')

    assert.deepEqual(fake.deletedPublicIds, ['pid-1', 'pid-2'])
    assert.deepEqual(fake.deletedFiles, [
      { publicId: 'pid-1', resourceType: 'image' },
      { publicId: 'pid-2', resourceType: 'raw' },
    ])
    assert.deepEqual(fake.deletedFolders, ['org/boats/1'])
  })

  test('downloadAsBuffer returns a minimal PDF', async ({ assert }) => {
    swapFakeCloudinary()
    const service = await app.container.make(CloudinaryService)

    const buffer = await service.downloadAsBuffer('pid', 'raw', 'pdf')

    assert.isTrue(buffer.toString().startsWith('%PDF-'))
  })

  test('restore() puts the real service back', async ({ assert }) => {
    const fake = swapFakeCloudinary()
    assert.notInstanceOf(await app.container.make(CloudinaryService), CloudinaryService)

    fake.restore()

    assert.instanceOf(await app.container.make(CloudinaryService), CloudinaryService)
  })
})

test.group('tests/support/fakes — swapFakeAiProvider', (group) => {
  group.each.teardown(() => restoreFakeAiProvider())

  function request(content: string, overrides: Partial<AiProviderRequest> = {}): AiProviderRequest {
    return {
      messages: [{ role: 'user', content }],
      model: 'mistral-small-latest',
      apiKey: null,
      tools: [],
      timeoutMs: 30_000,
      signal: new AbortController().signal,
      ...overrides,
    }
  }

  test('captures every call as resolved by the gateway and plays the script in order', async ({
    assert,
  }) => {
    const calls = swapFakeAiProvider(
      ['first', { content: 'second', toolCalls: [{ id: 't1', name: 'lookup', arguments: {} }] }],
      7
    )
    const registry = await app.container.make(AiProviderRegistry)

    const one = await registry.get('anthropic').chat(
      request('hello', {
        model: 'claude',
        apiKey: 'sk-test',
        tools: [{ name: 'lookup', description: 'd', parameters: {} }],
      })
    )
    const two = await registry.get('mistral').chat(request('again'))
    const three = await registry.get('mistral').chat(request('and again'))

    assert.equal(one.content, 'first')
    assert.deepEqual(one.toolCalls, [])
    assert.equal(one.tokensUsed, 7)
    assert.equal(two.content, 'second')
    assert.lengthOf(two.toolCalls, 1)
    // La dernière réponse du script est répétée.
    assert.equal(three.content, 'second')

    assert.lengthOf(calls, 3)
    assert.equal(calls[0].messages[0].content, 'hello')
    assert.equal(calls[0].provider, 'anthropic')
    assert.equal(calls[0].model, 'claude')
    assert.equal(calls[0].apiKey, 'sk-test')
    assert.equal(calls[0].tools?.[0].name, 'lookup')
    assert.equal(calls[0].timeoutMs, 30_000)
    assert.equal(calls[1].provider, 'mistral')
    assert.isNull(calls[1].apiKey)
    assert.isNull(calls[1].tools)
  })

  test('the fake adapter answers under the name it was asked for', async ({ assert }) => {
    swapFakeAiProvider('x')
    const registry = await app.container.make(AiProviderRegistry)

    assert.equal(registry.get('google').name, 'google')
    assert.equal(registry.get('openai').name, 'openai')
  })

  test('a plain string script is a single tool-less turn', async ({ assert }) => {
    swapFakeAiProvider('only answer')
    const registry = await app.container.make(AiProviderRegistry)

    const result = await registry.get('mistral').chat(request('q'))

    assert.equal(result.content, 'only answer')
    assert.deepEqual(result.toolCalls, [])
    assert.equal(result.tokensUsed, 42)
  })

  test('a scripted error is thrown in place of a reply', async ({ assert }) => {
    swapFakeAiProvider([{ error: new Error('provider down') }])
    const registry = await app.container.make(AiProviderRegistry)

    await assert.rejects(() => registry.get('mistral').chat(request('q')), 'provider down')
  })

  test('restoreFakeAiProvider() puts the real adapters back', async ({ assert }) => {
    swapFakeAiProvider('x')
    assert.notInstanceOf(await app.container.make(AiProviderRegistry), AiProviderRegistry)

    restoreFakeAiProvider()

    const registry = await app.container.make(AiProviderRegistry)
    assert.instanceOf(registry, AiProviderRegistry)
    assert.instanceOf(registry.get('mistral'), MistralProvider)
    assert.deepEqual(
      AI_PROVIDERS.map((name) => registry.get(name).name),
      [...AI_PROVIDERS]
    )
  })
})

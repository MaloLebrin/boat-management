import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import SettingsApiTab from '../../inertia/components/settings/tabs/SettingsApiTab.vue'
import BaseConfirmModal from '../../inertia/components/base/BaseConfirmModal.vue'
import type { ApiTokenRow, SettingsApiProps } from '../../shared/types/public_api'

const routerDelete = vi.fn()
const routerReplaceProp = vi.fn()
const formPost = vi.fn()

vi.mock('~/composables/use_t', () => ({
  useT: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
    locale: { value: 'en' },
  }),
}))

vi.mock('@inertiajs/vue3', () => ({
  router: {
    delete: (...args: unknown[]) => routerDelete(...args),
    replaceProp: (...args: unknown[]) => routerReplaceProp(...args),
  },
  usePage: () => ({ props: { appT: {}, locale: 'en' } }),
  useForm: (data: Record<string, unknown>) => ({
    ...data,
    errors: {},
    processing: false,
    post: (...args: unknown[]) => formPost(...args),
    reset: vi.fn(),
  }),
}))

function token(overrides: Partial<ApiTokenRow> = {}): ApiTokenRow {
  return {
    id: 1,
    name: 'Logiciel de port',
    scopes: ['read:boats'],
    createdAt: '2026-12-01T10:00:00.000Z',
    lastUsedAt: null,
    expiresAt: null,
    expired: false,
    createdByName: 'Alice',
    ...overrides,
  }
}

function mountTab(props: Partial<SettingsApiProps> = {}) {
  return mount(SettingsApiTab, {
    props: {
      tokens: [],
      createdToken: null,
      maxTokens: 20,
      rateLimitPerMinute: 600,
      ...props,
    },
    global: { stubs: { teleport: true } },
  })
}

describe('SettingsApiTab (#873)', () => {
  beforeEach(() => {
    routerDelete.mockReset()
    formPost.mockReset()
    routerReplaceProp.mockReset()
  })

  test('shows the freshly created secret once, and nothing otherwise', () => {
    const withSecret = mountTab({ createdToken: { name: 'Port', secret: 'fai_abc.def' } })
    expect(withSecret.find('[data-testid="api-token-created"]').exists()).toBe(true)
    expect(withSecret.html()).toContain('fai_abc.def')

    const without = mountTab()
    expect(without.find('[data-testid="api-token-created"]').exists()).toBe(false)
  })

  test('removes the secret from Inertia history once shown, but keeps displaying it', async () => {
    const w = mountTab({ createdToken: { name: 'Port', secret: 'fai_abc.def' } })
    expect(routerReplaceProp).toHaveBeenCalledWith('createdToken', null)

    // La prop revient à `null` (historique nettoyé) : l'écran garde le secret.
    await w.setProps({ createdToken: null })
    expect(w.html()).toContain('fai_abc.def')
  })

  test('does not touch history when no secret was flashed', () => {
    mountTab()
    expect(routerReplaceProp).not.toHaveBeenCalled()
  })

  test('lists tokens with scopes and flags expired ones, never a secret', () => {
    const w = mountTab({
      tokens: [token(), token({ id: 2, name: 'Compta', expired: true, expiresAt: '2026-01-01' })],
    })
    const text = w.text()
    expect(text).toContain('Logiciel de port')
    expect(text).toContain('Compta')
    expect(text).toContain('read:boats')
    expect(text).toContain('settings.api.expired')
    expect(w.html()).not.toContain('fai_')
  })

  test('shows the empty state without tokens', () => {
    expect(mountTab().text()).toContain('settings.api.empty.title')
  })

  test('submits the creation form to /settings/api/tokens', async () => {
    const w = mountTab()
    await w.find('[data-testid="api-token-form"] form').trigger('submit')
    expect(formPost).toHaveBeenCalledWith('/settings/api/tokens', expect.any(Object))
  })

  test('hides the form once the active-token limit is reached', () => {
    const w = mountTab({ tokens: [token()], maxTokens: 1 })
    expect(w.find('[data-testid="api-token-form"] form').exists()).toBe(false)
    expect(w.text()).toContain('settings.api.form.limitReached')
  })

  test('revokes the chosen token through router.delete after confirmation', async () => {
    const w = mountTab({ tokens: [token({ id: 42 })] })
    const revokeButton = w
      .findAll('[data-testid="api-token-list"] button')
      .find((b) => b.text().includes('settings.api.revoke'))
    await revokeButton!.trigger('click')
    w.findComponent(BaseConfirmModal).vm.$emit('confirm')
    expect(routerDelete).toHaveBeenCalledWith('/settings/api/tokens/42', expect.any(Object))
  })
})

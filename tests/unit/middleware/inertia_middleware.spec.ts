import { test } from '@japa/runner'
import {
  resolveSharedCurrentPlan,
  resolveSharedBranding,
  resolveSharedCsrfToken,
  resolveSharedOrganizationType,
  resolveSharedTranslations,
} from '#middleware/inertia_middleware'

test.group('resolveSharedCurrentPlan', () => {
  test('returns undefined when user is missing (e.g. after logout)', async ({ assert }) => {
    assert.isUndefined(await resolveSharedCurrentPlan(undefined))
  })

  test('returns undefined when user has no organization', async ({ assert }) => {
    assert.isUndefined(
      await resolveSharedCurrentPlan({ organizationId: null, load: async () => {} } as any)
    )
  })

  test('returns undefined when organizationId is set but the relation fails to load (e.g. a deleted org)', async ({
    assert,
  }) => {
    const user = { organizationId: 1, load: async () => {}, organization: null }
    assert.isUndefined(await resolveSharedCurrentPlan(user as any))
  })

  test('does not reload an organization that is already loaded', async ({ assert }) => {
    let loads = 0
    const user = {
      organizationId: 1,
      load: async () => {
        loads++
      },
      organization: { plan: 'pro', type: 'rental' },
    }

    assert.equal(await resolveSharedCurrentPlan(user as any), 'pro')
    assert.equal(await resolveSharedOrganizationType(user as any), 'rental')
    assert.equal(loads, 0)
  })

  test('loads the organization once when it is not loaded yet', async ({ assert }) => {
    let loads = 0
    const user: { organizationId: number; organization?: unknown; load: () => Promise<void> } = {
      organizationId: 1,
      load: async () => {
        loads++
        user.organization = { plan: 'starter', type: 'private' }
      },
    }

    assert.equal(await resolveSharedCurrentPlan(user as any), 'starter')
    assert.equal(await resolveSharedOrganizationType(user as any), 'private')
    assert.equal(loads, 1)
  })
})

const stubBrandingService = {
  toSharedProps: (org: any) => ({
    logoUrl: org.logoUrl,
    primaryColor: org.primaryColor,
    secondaryColor: org.secondaryColor,
    appName: org.appName,
  }),
}

test.group('resolveSharedBranding', () => {
  test('returns undefined when user is missing', async ({ assert }) => {
    assert.isUndefined(await resolveSharedBranding(undefined, stubBrandingService))
  })

  test('returns undefined when user has no organization', async ({ assert }) => {
    assert.isUndefined(
      await resolveSharedBranding(
        { organizationId: null, load: async () => {} } as any,
        stubBrandingService
      )
    )
  })

  test('returns undefined for non-Enterprise plan', async ({ assert }) => {
    const user = {
      organizationId: 1,
      load: async () => {},
      organization: { plan: 'pro' },
    }
    assert.isUndefined(await resolveSharedBranding(user as any, stubBrandingService))
  })

  test('returns branding shared props for Enterprise plan', async ({ assert }) => {
    const user = {
      organizationId: 1,
      load: async () => {},
      organization: {
        plan: 'enterprise',
        logoUrl: 'https://cdn.example.com/logo.png',
        logoPublicId: 'orgs/logo',
        primaryColor: '#ff0000',
        secondaryColor: '#00ff00',
        appName: 'MyFleet',
      },
    }
    const result = await resolveSharedBranding(user as any, stubBrandingService)
    assert.deepEqual(result, {
      logoUrl: 'https://cdn.example.com/logo.png',
      primaryColor: '#ff0000',
      secondaryColor: '#00ff00',
      appName: 'MyFleet',
    })
  })
})

test.group('resolveSharedTranslations (#1058)', () => {
  test('retire les namespaces backend et garde le reste', ({ assert }) => {
    const translations = {
      'nav.dashboard': 'Tableau de bord',
      'boats.list.title': 'Bateaux',
      'flash.saved': 'Enregistré',
      'marketing.home.title': 'Accueil',
      'validator.required': 'Requis',
      'csv.header.name': 'Nom',
    }

    assert.deepEqual(resolveSharedTranslations(translations), {
      'nav.dashboard': 'Tableau de bord',
      'boats.list.title': 'Bateaux',
    })
  })

  test('rend un dictionnaire vide sans i18n (page rendue avant le middleware de locale)', ({
    assert,
  }) => {
    assert.deepEqual(resolveSharedTranslations(undefined), {})
  })

  test('ne refiltre pas un dictionnaire déjà vu, et distingue les locales', ({ assert }) => {
    const fr = { 'nav.dashboard': 'Tableau de bord', 'flash.saved': 'Enregistré' }
    const en = { 'nav.dashboard': 'Dashboard', 'flash.saved': 'Saved' }

    const first = resolveSharedTranslations(fr)
    assert.strictEqual(resolveSharedTranslations(fr), first)
    assert.deepEqual(resolveSharedTranslations(en), { 'nav.dashboard': 'Dashboard' })
  })
})

test.group('resolveSharedCsrfToken (#1197)', () => {
  const makeCtx = (csrfToken: string | undefined, headers: Record<string, string> = {}) =>
    ({ request: { csrfToken, header: (name: string) => headers[name] } }) as any

  test('rend le jeton de la requête sur un chargement complet', ({ assert }) => {
    assert.equal(resolveSharedCsrfToken(makeCtx('jeton')), 'jeton')
  })

  test('ne rend rien sur une visite Inertia, déjà hydratée', ({ assert }) => {
    assert.isUndefined(resolveSharedCsrfToken(makeCtx('jeton', { 'x-inertia': 'true' })))
  })

  test("ne rend rien quand Shield n'a pas tourné", ({ assert }) => {
    assert.isUndefined(resolveSharedCsrfToken(makeCtx(undefined)))
    assert.isUndefined(resolveSharedCsrfToken({}))
  })
})

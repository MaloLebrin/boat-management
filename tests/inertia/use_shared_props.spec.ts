import { beforeEach, describe, expect, test, vi } from 'vitest'
import { sharedPropsOf, useSharedProps } from '../../inertia/composables/use_shared_props'

vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  return inertiaMock()
})

const { pageState } = await import('./helpers/inertia_mock')

describe('useSharedProps — contrat des props partagées (#1062)', () => {
  beforeEach(() => {
    pageState.props = { appT: {}, locale: 'en' }
  })

  test('expose les props partagées de la page courante, typées', () => {
    pageState.props = { locale: 'fr', currentPlan: 'pro', user: { id: 7 } }

    const shared = useSharedProps()

    expect(shared.value.locale).toBe('fr')
    expect(shared.value.currentPlan).toBe('pro')
    expect(shared.value.user?.id).toBe(7)
  })

  test("suit la navigation : Inertia remplace l'objet props, la lecture reste à jour", () => {
    pageState.props = { currentPlan: 'starter' }
    const shared = useSharedProps()
    expect(shared.value.currentPlan).toBe('starter')

    // Une visite Inertia remplace `page.props` d'un bloc : une référence prise
    // au montage resterait figée sur la page précédente.
    pageState.props = { currentPlan: 'enterprise' }

    expect(shared.value.currentPlan).toBe('enterprise')
  })

  test('une prop absente (visiteur anonyme) reste undefined, sans repli inventé', () => {
    pageState.props = { locale: 'en' }

    const shared = useSharedProps()

    expect(shared.value.user).toBeUndefined()
    expect(shared.value.currentPlan).toBeUndefined()
  })
})

describe('sharedPropsOf — page reçue hors composant (#1062)', () => {
  test("lit le flash d'une page passée à un écouteur du routeur", () => {
    const page = { props: { flash: { instrumentIngestToken: 'tok_123' } } }

    expect(sharedPropsOf(page).flash?.instrumentIngestToken).toBe('tok_123')
  })
})

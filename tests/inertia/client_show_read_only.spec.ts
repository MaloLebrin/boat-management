import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'
import ClientShowPage from '../../inertia/pages/clients/show.vue'
import type { ClientRow } from '../../shared/types/client'

vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  return inertiaMock()
})
vi.mock('~/composables/use_t', () => ({
  useT: () => ({ t: (k: string) => k, locale: { value: 'fr' } }),
}))

const stubs = {
  Link: { name: 'Link', props: ['href'], template: '<span><slot /></span>' },
  ClientStatusBadge: { name: 'ClientStatusBadge', template: '<span />' },
  ReservationStatusBadge: { name: 'ReservationStatusBadge', template: '<span />' },
  ClientDocuments: {
    name: 'ClientDocuments',
    props: ['clientId', 'clientName', 'documents', 'canManage'],
    template: '<div data-client-documents :data-can-manage="String(canManage)" />',
  },
}

const client: ClientRow = {
  id: 42,
  firstName: 'Anne',
  lastName: 'Bonny',
  fullName: 'Anne Bonny',
  email: null,
  phone: null,
  address: null,
  navigationPermitNumber: null,
  navigationPermitType: null,
  status: 'active',
  notes: null,
  gdprConsentAt: null,
  anonymizedAt: null,
  createdAt: null,
  updatedAt: null,
}

function mountPage(readOnly: boolean) {
  // Droits laissés à `true` : la page doit masquer les actions d'écriture sur
  // `readOnly` seul, même si une évolution du contrôleur relâchait canManage.
  return mountWithStubs(ClientShowPage, {
    stubs,
    props: {
      client,
      reservations: [],
      documents: [],
      canManage: true,
      canAnonymize: true,
      canExport: true,
      readOnly,
    },
  })
}

/**
 * Fiche client après résiliation du module CRM (#1185) : `ClientsController.show`
 * envoie `readOnly`, la page doit afficher l'encart de la liste et retirer les
 * actions d'écriture (anonymisation, gestion des documents) ; l'export RGPD reste.
 */
describe('clients/show — lecture seule (#1185)', () => {
  test('module inactif : encart affiché, actions d’écriture masquées, export RGPD conservé', () => {
    const wrapper = mountPage(true)

    const alert = wrapper.find('[data-base-alert]')
    expect(alert.exists()).toBe(true)
    expect(alert.attributes('data-variant')).toBe('warning')
    expect(alert.text()).toContain('clients.readOnlyNotice')

    expect(wrapper.text()).not.toContain('clients.gdpr.anonymize')
    expect(wrapper.find('[data-client-documents]').attributes('data-can-manage')).toBe('false')
    // Export RGPD : la route reste ouverte en lecture seule (droit légal).
    expect(wrapper.find('a[href="/clients/42/export"]').exists()).toBe(true)
  })

  test('module actif : pas d’encart, actions disponibles', () => {
    const wrapper = mountPage(false)

    expect(wrapper.find('[data-base-alert]').exists()).toBe(false)
    expect(wrapper.text()).toContain('clients.gdpr.anonymize')
    expect(wrapper.find('a[href="/clients/42/export"]').exists()).toBe(true)
    expect(wrapper.find('[data-client-documents]').attributes('data-can-manage')).toBe('true')
  })

  test('le contrôleur et la page partagent le type ClientShowProps (#1062)', () => {
    const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')

    expect(read('shared/types/client.ts')).toMatch(
      /export interface ClientShowProps\b[^}]*readOnly: boolean/s
    )
    expect(read('inertia/pages/clients/show.vue')).toContain('defineProps<ClientShowProps>()')
    expect(read('app/controllers/clients_controller.ts')).toMatch(
      /const props: ClientShowProps = \{/
    )
  })
})

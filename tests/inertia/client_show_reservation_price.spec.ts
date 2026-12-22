import { expect, test, vi } from 'vitest'
import { mountWithStubs } from './helpers/mount'
import ClientShowPage from '../../inertia/pages/clients/show.vue'
import type { ClientRow } from '../../shared/types/client'
import type { BoatReservationRow } from '../../shared/types/reservation'

vi.mock('@inertiajs/vue3', async () => {
  const { inertiaMock } = await import('./helpers/inertia_mock')
  return inertiaMock()
})
vi.mock('~/composables/use_t', () => ({
  useT: () => ({ t: (k: string) => k, locale: { value: 'fr' } }),
}))

/** Historique des réservations d'un client : prix dans la devise de chacune (#1191). */
test('clients/show — chaque prix suit la devise de sa réservation et la locale', () => {
  const reservation = {
    boatName: 'Mistral',
    status: 'confirmed',
    startsAt: '2026-06-01T10:00:00.000Z',
    endsAt: '2026-06-07T10:00:00.000Z',
  }
  const wrapper = mountWithStubs(ClientShowPage, {
    stubs: {
      Link: { template: '<span><slot /></span>' },
      ClientStatusBadge: { template: '<span />' },
      ReservationStatusBadge: { template: '<span />' },
      ClientDocuments: { template: '<div />' },
    },
    props: {
      client: { id: 42, fullName: 'Anne Bonny', status: 'active' } as ClientRow,
      reservations: [
        { ...reservation, id: 1, totalPrice: '1234.50', currency: 'EUR' },
        { ...reservation, id: 2, totalPrice: '1200.00', currency: 'XPF' },
        { ...reservation, id: 3, totalPrice: null, currency: 'EUR' },
      ] as BoatReservationRow[],
      documents: [],
      canManage: false,
      canAnonymize: false,
      canExport: false,
      readOnly: false,
    },
  })

  // Espaces insécables d'ICU ramenées à une espace simple.
  const prices = wrapper
    .findAll('tbody tr td:last-child')
    .map((cell) => cell.text().replace(/\s/g, ' '))
  expect(prices).toEqual(['1 234,50 €', '1 200 FCFP', '—'])
})

import { mount, type VueWrapper } from '@vue/test-utils'
import { renderToString } from '@vue/server-renderer'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createSSRApp, nextTick, reactive } from 'vue'

/**
 * #1280 — l'écran monte `InspectionForm` deux fois (départ et retour). Avec des
 * `id` fixes, le libellé du retour donnait le focus au champ du départ. On monte
 * ici la vraie page, avec les vrais composants `Base*`.
 */

interface FakeForm {
  errors: Record<string, string>
}

/** Un formulaire Inertia par appel à `useForm`, tous composants confondus. */
const forms = vi.hoisted(() => [] as FakeForm[])

vi.mock('~/composables/use_t', () => ({
  useT: () => ({ t: (key: string) => key, locale: { value: 'en' } }),
}))
vi.mock('~/composables/use_network_status', () => ({
  useNetworkStatus: () => ({ isOnline: { value: true } }),
}))
vi.mock('~/composables/use_offline_queue', () => ({
  useOfflineQueue: () => ({ pendingActions: { value: [] }, enqueue: vi.fn() }),
  newTempId: () => 'tmp_generated',
  isTempId: () => false,
}))
vi.mock('@inertiajs/vue3', () => ({
  Head: { template: '<span />' },
  router: { delete: vi.fn(), patch: vi.fn(), post: vi.fn(), put: vi.fn(), on: () => () => {} },
  useForm: (initial: Record<string, unknown>) => {
    const form = reactive({ ...initial, errors: {}, processing: false })
    forms.push(form)
    return form
  },
  usePage: () => ({ props: { appT: {}, locale: 'en', errors: {}, organizationCurrency: 'EUR' } }),
}))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { template: '<a><slot /></a>' },
  Form: { template: '<form><slot :errors="{}" :processing="false" /></form>' },
}))

import ReservationInspection from '../../inertia/pages/boats/reservation_inspection.vue'

const FIELD_NAMES = ['performedAt', 'fuelLevel', 'engineHours', 'notes']

function inspection(id: number, kind: 'checkout' | 'checkin') {
  return {
    id,
    reservationId: 7,
    kind,
    performedAt: '2026-09-02T08:00:00.000+02:00',
    fuelLevel: 80,
    engineHours: '120.5',
    notes: 'RAS',
    createdAt: '2026-09-02T08:00:00.000+02:00',
    updatedAt: '2026-09-02T09:30:00.000+02:00',
    lockedAt: null,
    sentAt: null,
    signatures: [],
    photos: [],
    actions: [],
    items: [],
  }
}

function pageProps(inspections: ReturnType<typeof inspection>[] = []) {
  return {
    boat: { id: 3, name: 'Ondine', category: null },
    reservation: {
      id: 7,
      clientName: 'Alice Martin',
      startsAt: '2026-09-02T08:00:00.000+02:00',
      endsAt: '2026-09-05T18:00:00.000+02:00',
      status: 'confirmed',
      securityDepositStatus: 'none',
      securityDepositAmount: null,
      securityDepositRetainedAmount: null,
      securityDepositNote: null,
    },
    inspections,
    canEdit: true,
    canDelete: true,
    canManageActions: true,
    canDeleteActions: true,
    canManagePayment: true,
  }
}

function duplicateIds(root: ParentNode): string[] {
  const ids = Array.from(root.querySelectorAll('[id]')).map((el) => el.id)
  return ids.filter((id, i) => ids.indexOf(id) !== i)
}

/** Les deux formulaires d'état des lieux : le départ, puis le retour. */
function inspectionForms(root: ParentNode): HTMLFormElement[] {
  return Array.from(root.querySelectorAll('form')).filter((form) =>
    form.querySelector('[name="performedAt"]')
  )
}

const control = (form: HTMLFormElement, name: string) =>
  form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`)!

let wrapper: VueWrapper | undefined

async function showPage(inspections?: ReturnType<typeof inspection>[]) {
  wrapper = mount(ReservationInspection, {
    props: pageProps(inspections) as never,
    attachTo: document.body,
  })
  await nextTick()
  const both = inspectionForms(document.body)
  expect(both).toHaveLength(2)
  return both
}

beforeEach(() => {
  forms.length = 0
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

describe('états des lieux de départ et de retour sur la même page (#1280)', () => {
  test.each([
    ['à créer', []],
    ['déjà saisis', [inspection(9, 'checkout'), inspection(10, 'checkin')]],
  ])('aucun id en double, états des lieux %s', async (_label, inspections) => {
    await showPage(inspections)
    expect(duplicateIds(document)).toEqual([])
  })

  test('aucun id en double avec la note du même point ouverte des deux côtés', async () => {
    await showPage([inspection(9, 'checkout'), inspection(10, 'checkin')])
    const remarks = wrapper!
      .findAll('button')
      .filter((button) => button.text() === 'inspections.checklist.state.remark')
    await remarks[0].trigger('click')
    await remarks[remarks.length / 2].trigger('click')

    expect(document.querySelectorAll('textarea[name^="note-"]')).toHaveLength(2)
    expect(duplicateIds(document)).toEqual([])
  })

  test('chaque libellé vise le champ de son propre panneau', async () => {
    for (const form of await showPage()) {
      const labels = Array.from(form.querySelectorAll('label'))
      expect(labels.map((label) => label.textContent?.trim())).toEqual(
        FIELD_NAMES.map((name) => `inspections.fields.${name}`)
      )
      for (const [i, label] of labels.entries()) {
        // `control` est l'élément que le navigateur cible au clic ; le clic réel
        // est couvert par `tests/browser/reservation_inspection.spec.ts`.
        expect(label.control).toBe(control(form, FIELD_NAMES[i]))
      }
    }
  })

  test('les noms des champs ne changent pas', async () => {
    for (const form of await showPage()) {
      const names = Array.from(form.querySelectorAll('input, textarea')).map((el) =>
        el.getAttribute('name')
      )
      expect(names).toEqual(FIELD_NAMES)
    }
  })

  test("un message d'erreur du retour ne décrit que le champ du retour", async () => {
    const [checkout, checkin] = await showPage()
    const checkinForm = forms.filter((form) => 'performedAt' in form)[1]
    checkinForm.errors = Object.fromEntries(FIELD_NAMES.map((name) => [name, `erreur ${name}`]))
    await nextTick()

    for (const name of FIELD_NAMES) {
      const field = control(checkin, name)
      expect(field.getAttribute('aria-invalid')).toBe('true')
      const message = document.getElementById(field.getAttribute('aria-describedby')!)
      expect(message?.textContent?.trim()).toBe(`erreur ${name}`)
      expect(message?.closest('form')).toBe(field.closest('form'))
      expect(control(checkout, name).hasAttribute('aria-describedby')).toBe(false)
    }
    expect(duplicateIds(document)).toEqual([])
  })

  test('mêmes ids au rendu serveur et après hydratation', async () => {
    const props = pageProps([inspection(9, 'checkout'), inspection(10, 'checkin')])
    const container = document.createElement('div')
    container.innerHTML = await renderToString(createSSRApp(ReservationInspection, props))
    document.body.append(container)

    expect(duplicateIds(container)).toEqual([])
    const serverIds = Array.from(container.querySelectorAll('[id]')).map(
      (el) => [el, el.id] as const
    )
    for (const form of inspectionForms(container)) {
      for (const name of FIELD_NAMES) expect(control(form, name).labels).toHaveLength(1)
    }

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const app = createSSRApp(ReservationInspection, props)
    app.mount(container)
    await nextTick()
    const messages = [...warn.mock.calls, ...error.mock.calls].flat().map(String).join('\n')
    warn.mockRestore()
    error.mockRestore()

    expect(messages).not.toMatch(/Hydration/i)
    for (const [el, id] of serverIds) {
      expect(el.isConnected).toBe(true)
      expect(el.id).toBe(id)
    }
    expect(duplicateIds(container)).toEqual([])
    app.unmount()
  })
})

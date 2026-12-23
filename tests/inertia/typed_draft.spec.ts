import { afterEach, describe, expect, test } from 'vitest'
import { mountPage } from '../../inertia/utils/hydration'
import { draftText, readTypedDraft } from '../../inertia/utils/typed_draft'

/** Saisie faite dans le HTML serveur avant l'hydratation (#1246, #1252). */
describe('readTypedDraft', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  function serverPage(): HTMLElement {
    document.body.innerHTML =
      '<div id="app"><form id="f"><input name="name"><input name="consent" type="checkbox"></form></div>'
    document.querySelector<HTMLInputElement>('[name="name"]')!.value = 'Claire'
    return document.getElementById('app')!
  }

  function readWhileMounting(selector: string): FormData | null {
    let draft: FormData | null = null
    mountPage(serverPage(), () => {
      draft = readTypedDraft(selector)
    })
    return draft
  }

  test("lit les champs pendant l'hydratation", () => {
    const draft = readWhileMounting('#f')!
    expect(draftText(draft, 'name')).toBe('Claire')
    expect(draftText(draft, 'absent')).toBe('')
    expect(draft.has('consent')).toBe(false)
  })

  test('rend null quand le formulaire est absent', () => {
    expect(readWhileMounting('#autre')).toBeNull()
  })

  test("rend null hors de l'hydratation", () => {
    serverPage()
    expect(readTypedDraft('#f')).toBeNull()
  })
})

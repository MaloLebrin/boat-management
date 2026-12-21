import type { Ref } from 'vue'
import { useCatalogFormDraft, type CatalogDraftFamily } from '~/composables/use_catalog_form_draft'

/**
 * Famille catalogue du formulaire bateau (#571), posée sur `useCatalogFormDraft`.
 *
 * Le formulaire bateau vit sur une page (création, édition), jamais dans une
 * modale : `surfaceParam` n'est donc lu par personne, il réserve seulement le nom.
 */
const BOAT_DRAFT: CatalogDraftFamily = {
  rememberPrefix: 'boat-form',
  brandParam: 'brandId',
  surfaceParam: 'boatForm',
}

/** Brouillon du formulaire bateau — contrat et raisons : `useCatalogFormDraft`. */
export function useBoatFormDraft(
  key: string,
  fields: Record<string, Ref<string>>,
  syncFromServer: () => void
): void {
  useCatalogFormDraft(BOAT_DRAFT, key, fields, syncFromServer)
}

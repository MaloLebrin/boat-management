<script setup lang="ts">
import { computed } from 'vue'
import { useSharedProps } from '~/composables/use_shared_props'
import { isServerRender } from '~/utils/client_singleton'
import { isHydrating } from '~/utils/hydration'

/**
 * Jeton CSRF d'un `<Form>` soumis **avant** l'hydratation (#1197).
 *
 * Tant que Vue n'a pas pris la main (réseau lent, JS bloqué ou en erreur), le
 * navigateur envoie le formulaire lui-même, sans l'en-tête `X-XSRF-TOKEN` que
 * pose le client Inertia : Shield répondait 419.
 *
 * Le champ n'existe donc que dans le HTML du serveur, et disparaît une fois la
 * page hydratée. Le laisser serait une régression : Shield lit `_csrf` avant
 * l'en-tête, un jeton figé dans la page l'emporterait sur le cookie à jour.
 */
const shared = useSharedProps()

const token = computed(() =>
  isServerRender() || isHydrating.value ? shared.value.csrfToken : undefined
)
</script>

<template>
  <input v-if="token" type="hidden" name="_csrf" :value="token" />
</template>

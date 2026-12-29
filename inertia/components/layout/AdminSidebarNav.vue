<script setup lang="ts">
import { useId } from 'vue'
import NavItem from '~/components/layout/NavItem.vue'
import { useAdminNav } from '~/composables/use_admin_nav'
import { useT } from '~/composables/use_t'

/**
 * Rubriques du back-office dans la sidebar et le tiroir mobile (#1170) : sur
 * `/admin/*`, elles prennent la place de la navigation métier. Pas de `<nav>`
 * ici : `NavScrollArea` en rend déjà un, la liste est nommée par son titre.
 */
const emit = defineEmits<{ navigate: [] }>()

const { t } = useT()
const { adminLinks, isAdminLinkActive } = useAdminNav()
// `useId` : identique au rendu serveur et à l'hydratation
const titleId = useId()
</script>

<template>
  <div class="mb-6">
    <p :id="titleId" class="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-navy-300">
      {{ t('nav.platformAdmin') }}
    </p>
    <ul class="space-y-1" :aria-labelledby="titleId" data-testid="admin-nav">
      <li v-for="link in adminLinks" :key="link.path">
        <NavItem
          :name="link.label"
          :path="link.path"
          :route="link.route"
          :icon="link.icon"
          :is-active="isAdminLinkActive(link)"
          :aria-current="isAdminLinkActive(link) ? 'page' : undefined"
          @click="emit('navigate')"
        />
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import NavItem from '~/components/layout/NavItem.vue'
import { useAdminNav } from '~/composables/use_admin_nav'
import { useT } from '~/composables/use_t'

/**
 * Rubriques du back-office dans la sidebar et le tiroir mobile (#1170) : sur
 * `/admin/*`, elles prennent la place de la navigation métier.
 */
const emit = defineEmits<{ navigate: [] }>()

const { t } = useT()
const { adminLinks, isAdminLinkActive } = useAdminNav()
</script>

<template>
  <nav class="mb-6" :aria-label="t('admin.shell.navLabel')">
    <p class="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-navy-300">
      {{ t('admin.shell.title') }}
    </p>
    <ul class="space-y-1" data-testid="admin-nav">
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
  </nav>
</template>

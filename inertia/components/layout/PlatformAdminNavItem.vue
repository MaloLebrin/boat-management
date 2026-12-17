<script setup lang="ts">
import { computed } from 'vue'
import NavItem from '~/components/layout/NavItem.vue'
import { useSharedProps } from '~/composables/use_shared_props'
import { useT } from '~/composables/use_t'
import { isNavPathActive } from '~/utils/nav_active'

/**
 * Entrée « Back-office » de la sidebar et du tiroir mobile (#1121), rendue
 * pour les seuls admins plateforme : la prop partagée `isPlatformAdmin`
 * n'existe que pour eux. Le serveur reste l'autorité (404 sur `/admin/*`).
 */
const { t } = useT()
const shared = useSharedProps()

const visible = computed(() => shared.value.isPlatformAdmin === true)
const isActive = computed(() => isNavPathActive(shared.value.path, '/admin'))
</script>

<template>
  <NavItem
    v-if="visible"
    :name="t('nav.platformAdmin')"
    path="/admin"
    route="admin.dashboard"
    icon="shield"
    :is-active="isActive"
    data-testid="platform-admin-nav"
  />
</template>

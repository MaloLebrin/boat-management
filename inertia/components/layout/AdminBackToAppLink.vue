<script setup lang="ts">
import NavItem from '~/components/layout/NavItem.vue'
import { useT } from '~/composables/use_t'

/**
 * Seule sortie du back-office depuis la sidebar (#1170) : retour au tableau de
 * bord de l'application.
 */
const { t } = useT()
</script>

<template>
  <NavItem
    :name="t('nav.backToApp')"
    path="/dashboard"
    route="dashboard"
    icon="house"
    data-testid="admin-back-to-app"
  />
</template>

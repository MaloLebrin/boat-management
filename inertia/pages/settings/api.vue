<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import SettingsShell from '~/components/settings/SettingsShell.vue'
import SettingsApiTab from '~/components/settings/tabs/SettingsApiTab.vue'
import { useT } from '~/composables/use_t'
import type { SettingsApiProps } from '#shared/types/public_api'

const props = defineProps<SettingsApiProps>()

const { t } = useT()
</script>

<template>
  <Head :title="t('settings.api.title')" />
  <SettingsShell>
    <SettingsApiTab v-bind="props" />
  </SettingsShell>
</template>

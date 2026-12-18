<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import SettingsShell from '~/components/settings/SettingsShell.vue'
import SettingsTagsTab from '~/components/settings/tags/SettingsTagsTab.vue'
import { useT } from '~/composables/use_t'
import type { SettingsTagsProps } from '#shared/types/tag'

const props = defineProps<SettingsTagsProps>()

const { t } = useT()
</script>

<template>
  <Head :title="t('settings.tags.title')" />
  <SettingsShell>
    <SettingsTagsTab v-bind="props" />
  </SettingsShell>
</template>

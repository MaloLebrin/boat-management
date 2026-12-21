<script setup lang="ts">
import { computed } from 'vue'
import { NAV_ICON_PATHS } from '~/components/layout/nav_icon_paths'

/**
 * Icône de navigation. Les tracés vivent dans `nav_icon_paths.ts` (#1174) :
 * un nom inconnu ne rend rien.
 */
const props = defineProps<{ name: string }>()

const paths = computed(() => NAV_ICON_PATHS[props.name] ?? [])
</script>

<template>
  <svg
    v-if="paths.length > 0"
    class="w-5 h-5 shrink-0"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path
      v-for="d in paths"
      :key="d"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="2"
      :d="d"
    />
  </svg>
</template>

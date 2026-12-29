<script setup lang="ts">
import { NAV_ICON_PATHS, type NavIconName } from '~/components/layout/nav_icon_paths'

/**
 * Icône de navigation. Les tracés vivent dans `nav_icon_paths.ts` (#1174),
 * `NavIconName` refuse au typecheck un nom qui n'en a pas.
 */
defineProps<{ name: NavIconName }>()
</script>

<template>
  <svg
    class="w-5 h-5 shrink-0"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path
      v-for="d in NAV_ICON_PATHS[name]"
      :key="d"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="2"
      :d="d"
    />
  </svg>
</template>

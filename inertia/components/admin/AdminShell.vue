<script setup lang="ts">
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useT } from '~/composables/use_t'

/**
 * Coquille des écrans du back-office plateforme `/admin/*` (#1121) : bandeau
 * « Back-office plateforme ». La navigation entre ses écrans vit dans la
 * sidebar, à la place du menu métier (#1170). Chaque page garde son propre
 * titre `h1`.
 */
const { t } = useT()
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
    <div class="border-b border-border pb-3">
      <p class="flex items-center gap-2 text-sm font-semibold text-fg-muted">
        <BaseBadge variant="warning">{{ t('admin.shell.badge') }}</BaseBadge>
        {{ t('admin.shell.title') }}
      </p>
    </div>
    <slot />
  </div>
</template>

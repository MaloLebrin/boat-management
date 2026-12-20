<script setup lang="ts">
import BaseButton from '~/components/base/BaseButton.vue'
import { useT } from '~/composables/use_t'
import { TAG_BADGE_CLASSES } from '~/utils/tag_colors'
import type { TagColor } from '#shared/types/tag'

/** Pastille d'un tag (#1157), retirable quand elle sert de valeur d'un champ. */
withDefaults(defineProps<{ name: string; color: TagColor; removable?: boolean }>(), {
  removable: false,
})

const emit = defineEmits<{ (e: 'remove'): void }>()

const { t } = useT()
</script>

<template>
  <span
    :class="[
      'inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1',
      TAG_BADGE_CLASSES[color],
    ]"
    data-testid="tag-badge"
  >
    <span class="truncate">{{ name }}</span>
    <BaseButton
      v-if="removable"
      type="button"
      variant="ghost"
      size="icon"
      class="-mr-1 !h-4 !w-4 !p-0 text-current"
      :aria-label="t('common.tags.remove', { name })"
      data-testid="tag-badge-remove"
      @click="emit('remove')"
    >
      <span aria-hidden="true">×</span>
    </BaseButton>
  </span>
</template>

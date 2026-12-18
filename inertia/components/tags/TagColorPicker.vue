<script setup lang="ts">
import { useT } from '~/composables/use_t'
import { TAG_SWATCH_CLASSES } from '~/utils/tag_colors'
import { TAG_COLORS } from '#shared/constants/tags'
import type { TagColor } from '#shared/types/tag'

/** Choix de la couleur d'un tag parmi les palettes de marque (#1157). */
const props = defineProps<{ id: string; legend: string; error?: string }>()
const model = defineModel<TagColor>({ required: true })

const { t } = useT()
</script>

<template>
  <fieldset>
    <legend class="mb-1 text-sm font-medium text-fg">{{ legend }}</legend>
    <div class="flex flex-wrap gap-2">
      <label
        v-for="color in TAG_COLORS"
        :key="color"
        :title="t(`common.tags.colors.${color}`)"
        class="relative cursor-pointer"
      >
        <input
          v-model="model"
          type="radio"
          class="peer sr-only"
          :name="props.id"
          :value="color"
          :aria-label="t(`common.tags.colors.${color}`)"
          :data-testid="`tag-color-${color}`"
        />
        <span
          :class="[
            'block h-7 w-7 rounded-full ring-offset-2 ring-offset-surface peer-checked:ring-2 peer-checked:ring-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40',
            TAG_SWATCH_CLASSES[color],
          ]"
        />
      </label>
    </div>
    <p v-if="error" class="mt-1 text-sm text-danger">{{ error }}</p>
  </fieldset>
</template>

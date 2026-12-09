<script setup lang="ts">
import BaseCard from '~/components/base/BaseCard.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'

/**
 * Section du guide d'import (#872) : un titre, une liste de phrases déjà
 * traduites, et un slot pour ce qui ne tient pas dans une liste (tableau,
 * alerte). `ordered` numérote les étapes.
 */
withDefaults(
  defineProps<{
    title: string
    items?: string[]
    ordered?: boolean
  }>(),
  { items: () => [], ordered: false }
)
</script>

<template>
  <BaseCard>
    <section class="space-y-4 text-sm">
      <BaseHeading level="3" as="h2">{{ title }}</BaseHeading>
      <slot name="before" />
      <ol v-if="ordered && items.length > 0" class="space-y-2">
        <li
          v-for="(item, index) in items"
          :key="index"
          class="flex items-start gap-2 text-fg-muted"
        >
          <span
            class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-xs font-bold text-brand"
            >{{ index + 1 }}</span
          >
          {{ item }}
        </li>
      </ol>
      <ul v-else-if="items.length > 0" class="list-disc space-y-1.5 pl-5 text-fg-muted">
        <li v-for="(item, index) in items" :key="index">{{ item }}</li>
      </ul>
      <slot />
    </section>
  </BaseCard>
</template>

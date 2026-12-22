<script setup lang="ts">
import { ref, useId } from 'vue'
import type { HelpFaqGroup } from '#shared/types/marketing'

defineProps<{
  eyebrow: string
  title: string
  titleHighlight: string
  groups: HelpFaqGroup[]
}>()

// Préfixe des ids de réponse visés par `aria-controls` : `useId()` donne la même
// valeur au rendu serveur et à l'hydratation, et reste unique d'une section à l'autre.
const uid = useId()

// Un seul item ouvert à la fois, tous groupes confondus (clé `groupe-item`).
const openKey = ref<string | null>(null)

function toggle(key: string) {
  openKey.value = openKey.value === key ? null : key
}
</script>

<template>
  <section class="bg-cream px-6 py-12 lg:px-8 lg:py-16">
    <div class="mx-auto max-w-3xl">
      <p class="text-xs font-semibold uppercase tracking-widest text-fg-subtle">{{ eyebrow }}</p>
      <h2 class="mt-2 font-display text-2xl text-fg lg:text-3xl">
        {{ title }}
        <em class="text-coral-500 not-italic">{{ titleHighlight }}</em>
      </h2>

      <div v-for="(group, g) in groups" :key="g" class="mt-10">
        <h3 class="font-mono text-xs font-semibold uppercase tracking-widest text-coral-600">
          {{ group.title }}
        </h3>
        <dl class="mt-4 divide-y divide-bone">
          <div v-for="(item, i) in group.items" :key="i" class="py-4">
            <dt>
              <button
                type="button"
                class="flex w-full items-start justify-between gap-4 text-left"
                :aria-expanded="openKey === `${g}-${i}`"
                :aria-controls="`${uid}-answer-${g}-${i}`"
                @click="toggle(`${g}-${i}`)"
              >
                <span class="font-semibold text-fg">{{ item.q }}</span>
                <span
                  class="mt-0.5 shrink-0 text-fg-muted transition-transform duration-200"
                  :class="openKey === `${g}-${i}` ? 'rotate-45' : ''"
                  aria-hidden="true"
                  >+</span
                >
              </button>
            </dt>
            <!-- Repliée par `hidden`, pas `v-if` : `aria-controls` vise toujours un élément présent. -->
            <dd
              :id="`${uid}-answer-${g}-${i}`"
              :hidden="openKey !== `${g}-${i}`"
              class="mt-3 text-sm leading-relaxed text-fg-muted"
            >
              {{ item.a }}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  </section>
</template>

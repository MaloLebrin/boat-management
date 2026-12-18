<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import TagBadge from '~/components/tags/TagBadge.vue'
import type { TagSummary } from '#shared/types/tag'

/**
 * Pastilles des tags d'un objet (#1163). Avec `hrefFor`, chaque pastille mène
 * à la liste filtrée sur ce tag.
 */
defineProps<{
  tags: readonly TagSummary[]
  hrefFor?: (tag: TagSummary) => string
}>()
</script>

<template>
  <ul v-if="tags.length > 0" class="flex flex-wrap gap-1" data-testid="tag-list">
    <li v-for="tag in tags" :key="tag.id" class="max-w-full">
      <Link v-if="hrefFor" :href="hrefFor(tag)" class="rounded-full hover:opacity-80">
        <TagBadge :name="tag.name" :color="tag.color" />
      </Link>
      <TagBadge v-else :name="tag.name" :color="tag.color" />
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import BaseField from '~/components/base/BaseField.vue'
import TagBadge from '~/components/tags/TagBadge.vue'
import { useT } from '~/composables/use_t'
import { TAG_NAME_MAX_LENGTH, TAGS_PER_OBJECT_LIMIT } from '#shared/constants/tags'
import { cleanTagName, defaultTagColor, normalizeTagName } from '#shared/helpers/tag'
import type { TagColor, TagSummary } from '#shared/types/tag'

/**
 * Champ de tags d'une fiche (#1157).
 *
 * La valeur est une liste de **noms** : le serveur résout chaque nom dans le
 * catalogue de l'organisation et crée ceux qui n'existent pas encore
 * (`TagService.findOrCreateByNames`). Le champ se lie donc tel quel à un
 * `useForm`, sans aller-retour pour créer un tag. Un nom saisi qui existe déjà,
 * à la casse et aux accents près, reprend l'orthographe du catalogue. Au-delà
 * de `max` tags (par défaut `TAGS_PER_OBJECT_LIMIT`, la limite du serveur), le
 * champ n'accepte plus de saisie.
 */
const props = withDefaults(
  defineProps<{
    id: string
    /** Le catalogue de l'organisation, pour l'autocomplétion et les couleurs. */
    options: readonly TagSummary[]
    label?: string
    error?: string
    disabled?: boolean
    maxVisible?: number
    max?: number
  }>(),
  {
    label: undefined,
    error: undefined,
    disabled: false,
    maxVisible: 8,
    max: TAGS_PER_OBJECT_LIMIT,
  }
)
const model = defineModel<string[]>({ required: true })

const { t } = useT()

const query = ref('')
const open = ref(false)
const activeIndex = ref(0)
const listboxId = computed(() => `${props.id}-listbox`)
const optionId = (index: number) => `${props.id}-option-${index}`
const activeDescendant = computed(() =>
  open.value && suggestions.value[activeIndex.value] ? optionId(activeIndex.value) : undefined
)

const catalog = computed(
  () => new Map(props.options.map((tag) => [normalizeTagName(tag.name), tag]))
)
const isFull = computed(() => model.value.length >= props.max)
const selectedKeys = computed(() => new Set(model.value.map((name) => normalizeTagName(name))))

function colorOf(name: string): TagColor {
  return catalog.value.get(normalizeTagName(name))?.color ?? defaultTagColor(name)
}

interface Suggestion {
  key: string
  name: string
  color: TagColor
  isNew: boolean
}

const suggestions = computed<Suggestion[]>(() => {
  const typed = cleanTagName(query.value)
  const needle = normalizeTagName(typed)
  const matches = props.options
    .filter((tag) => !selectedKeys.value.has(normalizeTagName(tag.name)))
    .filter((tag) => normalizeTagName(tag.name).includes(needle))
    .slice(0, props.maxVisible)
    .map((tag) => ({ key: `tag-${tag.id}`, name: tag.name, color: tag.color, isNew: false }))
  const canCreate = needle !== '' && !catalog.value.has(needle) && !selectedKeys.value.has(needle)
  if (canCreate) {
    matches.push({ key: 'new', name: typed, color: defaultTagColor(typed), isNew: true })
  }
  return matches
})

function add(rawName: string) {
  const name = cleanTagName(rawName).slice(0, TAG_NAME_MAX_LENGTH)
  if (name === '' || isFull.value) return
  const key = normalizeTagName(name)
  if (!selectedKeys.value.has(key)) {
    model.value = [...model.value, catalog.value.get(key)?.name ?? name]
  }
  query.value = ''
  activeIndex.value = 0
}

function remove(index: number) {
  model.value = model.value.filter((_, position) => position !== index)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    open.value = true
    activeIndex.value = Math.max(0, Math.min(activeIndex.value + 1, suggestions.value.length - 1))
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex.value = Math.max(activeIndex.value - 1, 0)
  } else if (event.key === 'Enter' || event.key === ',') {
    if (cleanTagName(query.value) === '') return
    event.preventDefault()
    const active = suggestions.value[activeIndex.value]
    add(open.value && active ? active.name : query.value)
  } else if (event.key === 'Backspace' && query.value === '' && model.value.length > 0) {
    remove(model.value.length - 1)
  } else if (event.key === 'Escape') {
    open.value = false
  }
}

function onInput() {
  open.value = true
  activeIndex.value = 0
}
</script>

<template>
  <BaseField :html-for="id" :label="label ?? t('common.tags.label')" :error="error">
    <div
      class="flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface-elevated px-2 py-1.5 shadow-sm focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20"
      :data-invalid="error ? 'true' : undefined"
      data-testid="tag-input"
    >
      <TagBadge
        v-for="(name, index) in model"
        :key="normalizeTagName(name)"
        :name="name"
        :color="colorOf(name)"
        :removable="!disabled"
        @remove="remove(index)"
      />
      <div class="relative min-w-32 flex-1">
        <input
          :id="id"
          v-model="query"
          type="text"
          role="combobox"
          autocomplete="off"
          class="h-7 w-full bg-transparent px-1 text-sm text-fg placeholder:text-fg-subtle focus:outline-none"
          :placeholder="
            isFull ? t('common.tags.full', { max: String(max) }) : t('common.tags.placeholder')
          "
          :maxlength="TAG_NAME_MAX_LENGTH"
          :disabled="disabled || isFull"
          :aria-expanded="open && suggestions.length > 0"
          :aria-controls="listboxId"
          :aria-activedescendant="activeDescendant"
          aria-autocomplete="list"
          @input="onInput"
          @focus="open = true"
          @blur="open = false"
          @keydown="onKeydown"
        />
        <ul
          v-show="open && (suggestions.length > 0 || query !== '')"
          :id="listboxId"
          role="listbox"
          class="absolute top-full left-0 z-20 mt-1 max-h-60 w-64 overflow-y-auto rounded-lg border border-border bg-surface-elevated py-1 shadow-lg"
        >
          <li
            v-for="(suggestion, index) in suggestions"
            :id="optionId(index)"
            :key="suggestion.key"
            role="option"
            :aria-selected="index === activeIndex"
            :class="[
              'flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm',
              index === activeIndex ? 'bg-surface-muted' : '',
            ]"
            :data-testid="suggestion.isNew ? 'tag-input-create' : 'tag-input-option'"
            @mousedown.prevent="add(suggestion.name)"
            @mouseenter="activeIndex = index"
          >
            <span v-if="suggestion.isNew" class="text-fg-muted">
              {{ t('common.tags.create', { name: suggestion.name }) }}
            </span>
            <TagBadge v-else :name="suggestion.name" :color="suggestion.color" />
          </li>
          <li v-if="suggestions.length === 0" class="px-3 py-1.5 text-sm text-fg-subtle">
            {{ t('common.tags.empty') }}
          </li>
        </ul>
      </div>
    </div>
  </BaseField>
</template>

<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import BaseButton from '~/components/base/BaseButton.vue'
import TagFormField from '~/components/tags/TagFormField.vue'
import TagList from '~/components/tags/TagList.vue'
import { useFeatureFlags } from '~/composables/use_feature_flags'
import { useT } from '~/composables/use_t'
import type { InstrumentDevice } from '#shared/types/instruments'
import type { TagSummary } from '#shared/types/tag'

/**
 * Tags d'un appareil annoncé par la boîte (#1329). L'appareil n'a pas de
 * formulaire : on n'édite ici que ses tags.
 */
const props = defineProps<{
  boatId: number
  device: InstrumentDevice
  canEdit: boolean
}>()

const { t } = useT()
const { isEnabled } = useFeatureFlags()

// Le service worker peut rendre un inventaire mis en cache avant #1329, sans
// `tags`. On ne les connaît alors pas : les éditer effacerait ceux du serveur.
const tags = computed<TagSummary[] | undefined>(() => props.device.tags)

const isEditing = ref(false)
const form = useForm({ tags: [] as string[] })

function open() {
  form.clearErrors()
  form.tags = (tags.value ?? []).map((tag) => tag.name)
  isEditing.value = true
}

function submit() {
  form.patch(`/boats/${props.boatId}/instrument-devices/${props.device.id}/tags`, {
    preserveScroll: true,
    // Le reste de l'onglet (jauges, courbes) ne se recharge pas pour un tag.
    only: ['inventory', 'tagOptions'],
    onSuccess: () => (isEditing.value = false),
  })
}
</script>

<template>
  <form
    v-if="isEditing"
    class="mt-3 space-y-3"
    data-testid="device-tags-form"
    @submit.prevent="submit"
  >
    <TagFormField :id="`device-tags-${device.id}`" v-model="form.tags" :errors="form.errors" />
    <div class="flex items-center gap-2">
      <BaseButton type="submit" size="sm" :disabled="form.processing">
        {{ t('common.save') }}
      </BaseButton>
      <BaseButton variant="ghost" size="sm" type="button" @click="isEditing = false">
        {{ t('common.cancel') }}
      </BaseButton>
    </div>
  </form>
  <div v-else class="mt-2 flex flex-wrap items-center gap-2">
    <TagList :tags="tags ?? []" />
    <BaseButton
      v-if="canEdit && tags && isEnabled('tags')"
      variant="ghost"
      size="sm"
      type="button"
      data-testid="device-tags-edit"
      @click="open"
    >
      {{ t('common.tags.edit') }}
    </BaseButton>
  </div>
</template>

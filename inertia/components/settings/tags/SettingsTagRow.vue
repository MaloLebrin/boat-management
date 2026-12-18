<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import { ref } from 'vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import TagBadge from '~/components/tags/TagBadge.vue'
import TagColorPicker from '~/components/tags/TagColorPicker.vue'
import { useT } from '~/composables/use_t'
import { SETTINGS_TAGS_PATH, TAG_NAME_MAX_LENGTH } from '#shared/constants/tags'
import type { TagPayload, TagRow } from '#shared/types/tag'

/** Ligne du catalogue : lecture, ou édition en place du nom et de la couleur (#1157). */
const props = defineProps<{ tag: TagRow; canManage: boolean; canDelete: boolean }>()
const emit = defineEmits<{ (e: 'delete', tag: TagRow): void }>()

const { t } = useT()

const editing = ref(false)
const form = useForm<TagPayload>({ name: props.tag.name, color: props.tag.color })

function startEditing() {
  form.defaults({ name: props.tag.name, color: props.tag.color })
  form.reset()
  form.clearErrors()
  editing.value = true
}

function save() {
  form.put(`${SETTINGS_TAGS_PATH}/${props.tag.id}`, {
    preserveScroll: true,
    onSuccess: () => (editing.value = false),
  })
}
</script>

<template>
  <tr class="border-b border-border last:border-0" :data-testid="`tag-row-${tag.id}`">
    <td v-if="editing" class="px-4 py-3" colspan="3">
      <form class="space-y-3" @submit.prevent="save">
        <BaseInput
          :id="`tag-${tag.id}-name`"
          v-model="form.name"
          name="name"
          :label="t('settings.tags.form.name')"
          :maxlength="TAG_NAME_MAX_LENGTH"
          :error="form.errors.name"
        />
        <TagColorPicker
          :id="`tag-${tag.id}-color`"
          v-model="form.color"
          :legend="t('settings.tags.form.color')"
          :error="form.errors.color"
        />
        <div class="flex gap-2">
          <BaseButton type="submit" size="sm" :disabled="form.processing">
            {{ t('settings.tags.save') }}
          </BaseButton>
          <BaseButton type="button" size="sm" variant="ghost" @click="editing = false">
            {{ t('settings.tags.cancel') }}
          </BaseButton>
        </div>
      </form>
    </td>
    <template v-else>
      <td class="px-4 py-3">
        <TagBadge :name="tag.name" :color="tag.color" />
      </td>
      <td class="px-4 py-3 text-fg-muted">
        {{ t('settings.tags.usage', { count: String(tag.usageCount) }) }}
      </td>
      <td class="px-4 py-3 text-right whitespace-nowrap">
        <BaseButton
          v-if="canManage"
          type="button"
          size="sm"
          variant="ghost"
          data-testid="tag-edit"
          @click="startEditing"
        >
          {{ t('settings.tags.edit') }}
        </BaseButton>
        <BaseButton
          v-if="canDelete"
          type="button"
          size="sm"
          variant="danger"
          data-testid="tag-delete"
          @click="emit('delete', tag)"
        >
          {{ t('settings.tags.delete') }}
        </BaseButton>
      </td>
    </template>
  </tr>
</template>

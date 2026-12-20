<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import TagColorPicker from '~/components/tags/TagColorPicker.vue'
import { useT } from '~/composables/use_t'
import { SETTINGS_TAGS_PATH, TAG_NAME_MAX_LENGTH } from '#shared/constants/tags'
import type { TagPayload } from '#shared/types/tag'

/** Création d'un tag depuis le catalogue (#1157). */
defineProps<{ disabled: boolean }>()

const { t } = useT()

const form = useForm<TagPayload>({ name: '', color: 'sky' })

function submit() {
  form.post(SETTINGS_TAGS_PATH, {
    preserveScroll: true,
    onSuccess: () => form.reset('name'),
  })
}
</script>

<template>
  <BaseCard padded data-testid="tag-form">
    <template #header>
      <p class="text-sm font-semibold text-fg">{{ t('settings.tags.form.title') }}</p>
    </template>
    <form class="space-y-4" @submit.prevent="submit">
      <BaseInput
        id="tag-name"
        v-model="form.name"
        name="name"
        :label="t('settings.tags.form.name')"
        :placeholder="t('settings.tags.form.namePlaceholder')"
        :maxlength="TAG_NAME_MAX_LENGTH"
        :error="form.errors.name"
        :disabled="disabled"
      />
      <TagColorPicker
        id="tag-color"
        v-model="form.color"
        :legend="t('settings.tags.form.color')"
        :error="form.errors.color"
      />
      <BaseButton type="submit" :disabled="disabled || form.processing || form.name.trim() === ''">
        {{ t('settings.tags.form.submit') }}
      </BaseButton>
    </form>
  </BaseCard>
</template>

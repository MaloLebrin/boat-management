<script setup lang="ts">
import { computed } from 'vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useT } from '~/composables/use_t'
import { APP_LOCALES, toAppLocale, type AppLocale } from '#shared/helpers/locale_path'
import type { FormErrors } from '~/utils/form_errors'

/**
 * Langue de l'e-mail d'invitation du responsable (#1172) : création
 * d'organisation et (ré)invitation depuis la fiche. Champ `locale`, envoyé
 * tel quel au serveur (`vine.enum(APP_LOCALES)`).
 */
defineProps<{
  label: string
  hint?: string
  error?: string
  errors?: FormErrors
}>()

const model = defineModel<AppLocale>({ required: true })

const { t } = useT()

const options = computed(() =>
  APP_LOCALES.map((value) => ({
    value,
    label: t(`admin.organizations.invitationLocales.${value}`),
  }))
)
</script>

<template>
  <BaseSelect
    id="locale"
    :model-value="model"
    name="locale"
    :label="label"
    :hint="hint"
    :options="options"
    :error="error"
    :errors="errors"
    required
    data-testid="admin-invitation-locale"
    @update:model-value="(value) => (model = toAppLocale(String(value)))"
  />
</template>

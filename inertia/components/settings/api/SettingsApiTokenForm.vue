<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseCheckbox from '~/components/base/BaseCheckbox.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useT } from '~/composables/use_t'
import {
  API_TOKEN_EXPIRATIONS,
  API_TOKEN_SCOPES,
  type ApiTokenExpiration,
  type ApiTokenScope,
} from '#shared/types/public_api'

defineProps<{ disabled: boolean }>()

const { t } = useT()

const form = useForm<{ name: string; scopes: ApiTokenScope[]; expiresIn: ApiTokenExpiration }>({
  name: '',
  scopes: ['read:boats'],
  expiresIn: '90',
})

const expirationOptions = API_TOKEN_EXPIRATIONS.map((value) => ({
  value,
  label: t(`settings.api.expirations.${value}`),
}))

function scopeKey(scope: ApiTokenScope): string {
  return scope.replace(':', '_')
}

function toggleScope(scope: ApiTokenScope, checked: boolean) {
  form.scopes = checked
    ? [...new Set([...form.scopes, scope])]
    : form.scopes.filter((s) => s !== scope)
}

function submit() {
  form.post('/settings/api/tokens', {
    preserveScroll: true,
    onSuccess: () => form.reset('name'),
  })
}
</script>

<template>
  <BaseCard padded data-testid="api-token-form">
    <template #header>
      <p class="text-sm font-semibold text-fg">{{ t('settings.api.form.title') }}</p>
    </template>
    <p v-if="disabled" class="text-sm text-warning">{{ t('settings.api.form.limitReached') }}</p>
    <form v-else class="space-y-4" @submit.prevent="submit">
      <BaseInput
        id="api-token-name"
        v-model="form.name"
        name="name"
        :label="t('settings.api.form.name')"
        :placeholder="t('settings.api.form.namePlaceholder')"
        :error="form.errors.name"
      />
      <fieldset class="space-y-2">
        <legend class="mb-1 text-sm font-medium text-fg">
          {{ t('settings.api.form.scopes') }}
        </legend>
        <BaseCheckbox
          v-for="scope in API_TOKEN_SCOPES"
          :id="`api-scope-${scopeKey(scope)}`"
          :key="scope"
          :name="`scopes.${scope}`"
          :model-value="form.scopes.includes(scope)"
          :label="t(`settings.api.scopes.${scopeKey(scope)}`)"
          @update:model-value="(checked: boolean) => toggleScope(scope, checked)"
        />
        <p v-if="form.errors.scopes" class="text-sm text-danger">{{ form.errors.scopes }}</p>
      </fieldset>
      <BaseSelect
        id="api-token-expires"
        v-model="form.expiresIn"
        name="expiresIn"
        :label="t('settings.api.form.expiresIn')"
        :options="expirationOptions"
        :error="form.errors.expiresIn"
      />
      <BaseButton type="submit" :disabled="form.processing || form.scopes.length === 0">
        {{ t('settings.api.form.submit') }}
      </BaseButton>
    </form>
  </BaseCard>
</template>

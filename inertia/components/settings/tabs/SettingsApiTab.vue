<script setup lang="ts">
import BaseAlert from '~/components/base/BaseAlert.vue'
import BaseCopyField from '~/components/base/BaseCopyField.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import SettingsApiTokenForm from '~/components/settings/api/SettingsApiTokenForm.vue'
import SettingsApiTokenList from '~/components/settings/api/SettingsApiTokenList.vue'
import { useT } from '~/composables/use_t'
import { API_V1_PREFIX } from '#shared/constants/public_api'
import type { SettingsApiProps } from '#shared/types/public_api'

/**
 * Jetons de l'API publique v1 (#873) : création, liste, révocation. Le secret
 * d'un jeton n'est montré qu'une fois, juste après sa création.
 */
defineProps<SettingsApiProps>()

const { t } = useT()
</script>

<template>
  <div class="space-y-6">
    <div>
      <BaseHeading level="2" class="mb-2">{{ t('settings.api.title') }}</BaseHeading>
      <p class="text-sm text-fg-muted">
        {{
          t('settings.api.description', {
            prefix: API_V1_PREFIX,
            limit: String(rateLimitPerMinute),
          })
        }}
      </p>
    </div>

    <BaseAlert
      v-if="createdToken"
      variant="success"
      :title="t('settings.api.created.title', { name: createdToken.name })"
      data-testid="api-token-created"
    >
      <p class="mb-3 text-sm">{{ t('settings.api.created.once') }}</p>
      <BaseCopyField
        :model-value="createdToken.secret"
        :aria-label="t('settings.api.created.label')"
        name="apiTokenSecret"
      />
    </BaseAlert>

    <SettingsApiTokenForm :disabled="tokens.filter((row) => !row.expired).length >= maxTokens" />

    <SettingsApiTokenList :tokens="tokens" />
  </div>
</template>

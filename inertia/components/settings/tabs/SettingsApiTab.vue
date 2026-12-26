<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { onMounted, ref, watch } from 'vue'
import BaseAlert from '~/components/base/BaseAlert.vue'
import BaseCopyField from '~/components/base/BaseCopyField.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import SettingsApiTokenForm from '~/components/settings/api/SettingsApiTokenForm.vue'
import SettingsApiTokenList from '~/components/settings/api/SettingsApiTokenList.vue'
import { useAppBrand } from '~/composables/use_app_brand'
import { useT } from '~/composables/use_t'
import { API_V1_PREFIX } from '#shared/constants/public_api'
import type { CreatedApiToken, SettingsApiProps } from '#shared/types/public_api'

/**
 * Jetons de l'API publique v1 (#873) : création, liste, révocation. Le secret
 * d'un jeton n'est montré qu'une fois, juste après sa création.
 *
 * Inertia écrit les props de page dans `history.state` : laissé là, le secret
 * réapparaîtrait sur Précédent / Suivant ou à la restauration de l'onglet. Il
 * est donc recopié dans un état local, puis la prop est remise à `null` dans
 * l'historique (`router.replaceProp`). Au montage et non au `setup` : le
 * premier rendu client doit égaler le HTML du serveur, et le SSR n'a pas
 * d'historique.
 */
const props = defineProps<SettingsApiProps>()

const { t } = useT()
const { appName } = useAppBrand()

const revealed = ref<CreatedApiToken | null>(props.createdToken)

function forgetFromHistory(token: CreatedApiToken | null) {
  if (!token) return
  revealed.value = token
  router.replaceProp('createdToken', null)
}

onMounted(() => forgetFromHistory(props.createdToken))
watch(() => props.createdToken, forgetFromHistory)
</script>

<template>
  <div class="space-y-6">
    <div>
      <BaseHeading level="2" class="mb-2">{{ t('settings.api.title') }}</BaseHeading>
      <p class="text-sm text-fg-muted">
        {{
          t('settings.api.description', {
            appName,
            prefix: API_V1_PREFIX,
            limit: String(rateLimitPerMinute),
          })
        }}
      </p>
    </div>

    <BaseAlert
      v-if="revealed"
      variant="success"
      :title="t('settings.api.created.title', { name: revealed.name })"
      data-testid="api-token-created"
    >
      <p class="mb-3 text-sm">{{ t('settings.api.created.once') }}</p>
      <BaseCopyField
        :model-value="revealed.secret"
        :aria-label="t('settings.api.created.label')"
        name="apiTokenSecret"
      />
    </BaseAlert>

    <SettingsApiTokenForm :disabled="tokens.filter((row) => !row.expired).length >= maxTokens" />

    <SettingsApiTokenList :tokens="tokens" />
  </div>
</template>

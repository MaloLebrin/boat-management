<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import { computed, ref, watch } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseCheckbox from '~/components/base/BaseCheckbox.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import { useT } from '~/composables/use_t'
import type { OrganizationSsoSettings } from '#shared/types/sso'

/**
 * Connexion SSO de l'organisation (#874) : domaine e-mail et inscription par
 * domaine. Formulaire avec `organization.manage` au plan Entreprise, lecture
 * seule sinon ; hors Entreprise, la carte présente l'offre.
 */
const props = defineProps<{ sso: OrganizationSsoSettings; canManage: boolean }>()

const { t } = useT()
const autoSignup = ref(props.sso.autoSignup)
// Après enregistrement, la page reste montée : on reprend la valeur du serveur
// (ex. inscription coupée quand le domaine est retiré).
watch(
  () => props.sso.autoSignup,
  (value) => {
    autoSignup.value = value
  }
)
const providerList = computed(() =>
  props.sso.providers.map((provider) => t(`auth.login.sso.${provider}`)).join(', ')
)
</script>

<template>
  <section data-testid="sso-settings">
    <BaseHeading level="2" class="mb-2">{{ t('settings.org.sso.title') }}</BaseHeading>
    <p class="mb-6 text-sm text-fg-muted">{{ t('settings.org.sso.subtitle') }}</p>

    <BaseCard v-if="!sso.available">
      <p class="text-sm text-fg-muted" data-testid="sso-settings-unavailable">
        {{ t('settings.org.sso.unavailable') }}
      </p>
    </BaseCard>

    <Form
      v-else-if="canManage"
      :action="{ url: '/settings/org/sso', method: 'put' }"
      :options="{ preserveScroll: true }"
      #default="{ processing, errors }"
    >
      <BaseCard>
        <div class="space-y-4">
          <BaseInput
            name="domain"
            :label="t('settings.org.sso.domainLabel')"
            :placeholder="t('settings.org.sso.domainPlaceholder')"
            :hint="t('settings.org.sso.domainHint')"
            :model-value="sso.domain ?? ''"
            :errors="errors"
          />
          <BaseCheckbox
            v-model="autoSignup"
            name="autoSignup"
            :hint="t('settings.org.sso.autoSignupHint')"
          >
            {{ t('settings.org.sso.autoSignupLabel') }}
          </BaseCheckbox>
          <p class="text-sm text-fg-muted" data-testid="sso-settings-providers">
            {{
              sso.providers.length > 0
                ? t('settings.org.sso.providers', { list: providerList })
                : t('settings.org.sso.noProvider')
            }}
          </p>
        </div>
        <template #footer>
          <div class="flex justify-end">
            <BaseButton type="submit" variant="primary" :disabled="processing">
              {{ t('settings.org.sso.save') }}
            </BaseButton>
          </div>
        </template>
      </BaseCard>
    </Form>

    <BaseCard v-else>
      <div class="space-y-3 text-sm text-fg-muted">
        <p>{{ sso.domain ?? t('settings.org.sso.domainNone') }}</p>
        <BaseBadge :variant="sso.autoSignup ? 'success' : 'empty'">
          {{ t(sso.autoSignup ? 'settings.org.sso.on' : 'settings.org.sso.off') }}
        </BaseBadge>
        <p>{{ t('settings.org.readOnlyHint') }}</p>
      </div>
    </BaseCard>
  </section>
</template>

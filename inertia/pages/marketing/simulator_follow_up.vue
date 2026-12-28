<script lang="ts">
import AuthLayout from '~/layouts/auth.vue'
export default { layout: AuthLayout }
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Head } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import CsrfField from '~/components/auth/CsrfField.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useT } from '~/composables/use_t'

/**
 * Confirmation ou désinscription des relances du simulateur (#1314). Le lien signé
 * ouvre cette page sans rien changer ; le bouton envoie le POST sur la même URL.
 */
const props = defineProps<{
  intent: 'confirm' | 'unsubscribe'
  action: string
  done: boolean
}>()

const { t } = useT()

const texts = computed(() =>
  props.intent === 'confirm'
    ? {
        ask: t('simulator.follow_up_confirm_ask'),
        submit: t('simulator.follow_up_confirm_submit'),
        done: t('simulator.follow_up_confirm_done'),
      }
    : {
        ask: t('simulator.unsubscribe_confirm'),
        submit: t('simulator.unsubscribe_submit'),
        done: t('simulator.unsubscribe_done'),
      }
)
</script>

<template>
  <Head :title="t('simulator.follow_up_title')">
    <meta name="robots" content="noindex" />
  </Head>

  <div class="mx-auto w-full max-w-lg px-4 py-12">
    <BaseCard>
      <BaseHeading level="1">{{ t('simulator.follow_up_title') }}</BaseHeading>
      <p
        v-if="props.done"
        class="mt-3 text-sm text-fg-muted"
        role="status"
        data-testid="simulator-follow-up-done"
      >
        {{ texts.done }}
      </p>
      <template v-else>
        <p class="mt-3 text-sm text-fg-muted">{{ texts.ask }}</p>
        <Form :action="{ url: props.action, method: 'post' }" class="mt-5">
          <template #default="{ processing }">
            <CsrfField />
            <BaseButton
              type="submit"
              :disabled="processing"
              data-testid="simulator-follow-up-submit"
            >
              {{ texts.submit }}
            </BaseButton>
          </template>
        </Form>
      </template>
    </BaseCard>
  </div>
</template>

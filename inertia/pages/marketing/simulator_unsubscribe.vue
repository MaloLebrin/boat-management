<script lang="ts">
import AuthLayout from '~/layouts/auth.vue'
export default { layout: AuthLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import CsrfField from '~/components/auth/CsrfField.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useT } from '~/composables/use_t'

/**
 * Désinscription des relances du simulateur (#1314). Le lien signé ouvre cette
 * page sans rien changer ; le bouton envoie le POST sur la même URL signée.
 */
const props = defineProps<{
  action: string
  done: boolean
}>()

const { t } = useT()
</script>

<template>
  <Head :title="t('simulator.unsubscribe_title')">
    <meta name="robots" content="noindex" />
  </Head>

  <div class="mx-auto w-full max-w-lg px-4 py-12">
    <BaseCard>
      <BaseHeading level="1">{{ t('simulator.unsubscribe_title') }}</BaseHeading>
      <p
        v-if="props.done"
        class="mt-3 text-sm text-fg-muted"
        role="status"
        data-testid="simulator-unsubscribe-done"
      >
        {{ t('simulator.unsubscribe_done') }}
      </p>
      <template v-else>
        <p class="mt-3 text-sm text-fg-muted">{{ t('simulator.unsubscribe_confirm') }}</p>
        <Form :action="{ url: props.action, method: 'post' }" class="mt-5">
          <template #default="{ processing }">
            <CsrfField />
            <BaseButton
              type="submit"
              :disabled="processing"
              data-testid="simulator-unsubscribe-submit"
            >
              {{ t('simulator.unsubscribe_submit') }}
            </BaseButton>
          </template>
        </Form>
      </template>
    </BaseCard>
  </div>
</template>

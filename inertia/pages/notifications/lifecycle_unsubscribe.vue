<script lang="ts">
import AuthLayout from '~/layouts/auth.vue'
export default { layout: AuthLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { Form, Link } from '@adonisjs/inertia/vue'
import CsrfField from '~/components/auth/CsrfField.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useT } from '~/composables/use_t'

/**
 * Désinscription des conseils et relances par e-mail (#1318). Le lien signé
 * ouvre cette page sans rien changer ; le bouton envoie le POST sur la même
 * URL signée.
 */
const props = defineProps<{
  action: string
  done: boolean
}>()

const { t } = useT()
</script>

<template>
  <Head :title="t('notifications.lifecycleUnsubscribe.title')" />

  <div class="mx-auto w-full max-w-lg px-4 py-12">
    <BaseCard>
      <BaseHeading level="1">{{ t('notifications.lifecycleUnsubscribe.title') }}</BaseHeading>
      <p
        v-if="props.done"
        class="mt-3 text-sm text-fg-muted"
        data-testid="lifecycle-unsubscribe-done"
      >
        {{ t('notifications.lifecycleUnsubscribe.done') }}
      </p>
      <template v-else>
        <p class="mt-3 text-sm text-fg-muted">
          {{ t('notifications.lifecycleUnsubscribe.confirm') }}
        </p>
        <Form :action="{ url: props.action, method: 'post' }" class="mt-5">
          <template #default="{ processing }">
            <CsrfField />
            <BaseButton
              type="submit"
              :disabled="processing"
              data-testid="lifecycle-unsubscribe-submit"
            >
              {{ t('notifications.lifecycleUnsubscribe.submit') }}
            </BaseButton>
          </template>
        </Form>
      </template>
      <p class="mt-6 text-xs text-fg-subtle">
        <Link href="/settings/notifications" class="text-brand hover:underline">
          {{ t('notifications.lifecycleUnsubscribe.manage') }}
        </Link>
      </p>
    </BaseCard>
  </div>
</template>

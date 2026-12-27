<script lang="ts">
import AuthLayout from '~/layouts/auth.vue'
export default { layout: AuthLayout }
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Head } from '@inertiajs/vue3'
import { Form, Link } from '@adonisjs/inertia/vue'
import CsrfField from '~/components/auth/CsrfField.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useT } from '~/composables/use_t'
import type { EmailUnsubscribeTarget } from '../../../shared/types/notification'

/**
 * Désinscription en un clic depuis le pied d'un e-mail (#888). Le lien signé
 * ouvre cette page sans rien changer (les antivirus de messagerie suivent
 * les liens) ; le bouton envoie le POST sur la même URL signée. La cible est
 * une famille, les rappels d'échéance, ou tout l'e-mail (#1317).
 */
const props = defineProps<{
  target: EmailUnsubscribeTarget
  action: string
  done: boolean
}>()

const { t } = useT()

/** Phrase de la cible, avant (`confirm`) ou après (`done`) la désinscription. */
const message = computed(() => {
  const step = props.done ? 'done' : 'confirm'
  if (props.target === 'allEmails') return t(`notifications.unsubscribe.${step}All`)
  if (props.target === 'deadlines') return t(`notifications.unsubscribe.${step}Deadlines`)
  return t(`notifications.unsubscribe.${step}`, {
    family: t(`notifications.families.${props.target}.label`),
  })
})
</script>

<template>
  <Head :title="t('notifications.unsubscribe.title')" />

  <div class="mx-auto w-full max-w-lg px-4 py-12">
    <BaseCard>
      <BaseHeading level="1">{{ t('notifications.unsubscribe.title') }}</BaseHeading>
      <p
        class="mt-3 text-sm text-fg-muted"
        :data-testid="props.done ? 'unsubscribe-done' : undefined"
      >
        {{ message }}
      </p>
      <Form v-if="!props.done" :action="{ url: props.action, method: 'post' }" class="mt-5">
        <template #default="{ processing }">
          <CsrfField />
          <BaseButton type="submit" :disabled="processing" data-testid="unsubscribe-submit">
            {{ t('notifications.unsubscribe.submit') }}
          </BaseButton>
        </template>
      </Form>
      <p class="mt-6 text-xs text-fg-subtle">
        <Link href="/settings/notifications" class="text-brand hover:underline">
          {{ t('notifications.unsubscribe.manage') }}
        </Link>
      </p>
    </BaseCard>
  </div>
</template>

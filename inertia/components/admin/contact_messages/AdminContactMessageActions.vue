<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import BaseButton from '~/components/base/BaseButton.vue'
import { useT } from '~/composables/use_t'
import { ADMIN_CONTACT_MESSAGES_PATH } from '#shared/constants/admin'
import { availableContactMessageActions, contactReplyMailto } from '#shared/helpers/contact_message'
import type { AdminContactMessageAction, AdminContactMessageDetail } from '#shared/types/admin'

/**
 * Traitement d'un message, fiche `/admin/contact-messages/:id` (#1136) :
 * répondre depuis le client mail (adresse et objet pré-remplis, objet dans la
 * langue de l'expéditeur), puis marquer
 * traité, rouvrir ou archiver. Seules les actions qui changent le statut sont
 * proposées ; le serveur redirige en arrière avec un flash.
 */
const props = defineProps<{
  message: AdminContactMessageDetail
}>()

const { t } = useT()

const processing = ref(false)

const actions = computed(() => availableContactMessageActions(props.message.status))

// Objet déjà traduit par le serveur, dans la langue de l'expéditeur.
const replyHref = computed(() =>
  contactReplyMailto(props.message.email, props.message.replySubject)
)

function apply(action: AdminContactMessageAction) {
  router.patch(
    `${ADMIN_CONTACT_MESSAGES_PATH}/${props.message.id}/status`,
    { action },
    {
      preserveScroll: true,
      onStart: () => (processing.value = true),
      onFinish: () => (processing.value = false),
    }
  )
}
</script>

<template>
  <div
    class="flex flex-wrap gap-2"
    role="group"
    :aria-label="t('admin.contactMessages.show.actionsLabel')"
    data-testid="admin-contact-message-actions"
  >
    <!-- `BaseButton` rend un `href` `mailto:` en ancre brute : pas de visite Inertia. -->
    <BaseButton :href="replyHref" variant="primary" data-testid="admin-contact-message-reply">
      {{ t('admin.contactMessages.show.reply') }}
    </BaseButton>
    <BaseButton
      v-for="action in actions"
      :key="action"
      variant="secondary"
      :disabled="processing"
      :data-testid="`admin-contact-message-action-${action}`"
      @click="apply(action)"
    >
      {{ t(`admin.contactMessages.show.${action}`) }}
    </BaseButton>
  </div>
</template>

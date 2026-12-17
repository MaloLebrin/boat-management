<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { Head } from '@inertiajs/vue3'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminContactMessageDetails from '~/components/admin/contact_messages/AdminContactMessageDetails.vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useT } from '~/composables/use_t'
import type { AdminContactMessageShowProps } from '#shared/types/admin'

/**
 * Fiche d'un message de contact, en lecture seule (#1125). La réponse part du
 * client mail : `BaseButton` rend un `mailto:` en ancre brute.
 */
defineProps<AdminContactMessageShowProps>()

const { t } = useT()
</script>

<template>
  <Head :title="`${message.firstName} ${message.lastName}`" />
  <AdminShell>
    <header class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <Link route="admin.contactMessages.index" class="text-sm text-brand hover:underline">
          {{ t('admin.contactMessages.show.back') }}
        </Link>
        <BaseHeading level="1" class="mt-2">
          {{ message.firstName }} {{ message.lastName }}
        </BaseHeading>
        <BaseBadge variant="info" class="mt-2">
          {{ t(`admin.contactMessages.subjects.${message.subject}`) }}
        </BaseBadge>
      </div>
      <BaseButton
        :href="`mailto:${message.email}`"
        variant="secondary"
        data-testid="admin-contact-message-reply"
      >
        {{ t('admin.contactMessages.show.reply') }}
      </BaseButton>
    </header>

    <div class="grid gap-6 lg:grid-cols-3">
      <BaseCard class="lg:col-span-2">
        <template #header>
          <h2 class="font-semibold text-fg">{{ t('admin.contactMessages.show.message') }}</h2>
        </template>
        <p
          class="text-sm whitespace-pre-line break-words text-fg"
          data-testid="admin-contact-message-body"
        >
          {{ message.message }}
        </p>
      </BaseCard>
      <AdminContactMessageDetails :message="message" />
    </div>
  </AdminShell>
</template>

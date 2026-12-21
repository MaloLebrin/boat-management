<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import { computed } from 'vue'
import AdminInvitationLocaleSelect from '~/components/admin/organizations/AdminInvitationLocaleSelect.vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import { ADMIN_ORGANIZATIONS_PATH } from '#shared/constants/admin'
import { toAppLocale } from '#shared/helpers/locale_path'
import type { AdminOrganizationDetail } from '#shared/types/admin'

/**
 * Invitation du responsable, fiche `/admin/organizations/:id` (#1152) :
 * affichée tant que l'organisation n'a aucun membre. Montre l'invitation en
 * attente et (ré)envoie un lien — même adresse ou une autre ; l'ancien lien
 * cesse alors de fonctionner.
 */
const props = defineProps<{
  organization: AdminOrganizationDetail
}>()

const { t, locale } = useT()
const { formatDateTime } = useDateFormat()

const invitation = computed(() => props.organization.ownerInvitation)
const locked = computed(() => props.organization.deletionRequestedAt !== null)
// `useForm` : l'erreur VineJS (`errors.email`) revient sur le champ — une
// adresse refusée par le serveur ne doit pas recharger la carte en silence.
// Langue de l'e-mail (#1172) : celle de l'écran par défaut.
const form = useForm({
  email: props.organization.ownerInvitation?.email ?? '',
  locale: toAppLocale(locale.value),
})

function onSubmit() {
  if (form.email.trim() === '') return
  form.post(`${ADMIN_ORGANIZATIONS_PATH}/${props.organization.id}/owner-invitation`, {
    preserveScroll: true,
  })
}
</script>

<template>
  <BaseCard data-testid="admin-organization-owner-invitation">
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.organizations.ownerInvitation.title') }}</h2>
    </template>
    <p class="text-sm text-fg-muted">{{ t('admin.organizations.ownerInvitation.intro') }}</p>

    <div
      v-if="invitation"
      class="mt-3 flex flex-wrap items-center gap-2 text-sm"
      data-testid="admin-owner-invitation-pending"
    >
      <span class="font-medium text-fg">{{ invitation.email }}</span>
      <BaseBadge v-if="invitation.expired" variant="danger">
        {{ t('admin.organizations.ownerInvitation.expired') }}
      </BaseBadge>
      <span v-else class="text-fg-muted">
        {{
          t('admin.organizations.ownerInvitation.expiresAt', {
            date: formatDateTime(invitation.expiresAt),
          })
        }}
      </span>
    </div>
    <p v-else class="mt-3 text-sm text-fg-subtle" data-testid="admin-owner-invitation-none">
      {{ t('admin.organizations.ownerInvitation.none') }}
    </p>

    <p v-if="locked" class="mt-3 text-sm text-fg-subtle">
      {{ t('admin.organizations.management.pendingDeletion') }}
    </p>
    <form v-else class="mt-4 flex flex-wrap items-end gap-3" @submit.prevent="onSubmit">
      <BaseInput
        v-model="form.email"
        name="email"
        type="email"
        autocomplete="off"
        class="min-w-56 flex-1"
        :label="t('admin.organizations.ownerInvitation.email')"
        required
        :error="form.errors.email"
        data-testid="admin-owner-invitation-email"
      />
      <AdminInvitationLocaleSelect
        v-model="form.locale"
        class="min-w-40"
        :label="t('admin.organizations.ownerInvitation.locale')"
        :error="form.errors.locale"
      />
      <BaseButton
        type="submit"
        variant="primary"
        size="sm"
        :disabled="form.processing || form.email.trim() === ''"
        data-testid="admin-owner-invitation-submit"
      >
        {{
          invitation
            ? t('admin.organizations.ownerInvitation.resend')
            : t('admin.organizations.ownerInvitation.send')
        }}
      </BaseButton>
    </form>
  </BaseCard>
</template>

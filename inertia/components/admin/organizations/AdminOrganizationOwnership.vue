<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useT } from '~/composables/use_t'
import { ADMIN_ORGANIZATIONS_PATH } from '#shared/constants/admin'
import type { AdminOrganizationDetail } from '#shared/types/admin'

/**
 * Transfert de propriété, fiche `/admin/organizations/:id` (#1140) : un
 * membre de l'équipe reçoit le rôle `admin`. Les admins en place gardent leur
 * rôle. Le serveur rejoue les garde-fous (compte suspendu ou anonymisé,
 * suppression programmée) : l'écran ne propose que les candidats plausibles.
 */
const props = defineProps<{
  organization: AdminOrganizationDetail
}>()

const { t } = useT()

const candidates = computed(() =>
  props.organization.members
    .filter((member) => member.role === 'member' || member.role === 'mechanic')
    .map((member) => ({
      value: member.userId,
      label: `${member.fullName ?? member.email} (${t(`settings.members.roles.${member.role}`)})`,
    }))
)

const locked = computed(() => props.organization.deletionRequestedAt !== null)
const selected = ref<number | ''>('')
const confirmOpen = ref(false)
const selectedLabel = computed(
  () => candidates.value.find((option) => option.value === selected.value)?.label ?? ''
)

function onSelect(value: string | number) {
  selected.value = value === '' ? '' : Number(value)
}

function onConfirm() {
  if (selected.value === '') return
  router.post(
    `${ADMIN_ORGANIZATIONS_PATH}/${props.organization.id}/ownership`,
    { userId: selected.value },
    { preserveScroll: true, onSuccess: () => (selected.value = '') }
  )
}
</script>

<template>
  <BaseCard data-testid="admin-organization-ownership">
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.organizations.ownership.title') }}</h2>
    </template>
    <p class="text-sm text-fg-muted">{{ t('admin.organizations.ownership.intro') }}</p>
    <p v-if="locked" class="mt-3 text-sm text-fg-subtle">
      {{ t('admin.organizations.management.pendingDeletion') }}
    </p>
    <p v-else-if="candidates.length === 0" class="mt-3 text-sm text-fg-subtle">
      {{ t('admin.organizations.ownership.noCandidates') }}
    </p>
    <form v-else class="mt-4 flex flex-wrap items-end gap-3" @submit.prevent="confirmOpen = true">
      <BaseSelect
        :label="t('admin.organizations.ownership.member')"
        name="userId"
        class="min-w-56 flex-1"
        :model-value="selected"
        :options="candidates"
        required
        data-testid="admin-ownership-member"
        @update:model-value="onSelect"
      />
      <BaseButton
        type="submit"
        variant="primary"
        size="sm"
        :disabled="selected === ''"
        data-testid="admin-ownership-submit"
      >
        {{ t('admin.organizations.ownership.submit') }}
      </BaseButton>
    </form>

    <BaseConfirmModal
      v-model:open="confirmOpen"
      :title="t('admin.organizations.ownership.confirmTitle')"
      :message="t('admin.organizations.ownership.confirmMessage', { member: selectedLabel })"
      :confirm-label="t('admin.organizations.ownership.confirm')"
      @confirm="onConfirm"
    />
  </BaseCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Head, router } from '@inertiajs/vue3'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import SettingsMembersInviteForm from '~/components/settings/tabs/SettingsMembersInviteForm.vue'
import { useT } from '~/composables/use_t'
import type {
  OrganizationMemberData,
  OrganizationMembersPageProps,
} from '../../../shared/types/organization'

defineProps<OrganizationMembersPageProps>()

const { t } = useT()

const roleOptions = computed(() => [
  { label: t('organization.members.roles.admin'), value: 'admin' },
  { label: t('organization.members.roles.member'), value: 'member' },
  { label: t('organization.members.roles.mechanic'), value: 'mechanic' },
  { label: t('organization.members.roles.boat_owner'), value: 'boat_owner' },
])

function changeRole(memberId: number, role: string) {
  router.put(`/organization/members/${memberId}`, { role }, { preserveScroll: true })
}

function removeMember(memberId: number) {
  router.delete(`/organization/members/${memberId}`, { preserveScroll: true })
}

function getInitials(member: OrganizationMemberData): string {
  if (member.fullName) {
    return member.fullName.charAt(0).toUpperCase()
  }
  return member.email.charAt(0).toUpperCase()
}
</script>

<template>
  <Head :title="t('organization.members.title')" />
  <div class="mx-auto w-full max-w-4xl px-6 py-10 sm:px-8">
    <BaseHeading level="1" class="mb-8">{{ t('organization.members.title') }}</BaseHeading>

    <!-- Flash messages -->

    <!-- Ajout par invitation (#1186) : l'invité accepte avant d'être membre. -->
    <section v-if="canManageMembers" class="mb-8" data-testid="members-invite">
      <h2 class="mb-1 text-sm font-semibold text-fg">
        {{ t('organization.members.invite.title') }}
      </h2>
      <p class="mb-3 text-sm text-fg-muted">{{ t('organization.members.invite.hint') }}</p>
      <SettingsMembersInviteForm :boat-options="boatOptions" :dismissible="false" />
    </section>

    <!-- Members table -->
    <BaseCard :padded="false">
      <table class="w-full">
        <thead>
          <tr class="border-b border-border">
            <th
              class="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-fg-muted"
            >
              {{ t('organization.members.table.member') }}
            </th>
            <th
              class="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-fg-muted"
            >
              {{ t('organization.members.table.role') }}
            </th>
            <th
              v-if="canManageMembers"
              class="px-6 py-3 text-right text-xs font-semibold uppercase tracking-wider text-fg-muted"
            >
              {{ t('organization.members.table.actions') }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="member in members"
            :key="member.id"
            class="border-b border-border last:border-b-0"
          >
            <td class="px-6 py-4">
              <div class="flex items-center gap-3">
                <div
                  class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-medium text-on-brand"
                >
                  {{ getInitials(member) }}
                </div>
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-fg">
                    {{ member.fullName ?? t('organization.members.noName') }}
                  </p>
                  <p class="truncate text-xs text-fg-muted">{{ member.email }}</p>
                </div>
              </div>
            </td>
            <td class="px-6 py-4">
              <template v-if="canManageMembers">
                <BaseSelect
                  :model-value="member.role"
                  :options="roleOptions"
                  @update:model-value="changeRole(member.id, String($event))"
                />
              </template>
              <template v-else>
                <BaseBadge :variant="member.role === 'admin' ? 'info' : 'neutral'">
                  {{ t(`organization.members.roles.${member.role}`) }}
                </BaseBadge>
              </template>
            </td>
            <td v-if="canManageMembers" class="px-6 py-4 text-right">
              <BaseButton variant="danger" size="sm" @click="removeMember(member.id)">
                {{ t('organization.members.remove') }}
              </BaseButton>
            </td>
          </tr>
        </tbody>
      </table>
    </BaseCard>
  </div>
</template>

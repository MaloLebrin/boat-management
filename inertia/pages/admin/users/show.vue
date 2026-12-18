<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { Head } from '@inertiajs/vue3'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminUserImpersonation from '~/components/admin/users/AdminUserImpersonation.vue'
import AdminUserAccount from '~/components/admin/users/AdminUserAccount.vue'
import AdminUserDeletion from '~/components/admin/users/AdminUserDeletion.vue'
import AdminUserMemberships from '~/components/admin/users/AdminUserMemberships.vue'
import AdminUserSecurity from '~/components/admin/users/AdminUserSecurity.vue'
import AdminUserSupportActions from '~/components/admin/users/AdminUserSupportActions.vue'
import BaseAlert from '~/components/base/BaseAlert.vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type { AdminUserShowProps } from '#shared/types/admin'

/**
 * Fiche d'un compte utilisateur (#1124), son impersonation en lecture seule
 * (#1141), ses actions de support (#1135) et sa suppression (#1139).
 */
defineProps<AdminUserShowProps>()

const { t } = useT()
const { formatDate } = useDateFormat()
</script>

<template>
  <Head :title="user.fullName ?? user.email" />
  <AdminShell>
    <header>
      <Link route="admin.users.index" class="text-sm text-brand hover:underline">
        {{ t('admin.users.show.back') }}
      </Link>
      <div class="mt-2 flex flex-wrap items-center gap-3">
        <BaseHeading level="1">{{ user.fullName ?? user.email }}</BaseHeading>
        <BaseBadge
          v-if="user.suspendedAt"
          variant="danger"
          data-testid="admin-user-suspended-badge"
        >
          {{ t('admin.users.badges.suspended') }}
        </BaseBadge>
        <BaseBadge
          v-if="user.deletionScheduledFor"
          variant="warning"
          data-testid="admin-user-deletion-badge"
        >
          {{ t('admin.users.badges.deletionRequested') }}
        </BaseBadge>
      </div>
    </header>

    <BaseAlert v-if="user.suspendedAt" variant="danger" data-testid="admin-user-suspended-alert">
      {{ t('admin.users.show.suspended', { date: formatDate(user.suspendedAt) }) }}
    </BaseAlert>

    <BaseAlert v-if="user.anonymizedAt" variant="danger" data-testid="admin-user-anonymized-alert">
      {{ t('admin.users.show.anonymized', { date: formatDate(user.anonymizedAt) }) }}
    </BaseAlert>
    <BaseAlert
      v-else-if="user.deletionRequestedAt && user.deletionScheduledFor"
      variant="warning"
      data-testid="admin-user-deletion-alert"
    >
      {{
        t('admin.users.show.deletionScheduled', {
          requested: formatDate(user.deletionRequestedAt),
          date: formatDate(user.deletionScheduledFor),
        })
      }}
    </BaseAlert>

    <div class="grid gap-6 lg:grid-cols-2">
      <AdminUserAccount :user="user" />
      <AdminUserSecurity :user="user" />
    </div>
    <AdminUserMemberships :memberships="user.memberships" />
    <AdminUserImpersonation :user="user" />
    <AdminUserSupportActions :user="user" />
    <AdminUserDeletion v-if="!user.anonymizedAt" :user="user" />
  </AdminShell>
</template>

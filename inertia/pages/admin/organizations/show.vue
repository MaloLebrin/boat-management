<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { Head } from '@inertiajs/vue3'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminOrganizationAiQuota from '~/components/admin/organizations/AdminOrganizationAiQuota.vue'
import AdminOrganizationBilling from '~/components/admin/organizations/AdminOrganizationBilling.vue'
import AdminOrganizationFlags from '~/components/admin/organizations/AdminOrganizationFlags.vue'
import AdminOrganizationGrantedModules from '~/components/admin/organizations/AdminOrganizationGrantedModules.vue'
import AdminOrganizationMembers from '~/components/admin/organizations/AdminOrganizationMembers.vue'
import AdminOrganizationOwnerInvitation from '~/components/admin/organizations/AdminOrganizationOwnerInvitation.vue'
import AdminOrganizationOverview from '~/components/admin/organizations/AdminOrganizationOverview.vue'
import AdminOrganizationOwnership from '~/components/admin/organizations/AdminOrganizationOwnership.vue'
import AdminOrganizationSubscription from '~/components/admin/organizations/AdminOrganizationSubscription.vue'
import BaseAlert from '~/components/base/BaseAlert.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import type { AdminOrganizationShowProps } from '#shared/types/admin'

/**
 * Fiche d'une organisation cliente (#1123) : lecture, plus le transfert de
 * propriété et la surcharge temporaire du quota IA (#1140) ; sans membre,
 * l'invitation de son responsable (#1152). Son abonnement s'offre ou se change
 * ici aussi, à travers Stripe ; ses modules offerts, sans lui.
 */
defineProps<AdminOrganizationShowProps>()

const { t } = useT()
const { formatDate } = useDateFormat()
</script>

<template>
  <Head :title="organization.name" />
  <AdminShell>
    <header>
      <Link route="admin.organizations.index" class="text-sm text-brand hover:underline">
        {{ t('admin.organizations.show.back') }}
      </Link>
      <BaseHeading level="1" class="mt-2">{{ organization.name }}</BaseHeading>
    </header>

    <BaseAlert
      v-if="organization.deletionRequestedAt"
      variant="danger"
      data-testid="admin-organization-deletion-alert"
    >
      {{
        t('admin.organizations.show.deletionRequested', {
          date: formatDate(organization.deletionRequestedAt),
        })
      }}
    </BaseAlert>

    <div class="grid gap-6 lg:grid-cols-2">
      <AdminOrganizationOverview :organization="organization" />
      <div class="space-y-6">
        <AdminOrganizationBilling :organization="organization" />
        <AdminOrganizationFlags :overrides="organization.flagOverrides" />
      </div>
    </div>
    <AdminOrganizationOwnerInvitation
      v-if="organization.members.length === 0"
      :organization="organization"
    />
    <AdminOrganizationMembers :members="organization.members" />
    <div class="grid gap-6 lg:grid-cols-2">
      <AdminOrganizationSubscription :organization="organization" />
      <AdminOrganizationGrantedModules :organization="organization" />
    </div>
    <div class="grid gap-6 lg:grid-cols-2">
      <AdminOrganizationOwnership :organization="organization" />
      <AdminOrganizationAiQuota :organization="organization" />
    </div>
  </AdminShell>
</template>

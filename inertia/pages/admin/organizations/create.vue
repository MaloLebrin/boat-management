<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Form, Link } from '@adonisjs/inertia/vue'
import { Head } from '@inertiajs/vue3'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminOrganizationCreateFields from '~/components/admin/organizations/AdminOrganizationCreateFields.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseFormErrorSummary from '~/components/base/BaseFormErrorSummary.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useT } from '~/composables/use_t'

/**
 * Création d'une organisation cliente (#1152) : l'organisation naît sans
 * membre, son responsable reçoit une invitation par e-mail et crée son compte
 * depuis le lien.
 */
const { t } = useT()

const RENDERED_FIELDS = ['organizationName', 'organizationType', 'fleetSize', 'email', 'locale']
</script>

<template>
  <Head :title="t('admin.organizations.create.title')" />
  <AdminShell>
    <header>
      <Link route="admin.organizations.index" class="text-sm text-brand hover:underline">
        {{ t('admin.organizations.show.back') }}
      </Link>
      <BaseHeading level="1" class="mt-2">{{ t('admin.organizations.create.title') }}</BaseHeading>
      <p class="mt-1 max-w-2xl text-sm text-fg-muted">
        {{ t('admin.organizations.create.intro') }}
      </p>
    </header>

    <BaseCard class="max-w-2xl">
      <Form
        route="admin.organizations.store"
        class="flex flex-col gap-4"
        data-testid="admin-organization-create-form"
        #default="{ processing, errors }"
      >
        <BaseFormErrorSummary
          :errors="errors"
          :handled-keys="RENDERED_FIELDS"
          :title="t('admin.organizations.create.errorSummary')"
        />
        <AdminOrganizationCreateFields :errors="errors" />
        <div class="flex justify-end">
          <BaseButton
            type="submit"
            variant="primary"
            :disabled="processing"
            data-testid="admin-organization-create-submit"
          >
            {{ t('admin.organizations.create.submit') }}
          </BaseButton>
        </div>
      </Form>
    </BaseCard>
  </AdminShell>
</template>

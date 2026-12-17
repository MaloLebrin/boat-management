<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminContactMessagesTable from '~/components/admin/contact_messages/AdminContactMessagesTable.vue'
import AdminContactMessagesToolbar from '~/components/admin/contact_messages/AdminContactMessagesToolbar.vue'
import BaseEmptyState from '~/components/base/BaseEmptyState.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import BasePagination from '~/components/base/BasePagination.vue'
import { visitList } from '~/composables/use_list_filters'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { ADMIN_CONTACT_MESSAGES_PATH } from '#shared/constants/admin'
import type { AdminContactMessagesIndexProps } from '#shared/types/admin'

/** Messages du formulaire de contact, les plus récents d'abord (#1125). */
const props = defineProps<AdminContactMessagesIndexProps>()

const { t } = useT()
const { formatNumber } = useNumberFormat()

function onPageChange(page: number) {
  visitList(ADMIN_CONTACT_MESSAGES_PATH, { ...props.filters, page })
}
</script>

<template>
  <Head :title="t('admin.contactMessages.title')" />
  <AdminShell>
    <header>
      <BaseHeading level="1">{{ t('admin.contactMessages.title') }}</BaseHeading>
      <p class="mt-1 text-sm text-fg-muted" data-testid="admin-contact-messages-count">
        {{
          t('admin.contactMessages.count', {
            count: String(messages.meta.total),
            formatted: formatNumber(messages.meta.total),
          })
        }}
      </p>
    </header>

    <AdminContactMessagesToolbar :filters="filters" />

    <BaseEmptyState v-if="messages.data.length === 0" :title="t('admin.contactMessages.empty')" />
    <template v-else>
      <AdminContactMessagesTable :messages="messages.data" />
      <BasePagination
        v-if="messages.meta.lastPage > 1"
        :page="messages.meta.currentPage"
        :page-count="messages.meta.lastPage"
        @update:page="onPageChange"
      />
    </template>
  </AdminShell>
</template>

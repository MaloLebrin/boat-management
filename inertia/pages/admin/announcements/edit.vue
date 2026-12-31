<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { Head } from '@inertiajs/vue3'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminAnnouncementForm from '~/components/admin/announcements/AdminAnnouncementForm.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useT } from '~/composables/use_t'
import type { AdminAnnouncementEditProps } from '#shared/types/admin'

defineProps<AdminAnnouncementEditProps>()

const { t } = useT()
</script>

<template>
  <Head :title="t('admin.announcements.form.editTitle')" />
  <AdminShell>
    <header>
      <Link route="admin.announcements.index" class="text-sm text-brand hover:underline">
        {{ t('admin.announcements.back') }}
      </Link>
      <BaseHeading level="1" class="mt-2">
        {{ t('admin.announcements.form.editTitle') }}
      </BaseHeading>
    </header>
    <AdminAnnouncementForm :announcement="announcement" />
  </AdminShell>
</template>

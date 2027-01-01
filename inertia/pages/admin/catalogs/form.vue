<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { Head } from '@inertiajs/vue3'
import { computed } from 'vue'
import AdminShell from '~/components/admin/AdminShell.vue'
import AdminCatalogForm from '~/components/admin/catalogs/AdminCatalogForm.vue'
import AdminCatalogUsageNotice from '~/components/admin/catalogs/AdminCatalogUsageNotice.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useT } from '~/composables/use_t'
import type { AdminCatalogFormProps } from '#shared/types/admin_catalog'

/** Ajout ou correction d'une entrée d'un référentiel partagé (#1362). */
const props = defineProps<AdminCatalogFormProps>()

const { t } = useT()

/**
 * Le formulaire repart des valeurs enregistrées dès qu'elles changent : le
 * serveur a pu y ajouter l'ancien nom en alias, qu'un second envoi effacerait
 * sinon. Après un refus elles sont inchangées, et la saisie est conservée.
 */
const formKey = computed(() => JSON.stringify(props.entry?.values ?? null))
const title = computed(() =>
  props.entry
    ? t('admin.catalogs.form.editTitle', { name: props.entry.name })
    : t('admin.catalogs.form.createTitle')
)
</script>

<template>
  <Head :title="title" />
  <AdminShell>
    <header>
      <Link
        route="admin.catalogs.index"
        :params="{ kind }"
        class="text-sm text-brand hover:underline"
      >
        {{ t('admin.catalogs.form.back', { catalog: t(`admin.catalogs.kinds.${kind}`) }) }}
      </Link>
      <BaseHeading level="1" class="mt-2">{{ title }}</BaseHeading>
      <p class="mt-1 text-sm text-fg-muted">
        {{ t(`admin.catalogs.kinds.${kind}`) }}
        <template v-if="entry?.parentName"> · {{ entry.parentName }}</template>
        <template v-if="entry?.slug"> · {{ entry.slug }}</template>
      </p>
    </header>

    <AdminCatalogUsageNotice :kind="kind" :entry="entry" />

    <BaseCard class="max-w-2xl">
      <AdminCatalogForm :key="formKey" v-bind="props" />
    </BaseCard>
  </AdminShell>
</template>

<script lang="ts">
import DefaultLayout from '~/layouts/default.vue'
export default { layout: DefaultLayout }
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import BaseAlert from '~/components/base/BaseAlert.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import SettingsShell from '~/components/settings/SettingsShell.vue'
import ImportGuideCard from '~/components/settings/import_guide/ImportGuideCard.vue'
import ImportGuideColumns from '~/components/settings/import_guide/ImportGuideColumns.vue'
import ImportGuideErrors from '~/components/settings/import_guide/ImportGuideErrors.vue'
import { useT } from '~/composables/use_t'
import {
  CONSENT_NO_TOKENS,
  CONSENT_YES_TOKENS,
  CSV_IMPORT_ASYNC_THRESHOLD,
  CSV_IMPORT_MAX_FILE_SIZE_MB,
  CSV_IMPORT_MAX_ROWS,
  CSV_IMPORT_PREVIEW_ROWS,
} from '#shared/constants/csv_import'
import type { CsvImportGuideProps } from '#shared/types/csv'

/**
 * Guide de préparation d'un fichier de flotte, bateaux et clients (#872).
 * Pendant in-app de `docs/user-guide/import-flotte.md`, ouvert depuis l'aide
 * de l'écran d'import. Les chiffres (limites, jetons de consentement) sont
 * lus dans les constantes que l'import applique.
 */
const props = defineProps<CsvImportGuideProps>()

const { t } = useT()

const G = 'settings.importGuide'
const list = (section: string, keys: string[], params: Record<string, string> = {}) =>
  keys.map((key) => t(`${G}.${section}.${key}`, params))

const access = computed(() => list('access', ['boats', 'clients', 'scope']))
const steps = computed(() => list('steps', ['s1', 's2', 's3', 's4', 's5', 's6']))
const common = computed(() =>
  list('common', ['template', 'firstSheet', 'headerRow', 'aliases', 'unknown', 'empty'])
)
const boatNotes = computed(() => list('boats', ['catalog', 'duplicates', 'quota', 'notImported']))
const consent = computed(() => [
  t(`${G}.clients.consentYes`, { values: CONSENT_YES_TOKENS.join(', ') }),
  t(`${G}.clients.consentNo`, {
    values: CONSENT_NO_TOKENS.filter((token) => token !== '').join(', '),
  }),
  t(`${G}.clients.consentOther`),
])
const csv = computed(() => list('csv', ['separator', 'encoding', 'quotes']))
const limits = computed(() => [
  t(`${G}.limits.size`, {
    size: String(CSV_IMPORT_MAX_FILE_SIZE_MB),
    rows: String(CSV_IMPORT_MAX_ROWS),
  }),
  t(`${G}.limits.async`, { threshold: String(CSV_IMPORT_ASYNC_THRESHOLD) }),
  t(`${G}.limits.preview`, { count: String(CSV_IMPORT_PREVIEW_ROWS) }),
  t(`${G}.limits.allOrNothing`),
])
const statuses = computed(() => list('statuses', ['ok', 'error', 'duplicate']))
const tips = computed(() => list('tips', ['clean', 'uniqueNames', 'registration', 'test', 'after']))
</script>

<template>
  <Head :title="t(`${G}.title`)" />
  <SettingsShell>
    <div class="space-y-6" data-testid="import-guide">
      <div class="space-y-3">
        <Link
          v-if="props.canOpenImport"
          href="/settings/import"
          class="text-sm font-medium text-brand hover:underline"
        >
          ← {{ t(`${G}.backToImport`) }}
        </Link>
        <BaseHeading level="2" as="h1">{{ t(`${G}.title`) }}</BaseHeading>
        <p class="text-sm text-fg-muted">{{ t(`${G}.intro`) }}</p>
      </div>

      <ImportGuideCard :title="t(`${G}.access.title`)" :items="access" />

      <ImportGuideCard :title="t(`${G}.steps.title`)" :items="steps" ordered>
        <p class="text-fg-muted">{{ t(`${G}.steps.order`) }}</p>
      </ImportGuideCard>

      <ImportGuideCard :title="t(`${G}.common.title`)" :items="common" />

      <ImportGuideCard :title="t(`${G}.boats.title`)" :items="boatNotes">
        <template #before>
          <ImportGuideColumns type="boats" />
        </template>
      </ImportGuideCard>

      <ImportGuideCard :title="t(`${G}.clients.title`)">
        <BaseAlert variant="warning">{{ t(`${G}.clients.nameWarning`) }}</BaseAlert>
        <ImportGuideColumns type="clients" />
        <div data-testid="import-guide-consent">
          <p class="mb-2 font-semibold text-fg">{{ t(`${G}.clients.consentTitle`) }}</p>
          <ul class="list-disc space-y-1.5 pl-5 text-fg-muted">
            <li v-for="(item, index) in consent" :key="index">{{ item }}</li>
          </ul>
        </div>
        <p class="text-fg-muted">{{ t(`${G}.clients.duplicates`) }}</p>
      </ImportGuideCard>

      <ImportGuideCard :title="t(`${G}.csv.title`)" :items="csv">
        <template #before>
          <p class="text-fg-muted">{{ t(`${G}.csv.intro`) }}</p>
        </template>
      </ImportGuideCard>

      <ImportGuideCard :title="t(`${G}.limits.title`)" :items="limits" />

      <ImportGuideCard :title="t(`${G}.statuses.title`)" :items="statuses" />

      <ImportGuideErrors />

      <ImportGuideCard :title="t(`${G}.tips.title`)" :items="tips">
        <BaseButton v-if="props.canOpenImport" href="/settings/import" variant="primary">
          {{ t(`${G}.goToImport`) }}
        </BaseButton>
      </ImportGuideCard>
    </div>
  </SettingsShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import CsvHelpModal from '~/components/settings/CsvHelpModal.vue'
import ImportExportCard from '~/components/settings/import/ImportExportCard.vue'
import ImportPreviewPanel from '~/components/settings/import/ImportPreviewPanel.vue'
import ImportUploadForm from '~/components/settings/import/ImportUploadForm.vue'
import { useSingleBoat } from '~/composables/use_single_boat'
import { useT } from '~/composables/use_t'
import {
  CSV_IMPORT_TYPES,
  type CsvBoatOption,
  type CsvImportPreviewData,
  type CsvImportType,
} from '#shared/types/csv'

const { t } = useT()

const props = withDefaults(
  defineProps<{
    boats: CsvBoatOption[]
    /**
     * Exports CSV ouverts par le plan (dès Pro). Un Starter arrive ici pour
     * importer sa flotte (#872) : la carte d'export lui est cachée.
     */
    canExport?: boolean
    preview: CsvImportPreviewData | null
    hasPendingImport: boolean
    /**
     * Import confié au job `ProcessCsvImport` (#934, au-delà de 500 lignes) :
     * le formulaire laisse la place à un encart jusqu'à la notification de fin.
     */
    importInProgress?: boolean
    /**
     * Au moins un type d'import autorisé par le plan **et** la capability
     * `import.run` (admin seul) — #715. Faux, la page garde ses exports : ils
     * s'arrêtent à `canExport`, ouvert dès le plan Pro et à tous les rôles.
     */
    canImport: boolean
    /**
     * Types d'import ouverts par le plan (`CSV_IMPORT_PLAN_FLAGS`) : les
     * dépenses dès Pro, l'historique d'entretien en Entreprise. Seuls ceux-là
     * sont proposés dans le sélecteur ; un type absent est signalé.
     */
    importTypes?: CsvImportType[]
    /**
     * Présélection par `?type=…&boatId=…` — le raccourci « Importer des
     * dépenses » de la page budget arrive ici. Déjà filtrés par le contrôleur.
     */
    initialType?: CsvImportType | null
    initialBoatId?: number | null
    /**
     * Flag `csvImport` coupé (#1104) : l'import est momentanément indisponible
     * — message dédié, sans renvoi vers un plan. Les exports restent proposés.
     */
    importUnavailable?: boolean
  }>(),
  {
    importTypes: () => [...CSV_IMPORT_TYPES],
    canExport: true,
    importInProgress: false,
    importUnavailable: false,
    initialType: null,
    initialBoatId: null,
  }
)

/** Flotte mono-bateau (#823) : le bateau est retenu d'office, sans sélecteur. */
const { singleBoatId } = useSingleBoat(() => props.boats)
const selectedBoatId = ref<string>(
  props.initialBoatId !== null && props.boats.some((b) => b.id === props.initialBoatId)
    ? String(props.initialBoatId)
    : (singleBoatId.value ?? '')
)
watch(singleBoatId, (boatId) => {
  if (boatId) selectedBoatId.value = boatId
})

const selectedType = ref<CsvImportType>(
  props.initialType !== null && props.importTypes.includes(props.initialType)
    ? props.initialType
    : (props.importTypes[0] ?? 'maintenance')
)

/** Type connu mais fermé par le plan — un admin Pro voit l'historique manquer. */
const restrictedTypes = computed(() =>
  CSV_IMPORT_TYPES.filter((type) => !props.importTypes.includes(type))
)
const showHelpModal = ref(false)

const boatOptions = computed(() => props.boats.map((b) => ({ value: String(b.id), label: b.name })))
</script>

<template>
  <div class="space-y-8">
    <div class="flex items-center justify-between">
      <BaseHeading level="2">{{ t('settings.import.title') }}</BaseHeading>
      <button
        type="button"
        class="rounded-full border border-border px-2.5 py-0.5 text-xs text-fg-muted hover:bg-surface-muted hover:text-fg"
        @click="showHelpModal = true"
      >
        {{ t('settings.import.help.openButton') }}
      </button>
    </div>

    <ImportExportCard
      v-if="canExport"
      v-model="selectedBoatId"
      :boats="boats"
      :boat-options="boatOptions"
      :single-boat-id="singleBoatId"
    />

    <BaseCard>
      <BaseHeading level="3" class="mb-4">{{ t('settings.import.importSection') }}</BaseHeading>

      <p
        v-if="importUnavailable"
        class="text-sm text-fg-muted"
        role="status"
        data-testid="import-unavailable"
      >
        {{ t('settings.import.unavailable') }}
      </p>

      <p v-else-if="!canImport" class="text-sm text-fg-muted">
        {{ t('settings.import.restricted') }}
      </p>

      <div
        v-else-if="importInProgress"
        class="rounded-lg border border-border bg-surface-muted p-4"
        role="status"
        data-testid="import-in-progress"
      >
        <p class="text-sm font-medium text-fg">{{ t('settings.import.inProgress.title') }}</p>
        <p class="mt-1 text-sm text-fg-muted">{{ t('settings.import.inProgress.body') }}</p>
      </div>

      <template v-else-if="!preview">
        <ImportUploadForm
          v-model:boat-id="selectedBoatId"
          v-model:type="selectedType"
          :boat-options="boatOptions"
          :single-boat-id="singleBoatId"
          :types="importTypes"
        />
        <p
          v-for="type in restrictedTypes"
          :key="type"
          class="mt-4 text-xs text-fg-muted"
          data-testid="import-type-restricted"
        >
          {{ t(`settings.import.typeRestricted.${type}`) }}
        </p>
      </template>

      <ImportPreviewPanel v-else :preview="preview" />
    </BaseCard>

    <CsvHelpModal v-model:open="showHelpModal" :type="preview?.type ?? selectedType" />
  </div>
</template>

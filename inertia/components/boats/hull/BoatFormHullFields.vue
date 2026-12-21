<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseCombobox, { type ComboboxOption } from '~/components/base/BaseCombobox.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import BoatFormAisFields from '~/components/boats/hull/BoatFormAisFields.vue'
import BoatFormDimensionsFields from '~/components/boats/hull/BoatFormDimensionsFields.vue'
import BoatFormIdentityFields from '~/components/boats/hull/BoatFormIdentityFields.vue'
import BoatFormLegalFields from '~/components/boats/hull/BoatFormLegalFields.vue'
import BoatFormPositionFields from '~/components/boats/hull/BoatFormPositionFields.vue'
import { useBoatFormDraft } from '~/composables/use_boat_form_draft'
import { useBoatOptions } from '~/composables/use_boat_options'
import { useT } from '~/composables/use_t'
import type { BoatEditPayload, PortForForm, PropulsionTypeUi } from '~/types/boat_form'
import type { BoatBrandOption, BoatModelOption } from '../../../../shared/types/boat_catalog'
import type { PortNameOption } from '../../../../shared/types/port'
import { locateBoatSpot, type BoatSpotLocation } from '~/utils/boat_spot_location'

const propulsionType = defineModel<PropulsionTypeUi>('propulsionType', { required: true })

const props = defineProps<{
  mode: 'create' | 'edit'
  boat?: BoatEditPayload
  showMastHeight: boolean
  errors: Record<string, string | string[] | undefined>
  ports?: PortForForm[]
  /** Ports de l'organisation proposés en suggestion du port d'attache (#579). */
  portOptions?: PortNameOption[]
  brands?: BoatBrandOption[]
  catalogModels?: BoatModelOption[]
  catalogBrandId?: number | null
}>()

const { t } = useT()
const { propulsionOptions, hullMaterialOptions } = useBoatOptions()

const name = ref('')
const registrationNumber = ref('')
const category = ref('')
const manufacturedAt = ref('')
const lengthM = ref('')
const beamM = ref('')
const draftM = ref('')
const mastHeightM = ref('')
const hullMaterial = ref('')
const yearBuilt = ref('')
const manufacturer = ref('')
const model = ref('')
const homePort = ref('')
const navigationCategory = ref('')
const armamentZone = ref('')
const hullIdentificationNumber = ref('')
const francisationNumber = ref('')
const flagCountry = ref('')
const maxPersons = ref('')
const mmsi = ref('')
const imoNumber = ref('')
const spotId = ref<number | ''>('')
const spotLocation = ref<BoatSpotLocation>({})

/**
 * Le port d'attache reste un champ texte libre (#579) : la liste ne fait que
 * proposer les ports de l'organisation. Une org sans module marina n'a
 * simplement aucune suggestion, et le champ se comporte comme avant.
 */
const homePortOptions = computed<ComboboxOption[]>(() =>
  (props.portOptions ?? []).map((port) => ({ value: String(port.id), label: port.name }))
)

function toStr(val: number | null | undefined): string {
  return val != null ? String(val) : ''
}

function syncFromBoat() {
  if (props.mode !== 'edit' || !props.boat) return
  const b = props.boat
  name.value = b.name ?? ''
  registrationNumber.value = b.registrationNumber ?? ''
  category.value = b.category ?? ''
  manufacturedAt.value = b.manufacturedAt ? b.manufacturedAt.slice(0, 10) : ''
  lengthM.value = toStr(b.lengthM)
  beamM.value = toStr(b.beamM)
  draftM.value = toStr(b.draftM)
  mastHeightM.value = toStr(b.mastHeightM)
  hullMaterial.value = b.hullMaterial ?? ''
  yearBuilt.value = toStr(b.yearBuilt)
  manufacturer.value = b.manufacturer ?? ''
  model.value = b.model ?? ''
  homePort.value = b.homePort ?? ''
  navigationCategory.value = b.navigationCategory ?? ''
  armamentZone.value = b.armamentZone ?? ''
  hullIdentificationNumber.value = b.hullIdentificationNumber ?? ''
  francisationNumber.value = b.francisationNumber ?? ''
  flagCountry.value = b.flagCountry ?? ''
  maxPersons.value = toStr(b.maxPersons)
  mmsi.value = b.mmsi ?? ''
  imoNumber.value = b.imoNumber ?? ''
  spotId.value = b.spotId ?? ''
}

function locateSpot() {
  spotLocation.value = locateBoatSpot(props.ports, spotId.value)
}

/**
 * Le brouillon ne range que des `string` (formulaire HTML natif) : la place et
 * la propulsion passent par ces deux vues texte.
 */
const spotIdText = computed({
  get: () => (spotId.value === '' ? '' : String(spotId.value)),
  set: (value: string) => {
    spotId.value = value === '' ? '' : Number(value)
  },
})
const propulsionTypeText = computed({
  get: () => propulsionType.value,
  set: (value: string) => {
    propulsionType.value = value as PropulsionTypeUi
  },
})

/**
 * Choisir une marque recharge les modèles par une visite partielle qui
 * **remonte la page** (le layout la clé sur l'URL) : sans brouillon, toute la
 * saisie repartait à vide à ce moment-là.
 */
useBoatFormDraft(
  String(props.boat?.id ?? 'new'),
  {
    name,
    registrationNumber,
    category,
    propulsionType: propulsionTypeText,
    manufacturedAt,
    lengthM,
    beamM,
    draftM,
    mastHeightM,
    hullMaterial,
    yearBuilt,
    manufacturer,
    model,
    homePort,
    navigationCategory,
    armamentZone,
    hullIdentificationNumber,
    francisationNumber,
    flagCountry,
    maxPersons,
    mmsi,
    imoNumber,
    spotId: spotIdText,
  },
  syncFromBoat
)
locateSpot()

// On resynchronise sur l'**identité** du bateau, pas sur la référence de la
// prop : cette dernière change à chaque visite partielle.
watch(
  () => props.boat?.id,
  () => {
    syncFromBoat()
    locateSpot()
  }
)
</script>

<template>
  <div class="space-y-6">
    <BaseInput
      id="name"
      name="name"
      :label="t('boats.hullFields.name')"
      v-model="name"
      :errors="errors"
    />
    <BaseInput
      id="registrationNumber"
      name="registrationNumber"
      :label="t('boats.hullFields.registrationNumber')"
      v-model="registrationNumber"
      :errors="errors"
    />
    <BoatFormIdentityFields
      v-model:category="category"
      v-model:manufacturer="manufacturer"
      v-model:model="model"
      :errors="errors"
      :brands="brands"
      :catalog-models="catalogModels"
      :catalog-brand-id="catalogBrandId"
    />
    <BaseSelect
      id="propulsionType"
      name="propulsionType"
      :label="t('boats.hullFields.propulsionType')"
      :placeholder="t('boats.hullFields.selectPlaceholder')"
      :allow-empty="true"
      :options="propulsionOptions"
      v-model="propulsionType"
      :errors="errors"
    />
    <BaseInput
      id="manufacturedAt"
      name="manufacturedAt"
      :label="t('boats.hullFields.manufacturedAt')"
      type="date"
      v-model="manufacturedAt"
      :errors="errors"
    />

    <BoatFormDimensionsFields
      v-model:length-m="lengthM"
      v-model:beam-m="beamM"
      v-model:draft-m="draftM"
      v-model:mast-height-m="mastHeightM"
      :show-mast-height="showMastHeight"
      :errors="errors"
    />

    <div class="grid grid-cols-2 gap-4">
      <BaseSelect
        id="hullMaterial"
        name="hullMaterial"
        :label="t('boats.hullFields.hullMaterial')"
        :placeholder="t('boats.hullFields.selectPlaceholder')"
        :allow-empty="true"
        :options="hullMaterialOptions"
        v-model="hullMaterial"
        :errors="errors"
      />
      <BaseInput
        id="yearBuilt"
        name="yearBuilt"
        :label="t('boats.hullFields.yearBuilt')"
        type="number"
        inputmode="numeric"
        v-model="yearBuilt"
        :errors="errors"
      />
    </div>

    <BaseCombobox
      id="homePort"
      name="homePort"
      :label="t('boats.hullFields.homePort')"
      :placeholder="t('boats.homePortSuggest.placeholder')"
      :hint="
        homePortOptions.length > 0
          ? t('boats.homePortSuggest.hint')
          : t('boats.homePortSuggest.freeTextHint')
      "
      :empty-label="t('boats.homePortSuggest.noMatch')"
      :options="homePortOptions"
      v-model="homePort"
      :errors="errors"
    />

    <BoatFormLegalFields
      v-model:navigation-category="navigationCategory"
      v-model:armament-zone="armamentZone"
      v-model:max-persons="maxPersons"
      v-model:hull-identification-number="hullIdentificationNumber"
      v-model:francisation-number="francisationNumber"
      v-model:flag-country="flagCountry"
      :errors="errors"
    />

    <BoatFormAisFields v-model:mmsi="mmsi" v-model:imo-number="imoNumber" :errors="errors" />

    <BoatFormPositionFields
      v-if="ports"
      :key="`pos-${boat?.id ?? 'new'}`"
      :ports="ports"
      :errors="errors"
      :initial-port-id="spotLocation.portId"
      :initial-pontoon-id="spotLocation.pontoonId"
      :initial-mouillage-id="spotLocation.mouillageId"
      v-model:spot-id="spotId"
    />
  </div>
</template>

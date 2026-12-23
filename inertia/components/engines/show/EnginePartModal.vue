<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import { computed, ref, watch } from 'vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseModal from '~/components/base/BaseModal.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import BaseTextarea from '~/components/base/BaseTextarea.vue'
import TagFormField from '~/components/tags/TagFormField.vue'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import type { BoatShowEnginePart } from '~/types/boat_show'
import type { InventoryItemOption } from '#shared/types/inventory'

const props = defineProps<{
  open: boolean
  boatId: number
  engineId: number
  editingPart: BoatShowEnginePart | null
  /** Articles du stock central (#892), `null` quand l'inventaire n'est pas ouvert. */
  inventoryOptions?: InventoryItemOption[] | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
}>()

const { t } = useT()
const { organizationCurrency } = useNumberFormat()

const designation = ref('')
const reference = ref('')
const stock = ref('')
const minStockAlert = ref('')
const supplier = ref('')
const notes = ref('')
const wearState = ref('')
const purchasePrice = ref('')
const purchasedAt = ref('')
const inventoryItemId = ref('')
const tags = ref<string[]>([])

const inventorySelectOptions = computed(() => [
  { value: '', label: t('boats.engineShow.parts.inventoryNone') },
  ...(props.inventoryOptions ?? []).map((item) => ({
    value: String(item.id),
    label: item.reference ? `${item.name} · ${item.reference}` : item.name,
  })),
])

const isEditing = computed(() => props.editingPart !== null)

const modalTitle = computed(() =>
  isEditing.value
    ? t('boats.engineShow.parts.editModalTitle')
    : t('boats.engineShow.parts.addModalTitle')
)

const formAction = computed(() => {
  const baseUrl = `/boats/${props.boatId}/engines/${props.engineId}/parts`
  if (isEditing.value && props.editingPart) {
    return { url: `${baseUrl}/${props.editingPart.id}`, method: 'put' as const }
  }
  return { url: baseUrl, method: 'post' as const }
})

const wearStateOptions = computed(() => [
  { value: '', label: `— ${t('equipment.wearState.label')} —` },
  { value: 'new', label: t('equipment.wearState.new') },
  { value: 'good', label: t('equipment.wearState.good') },
  { value: 'worn', label: t('equipment.wearState.worn') },
  { value: 'to_replace', label: t('equipment.wearState.to_replace') },
  { value: 'damaged', label: t('equipment.wearState.damaged') },
])

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) tags.value = (props.editingPart?.tags ?? []).map((tag) => tag.name)
    if (isOpen && props.editingPart) {
      designation.value = props.editingPart.designation
      reference.value = props.editingPart.reference ?? ''
      stock.value = props.editingPart.stock !== null ? String(props.editingPart.stock) : ''
      minStockAlert.value =
        props.editingPart.minStockAlert !== null && props.editingPart.minStockAlert !== undefined
          ? String(props.editingPart.minStockAlert)
          : ''
      supplier.value = props.editingPart.supplier ?? ''
      notes.value = props.editingPart.notes ?? ''
      wearState.value = props.editingPart.wearState ?? ''
      purchasePrice.value =
        props.editingPart.purchasePrice !== null && props.editingPart.purchasePrice !== undefined
          ? String(props.editingPart.purchasePrice)
          : ''
      purchasedAt.value = props.editingPart.purchasedAt
        ? props.editingPart.purchasedAt.slice(0, 10)
        : ''
      inventoryItemId.value = props.editingPart.inventoryItem
        ? String(props.editingPart.inventoryItem.id)
        : ''
    } else if (isOpen) {
      inventoryItemId.value = ''
      designation.value = ''
      reference.value = ''
      stock.value = ''
      minStockAlert.value = ''
      supplier.value = ''
      notes.value = ''
      wearState.value = ''
      purchasePrice.value = ''
      purchasedAt.value = ''
    }
  }
)

function close() {
  emit('update:open', false)
}
</script>

<template>
  <BaseModal :open="open" :title="modalTitle" size="lg" @update:open="close">
    <Form :action="formAction" class="space-y-4" @success="close" #default="{ processing, errors }">
      <BaseInput
        id="part-designation"
        name="designation"
        :label="t('boats.engineShow.parts.designation')"
        v-model="designation"
        :errors="errors"
        required
      />

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <BaseInput
          id="part-reference"
          name="reference"
          :label="t('boats.engineShow.parts.reference')"
          v-model="reference"
          :errors="errors"
        />

        <BaseInput
          id="part-stock"
          name="stock"
          :label="t('boats.engineShow.parts.stock')"
          type="number"
          inputmode="numeric"
          min="0"
          step="1"
          v-model="stock"
          :errors="errors"
        />
      </div>

      <BaseInput
        id="part-min-stock-alert"
        name="minStockAlert"
        :label="t('boats.engineShow.parts.minStockAlert')"
        :hint="t('boats.engineShow.parts.minStockAlertHint')"
        type="number"
        inputmode="numeric"
        min="0"
        step="1"
        v-model="minStockAlert"
        :errors="errors"
      />

      <div v-if="inventoryOptions" class="space-y-1">
        <BaseSelect
          id="part-inventory-item"
          name="inventoryItemId"
          :label="t('boats.engineShow.parts.inventoryItem')"
          :options="inventorySelectOptions"
          v-model="inventoryItemId"
          :errors="errors"
        />
        <p class="text-xs text-fg-subtle">{{ t('boats.engineShow.parts.inventoryHint') }}</p>
      </div>

      <BaseInput
        id="part-supplier"
        name="supplier"
        :label="t('boats.engineShow.parts.supplier')"
        v-model="supplier"
        :errors="errors"
      />

      <BaseSelect
        id="part-wear-state"
        name="wearState"
        :label="t('equipment.wearState.label')"
        :options="wearStateOptions"
        v-model="wearState"
        :errors="errors"
      />

      <TagFormField id="part-tags" v-model="tags" :errors="errors" />

      <BaseTextarea
        id="part-notes"
        name="notes"
        :label="t('boats.engineShow.parts.notes')"
        :rows="3"
        v-model="notes"
        :errors="errors"
      />

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <BaseInput
          id="part-purchase-price"
          name="purchasePrice"
          :label="t('equipment.purchasePrice.label', { currency: organizationCurrency })"
          type="number"
          step="0.01"
          min="0"
          v-model="purchasePrice"
          :errors="errors"
        />

        <BaseInput
          id="part-purchased-at"
          name="purchasedAt"
          :label="t('equipment.purchasedAt.label')"
          type="date"
          v-model="purchasedAt"
          :errors="errors"
        />
      </div>

      <div class="flex items-center justify-end gap-2 pt-2">
        <BaseButton variant="ghost" type="button" @click="close">
          {{ t('boats.engineShow.parts.cancel') }}
        </BaseButton>
        <BaseButton type="submit" :disabled="processing">
          {{ t('boats.engineShow.parts.save') }}
        </BaseButton>
      </div>
    </Form>
  </BaseModal>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { visitList } from '~/composables/use_list_filters'
import { useDateFormat } from '~/composables/use_date_format'
import { useT } from '~/composables/use_t'
import { ADMIN_AI_USAGE_PATH } from '#shared/constants/admin'

/** Sélecteur de mois de `/admin/ai-usage` (#1126) : revient à la page 1. */
const props = defineProps<{
  month: string
  /** `yyyy-MM`, du plus récent au plus ancien. */
  months: string[]
}>()

const { t } = useT()
const { formatMonthYear } = useDateFormat()

const options = computed(() =>
  props.months.map((month) => ({ label: formatMonthYear(`${month}-01`), value: month }))
)

function onChange(value: string | number) {
  visitList(ADMIN_AI_USAGE_PATH, { month: String(value), page: 1 })
}
</script>

<template>
  <div class="max-w-xs" data-testid="admin-ai-usage-month">
    <BaseSelect
      :label="t('admin.aiUsage.month')"
      :model-value="month"
      :options="options"
      @update:model-value="onChange"
    />
  </div>
</template>

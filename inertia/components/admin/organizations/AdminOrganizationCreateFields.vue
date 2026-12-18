<script setup lang="ts">
import { computed } from 'vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import { useT } from '~/composables/use_t'
import { FLEET_SIZES, ORGANIZATION_TYPES } from '#shared/types/organization'
import type { FleetSize } from '#shared/types/organization'
import type { FormErrors } from '~/utils/form_errors'

/**
 * Champs du formulaire de création d'organisation du back-office (#1152).
 * Mêmes valeurs que l'inscription : les enums partagés avec le validateur,
 * les libellés de `auth.signup`.
 */
defineProps<{ errors?: FormErrors }>()

const { t } = useT()

const FLEET_SIZE_LABEL_KEYS: Record<FleetSize, string> = {
  '1-4': 'auth.signup.fleetSizes.s1',
  '5-20': 'auth.signup.fleetSizes.s2',
  '21-50': 'auth.signup.fleetSizes.s3',
  '51+': 'auth.signup.fleetSizes.s4',
}

const organizationTypeOptions = computed(() =>
  ORGANIZATION_TYPES.map((value) => ({ value, label: t(`auth.signup.orgTypes.${value}`) }))
)
const fleetSizeOptions = computed(() =>
  FLEET_SIZES.map((value) => ({ value, label: t(FLEET_SIZE_LABEL_KEYS[value]) }))
)
</script>

<template>
  <BaseInput
    id="organizationName"
    name="organizationName"
    :label="t('admin.organizations.create.organizationName')"
    required
    :errors="errors"
    data-testid="admin-organization-create-name"
  />
  <div class="grid gap-3 sm:grid-cols-2">
    <BaseSelect
      id="organizationType"
      name="organizationType"
      :label="t('admin.organizations.create.organizationType')"
      :placeholder="t('common.selectPlaceholder')"
      :options="organizationTypeOptions"
      allow-empty
      :errors="errors"
    />
    <BaseSelect
      id="fleetSize"
      name="fleetSize"
      :label="t('admin.organizations.create.fleetSize')"
      :placeholder="t('common.selectPlaceholder')"
      :options="fleetSizeOptions"
      allow-empty
      :errors="errors"
    />
  </div>
  <BaseInput
    id="email"
    name="email"
    type="email"
    autocomplete="off"
    :label="t('admin.organizations.create.email')"
    :hint="t('admin.organizations.create.emailHint')"
    required
    :errors="errors"
    data-testid="admin-organization-create-email"
  />
</template>

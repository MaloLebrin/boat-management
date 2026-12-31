<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseConfirmModal from '~/components/base/BaseConfirmModal.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import { useT } from '~/composables/use_t'
import { ADMIN_ORGANIZATIONS_PATH } from '#shared/constants/admin'
import type { AdminOrganizationDetail, AdminOrganizationModule } from '#shared/types/admin'
import { isPlanModule, PLAN_ADDONS, PLAN_MODULES } from '#shared/types/plan'

/**
 * Modules et add-ons offerts d'une organisation Pro, sans passer par Stripe.
 * Hors Pro, on ne peut que retirer ce qui reste offert (Entreprise les inclut,
 * Starter n'y a pas droit). Un module souscrit est facturé : on n'y touche pas.
 */
const props = defineProps<{
  organization: AdminOrganizationDetail
}>()

const { t } = useT()

type ModuleKey = AdminOrganizationModule['module']

const locked = computed(() => props.organization.deletionRequestedAt !== null)
const isPro = computed(() => props.organization.plan === 'pro')

const rows = computed(() =>
  [...PLAN_MODULES, ...PLAN_ADDONS]
    .map((module) => {
      const active = props.organization.modules.find((row) => row.module === module)
      return { module, source: active?.source ?? null, quantity: active?.quantity ?? 0 }
    })
    .filter((row) => isPro.value || row.source === 'granted')
)

const quantities = ref<Record<string, string>>({})
const quantityOf = (module: ModuleKey) => Number(quantities.value[module] || 0)

const pending = ref<{ module: ModuleKey; quantity: number } | null>(null)
const confirmOpen = computed({
  get: () => pending.value !== null,
  set: (open: boolean) => {
    if (!open) pending.value = null
  },
})
const confirmKind = computed(() => (pending.value?.quantity === 0 ? 'remove' : 'grant'))
const confirmMessage = computed(() => {
  if (!pending.value) return ''
  return t(`admin.organizations.grantedModules.${confirmKind.value}Message`, {
    module: labelOf(pending.value.module, pending.value.quantity),
  })
})

function labelOf(module: ModuleKey, quantity: number): string {
  const name = t(`admin.organizations.modules.${module}`)
  return isPlanModule(module) || quantity === 0 ? name : `${name} × ${quantity}`
}

function ask(module: ModuleKey, quantity: number) {
  pending.value = { module, quantity }
}

function onConfirm() {
  if (!pending.value) return
  router.put(
    `${ADMIN_ORGANIZATIONS_PATH}/${props.organization.id}/granted-module`,
    { ...pending.value },
    {
      preserveScroll: true,
      onSuccess: () => {
        quantities.value = {}
      },
    }
  )
}
</script>

<template>
  <BaseCard data-testid="admin-organization-granted-modules">
    <template #header>
      <h2 class="font-semibold text-fg">{{ t('admin.organizations.grantedModules.title') }}</h2>
    </template>

    <p v-if="locked" class="text-sm text-fg-subtle">
      {{ t('admin.organizations.management.pendingDeletion') }}
    </p>
    <template v-else>
      <p class="text-sm text-fg-muted">
        {{ t(`admin.organizations.grantedModules.${isPro ? 'hint' : 'requiresPro'}`) }}
      </p>
      <ul v-if="rows.length > 0" class="mt-2 divide-y divide-border">
        <li
          v-for="row in rows"
          :key="row.module"
          class="flex flex-wrap items-center justify-between gap-3 py-3"
          :data-testid="`admin-granted-module-${row.module}`"
        >
          <span class="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
            {{ labelOf(row.module, row.quantity) }}
            <BaseBadge v-if="row.source" :variant="row.source === 'granted' ? 'info' : 'success'">
              {{ t(`admin.organizations.grantedModules.${row.source}`) }}
            </BaseBadge>
          </span>
          <span v-if="row.source !== 'subscription'" class="flex items-end gap-2">
            <form
              v-if="isPro && !isPlanModule(row.module)"
              class="flex items-end gap-2"
              @submit.prevent="ask(row.module, quantityOf(row.module))"
            >
              <BaseInput
                v-model="quantities[row.module]"
                :label="t('admin.organizations.grantedModules.quantity')"
                :name="`quantity-${row.module}`"
                type="number"
                min="1"
                max="100"
                step="1"
                required
                class="w-28"
                :data-testid="`admin-granted-quantity-${row.module}`"
              />
              <BaseButton
                type="submit"
                variant="secondary"
                size="sm"
                :disabled="quantityOf(row.module) < 1"
              >
                {{ t('admin.organizations.grantedModules.grant') }}
              </BaseButton>
            </form>
            <BaseButton
              v-else-if="isPro && row.source === null"
              type="button"
              variant="secondary"
              size="sm"
              :data-testid="`admin-grant-${row.module}`"
              @click="ask(row.module, 1)"
            >
              {{ t('admin.organizations.grantedModules.grant') }}
            </BaseButton>
            <BaseButton
              v-if="row.source === 'granted'"
              type="button"
              variant="secondary"
              size="sm"
              :data-testid="`admin-revoke-${row.module}`"
              @click="ask(row.module, 0)"
            >
              {{ t('admin.organizations.grantedModules.remove') }}
            </BaseButton>
          </span>
        </li>
      </ul>
    </template>

    <BaseConfirmModal
      v-model:open="confirmOpen"
      :title="pending ? t(`admin.organizations.grantedModules.${confirmKind}Title`) : ''"
      :message="confirmMessage"
      :confirm-label="pending ? t(`admin.organizations.grantedModules.${confirmKind}`) : ''"
      @confirm="onConfirm"
    />
  </BaseCard>
</template>

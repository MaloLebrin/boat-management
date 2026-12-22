<script setup lang="ts">
import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import BaseHeading from '~/components/base/BaseHeading.vue'
import { useT } from '~/composables/use_t'
import { usePermissions } from '~/composables/use_permissions'
import { useFeatureFlags } from '~/composables/use_feature_flags'
import { PLAN_LIMITS } from '../../../shared/types/plan'
import type { PlanTier } from '../../../shared/types/plan'
import { isStaffRole } from '../../../shared/types/permissions'
import type { InferRoutes, UserRegistry } from '@tuyau/core/types'

const { t } = useT()
const page = usePage()
const { can, role } = usePermissions()
const { isEnabled } = useFeatureFlags()

type SettingsSection =
  | 'me'
  | 'notifications'
  | 'org'
  | 'members'
  | 'billing'
  | 'ai'
  | 'audit-log'
  | 'branding'
  | 'import'
  | 'exports'
  | 'api'
  | 'tags'

/**
 * `route` porte un nom de route généré (`.adonisjs/server/routes.d.ts`) et non
 * une chaîne libre : `<Link :route>` refuse tout nom inconnu, une section
 * renommée côté serveur casse donc à la compilation et pas en navigation.
 */
interface SettingsLink {
  key: SettingsSection
  route: keyof InferRoutes<UserRegistry>
  label: () => string
}

// `org`/`members` partagent la même audience que la capability `members.view`
// (member + admin) — mechanic/boat_owner n'ont accès à aucune section
// administrative de l'organisation. Cf. #397.
const baseSections = computed(() => {
  const result: SettingsLink[] = [
    { key: 'me', route: 'settings.me', label: () => t('settings.sections.me') },
    // Notifications push (#498) — chaque utilisateur a ses propres appareils
    {
      key: 'notifications',
      route: 'settings.notifications',
      label: () => t('settings.sections.notifications'),
    },
  ]
  if (can('members.view')) {
    result.push({ key: 'org', route: 'settings.org', label: () => t('settings.sections.org') })
    result.push({
      key: 'members',
      route: 'settings.members',
      label: () => t('settings.sections.members'),
    })
  }
  // Catalogue de tags (#1157) : derrière le flag `tags`, ouvert à qui voit les tags.
  if (isEnabled('tags') && can('tags.view')) {
    result.push({ key: 'tags', route: 'settings.tags', label: () => t('settings.sections.tags') })
  }
  if (can('subscription.view')) {
    result.push({
      key: 'billing',
      route: 'settings.billing',
      label: () => t('settings.sections.billing'),
    })
  }
  return result
})

const PERSONAL_SECTIONS = new Set<SettingsSection>(['me', 'notifications'])

const VALID_PLANS = new Set<string>(['starter', 'pro', 'enterprise'])

const canExport = computed(() => {
  const plan = page.props.currentPlan
  if (typeof plan !== 'string' || !VALID_PLANS.has(plan)) return false
  return PLAN_LIMITS[plan as PlanTier].canExport
})

// La section IA s'ouvre dès qu'un plan a l'IA : la clé API BYOK y vit pour
// les plans pro, la personnalisation (prompt/modèle) reste enterprise et le
// backend garde ses propres guards.
const canUseAI = computed(() => {
  const plan = page.props.currentPlan
  if (typeof plan !== 'string' || !VALID_PLANS.has(plan)) return false
  return PLAN_LIMITS[plan as PlanTier].canUseAI
})

const canViewAuditLog = computed(() => {
  const plan = page.props.currentPlan
  if (typeof plan !== 'string' || !VALID_PLANS.has(plan)) return false
  return PLAN_LIMITS[plan as PlanTier].auditLogRetentionDays !== 0
})

const canWhiteLabel = computed(() => {
  const plan = page.props.currentPlan
  if (typeof plan !== 'string' || !VALID_PLANS.has(plan)) return false
  return PLAN_LIMITS[plan as PlanTier].canWhiteLabel
})

// API publique v1 (#873) : Entreprise seul, jetons gérés par l'admin.
const canUseApi = computed(() => {
  const plan = page.props.currentPlan
  if (typeof plan !== 'string' || !VALID_PLANS.has(plan)) return false
  return PLAN_LIMITS[plan as PlanTier].canUseApi
})

const sections = computed(() => {
  const result = [...baseSections.value]
  // Onglets organisation réservés aux rôles internes (#1188) : un `boat_owner`
  // n'a que ses réglages personnels — le backend le renvoie sur son portail.
  // Sans ce garde, le plan (`canExport`) lui affichait Import et Exports.
  if (!isStaffRole(role.value)) return result.filter((s) => PERSONAL_SECTIONS.has(s.key))
  // L'import de la flotte est ouvert dès Starter à l'admin (#872) : l'écran
  // d'import ne dépend plus des seuls exports.
  if (canExport.value || can('import.run')) {
    result.push({
      key: 'import' as SettingsSection,
      route: 'settings.import',
      label: () => t('settings.sections.import'),
    })
  }
  if (canExport.value) {
    result.push({
      key: 'exports' as SettingsSection,
      route: 'settings.exports',
      label: () => t('settings.sections.exports'),
    })
  }
  if (canUseAI.value && can('ai.configure')) {
    result.push({
      key: 'ai' as SettingsSection,
      route: 'settings.ai',
      label: () => t('settings.sections.ai'),
    })
  }
  if (canViewAuditLog.value && can('audit_log.view')) {
    result.push({
      key: 'audit-log' as SettingsSection,
      route: 'settings.auditLog',
      label: () => t('settings.sections.auditLog'),
    })
  }
  if (canWhiteLabel.value && can('branding.configure')) {
    result.push({
      key: 'branding' as SettingsSection,
      route: 'settings.branding',
      label: () => t('settings.sections.branding'),
    })
  }
  if (canUseApi.value && can('api.manage')) {
    result.push({
      key: 'api' as SettingsSection,
      route: 'settings.api',
      label: () => t('settings.sections.api'),
    })
  }
  return result
})

// Comparaison sur le segment de chemin complet : un `startsWith` brut faisait
// briller « me » sur /settings/members (préfixe commun). Cf. #471.
function isActive(key: SettingsSection) {
  const [path] = page.url.split(/[?#]/)
  const normalized = path.replace(/\/+$/, '')
  return normalized === `/settings/${key}` || normalized.startsWith(`/settings/${key}/`)
}
</script>

<template>
  <div class="flex w-full max-w-7xl px-4 py-6 sm:px-8 sm:py-10">
    <div class="flex w-full flex-col gap-6 sm:flex-row sm:gap-8">
      <nav class="w-full shrink-0 sm:w-56">
        <BaseHeading level="2" class="mb-4 hidden sm:mb-6 sm:block">{{
          t('settings.title')
        }}</BaseHeading>
        <ul class="flex gap-1 overflow-x-auto sm:block sm:space-y-1">
          <li v-for="section in sections" :key="section.key" class="shrink-0">
            <Link
              :route="section.route"
              :class="[
                'block rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors',
                isActive(section.key)
                  ? 'bg-brand/10 text-brand'
                  : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
              ]"
            >
              {{ section.label() }}
            </Link>
          </li>
        </ul>
      </nav>

      <div class="min-w-0 flex-1">
        <slot />
      </div>
    </div>
  </div>
</template>

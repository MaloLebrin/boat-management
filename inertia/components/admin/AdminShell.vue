<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import type { InferRoutes, UserRegistry } from '@tuyau/core/types'
import { computed } from 'vue'
import BaseBadge from '~/components/base/BaseBadge.vue'
import { useSharedProps } from '~/composables/use_shared_props'
import { useT } from '~/composables/use_t'
import { isNavPathActive } from '~/utils/nav_active'

/**
 * Coquille des écrans du back-office plateforme `/admin/*` (#1121) : bandeau
 * « Back-office plateforme » et navigation entre ses écrans. Chaque page garde
 * son propre titre `h1`.
 */
interface AdminLink {
  path: string
  route: keyof InferRoutes<UserRegistry>
  label: string
  /** `/admin` ne s'allume pas sur ses sous-écrans. */
  exact?: boolean
}

const { t } = useT()
const shared = useSharedProps()

const links = computed<AdminLink[]>(() => [
  { path: '/admin', route: 'admin.dashboard', label: t('admin.nav.dashboard'), exact: true },
  {
    path: '/admin/organizations',
    route: 'admin.organizations.index',
    label: t('admin.nav.organizations'),
  },
  { path: '/admin/users', route: 'admin.users.index', label: t('admin.nav.users') },
  {
    path: '/admin/contact-messages',
    route: 'admin.contactMessages.index',
    label: t('admin.nav.contactMessages'),
  },
  {
    path: '/admin/subscriptions',
    route: 'admin.subscriptions.index',
    label: t('admin.nav.subscriptions'),
  },
  { path: '/admin/ai-usage', route: 'admin.aiUsage.index', label: t('admin.nav.aiUsage') },
  { path: '/admin/jobs', route: 'admin.jobs.index', label: t('admin.nav.jobs') },
  {
    path: '/admin/feature-flags',
    route: 'admin.featureFlags.index',
    label: t('admin.nav.featureFlags'),
  },
  { path: '/admin/actions', route: 'admin.actions.index', label: t('admin.nav.actions') },
])

function isActive(link: AdminLink): boolean {
  const current = shared.value.path.replace(/(.)\/+$/, '$1')
  return link.exact ? current === link.path : isNavPathActive(current, link.path)
}
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
    <div
      class="flex flex-col gap-3 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <p class="flex items-center gap-2 text-sm font-semibold text-fg-muted">
        <BaseBadge variant="warning">{{ t('admin.shell.badge') }}</BaseBadge>
        {{ t('admin.shell.title') }}
      </p>
      <nav :aria-label="t('admin.shell.navLabel')">
        <ul class="flex gap-1 overflow-x-auto" data-testid="admin-nav">
          <li v-for="link in links" :key="link.path" class="shrink-0">
            <Link
              :route="link.route"
              :aria-current="isActive(link) ? 'page' : undefined"
              :class="[
                'block rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors',
                isActive(link)
                  ? 'bg-brand/10 text-brand'
                  : 'text-fg-muted hover:bg-surface-muted hover:text-fg',
              ]"
            >
              {{ link.label }}
            </Link>
          </li>
        </ul>
      </nav>
    </div>
    <slot />
  </div>
</template>

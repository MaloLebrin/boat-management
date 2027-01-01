import type { InferRoutes, UserRegistry } from '@tuyau/core/types'
import { computed } from 'vue'
import type { NavIconName } from '~/components/layout/nav_icon_paths'
import { useSharedProps } from '~/composables/use_shared_props'
import { useT } from '~/composables/use_t'
import { isNavPathActive } from '~/utils/nav_active'

/**
 * Rubriques du back-office plateforme `/admin/*` (#1121). Sur ces écrans, elles
 * remplacent la navigation métier de la sidebar et du tiroir mobile (#1170) :
 * un seul lien ramène à l'application.
 */
export interface AdminNavLink {
  path: string
  route: keyof InferRoutes<UserRegistry>
  label: string
  icon: NavIconName
  /** `/admin` ne s'allume pas sur ses sous-écrans. */
  exact?: boolean
}

export function useAdminNav() {
  const { t } = useT()
  const shared = useSharedProps()

  /** Chemin courant sans `/` final : `/admin/` doit allumer le tableau de bord. */
  const currentPath = computed(() => shared.value.path.replace(/(.)\/+$/, '$1'))

  // Le serveur répond 404 sur `/admin/*` à tout autre visiteur, avec un layout
  // sans sidebar ; la garde sur `isPlatformAdmin` évite quand même d'exposer
  // les rubriques si une page de ce préfixe passait un jour par le layout
  // par défaut.
  const isAdminArea = computed(
    () => shared.value.isPlatformAdmin === true && isNavPathActive(currentPath.value, '/admin')
  )

  const adminLinks = computed<AdminNavLink[]>(() => [
    {
      path: '/admin',
      route: 'admin.dashboard',
      label: t('admin.nav.dashboard'),
      icon: 'chart',
      exact: true,
    },
    {
      path: '/admin/organizations',
      route: 'admin.organizations.index',
      label: t('admin.nav.organizations'),
      icon: 'building',
    },
    {
      path: '/admin/users',
      route: 'admin.users.index',
      label: t('admin.nav.users'),
      icon: 'people',
    },
    {
      path: '/admin/contact-messages',
      route: 'admin.contactMessages.index',
      label: t('admin.nav.contactMessages'),
      icon: 'mail',
    },
    {
      path: '/admin/simulator-leads',
      route: 'admin.simulatorLeads.index',
      label: t('admin.nav.simulatorLeads'),
      icon: 'boat',
    },
    {
      path: '/admin/catalogs',
      route: 'admin.catalogs.index',
      label: t('admin.nav.catalogs'),
      icon: 'engine',
    },
    {
      path: '/admin/subscriptions',
      route: 'admin.subscriptions.index',
      label: t('admin.nav.subscriptions'),
      icon: 'credit-card',
    },
    {
      path: '/admin/announcements',
      route: 'admin.announcements.index',
      label: t('admin.nav.announcements'),
      icon: 'megaphone',
    },
    {
      path: '/admin/ai-usage',
      route: 'admin.aiUsage.index',
      label: t('admin.nav.aiUsage'),
      icon: 'sparkles',
    },
    { path: '/admin/jobs', route: 'admin.jobs.index', label: t('admin.nav.jobs'), icon: 'stack' },
    {
      path: '/admin/data-transfers',
      route: 'admin.dataTransfers.index',
      label: t('admin.nav.dataTransfers'),
      icon: 'box',
    },
    {
      path: '/admin/feature-flags',
      route: 'admin.featureFlags.index',
      label: t('admin.nav.featureFlags'),
      icon: 'sliders',
    },
    {
      path: '/admin/actions',
      route: 'admin.actions.index',
      label: t('admin.nav.actions'),
      icon: 'clipboard-list',
    },
  ])

  function isAdminLinkActive(link: AdminNavLink): boolean {
    return link.exact
      ? currentPath.value === link.path
      : isNavPathActive(currentPath.value, link.path)
  }

  return { isAdminArea, adminLinks, isAdminLinkActive }
}

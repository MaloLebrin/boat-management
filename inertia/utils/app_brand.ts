import type { SharedProps } from '~/composables/use_shared_props'
import { isNavPathActive } from '~/utils/nav_active'
import { APP_NAME } from '#shared/constants/brand'

/** Ce qu'il faut d'une page Inertia pour en déduire la marque affichée. */
export interface BrandedPage {
  component?: string
  props?: Partial<Pick<SharedProps, 'branding' | 'path'>>
}

export interface AppBrand {
  name: string
  logoUrl: string | null
  /** Un nom personnalisé remplace « FleetAi ». */
  hasCustomName: boolean
}

/**
 * Écrans hors de l'application connectée (#1285) : marketing et textes légaux,
 * connexion, réservation et paiement publics, liens reçus par e-mail. Un
 * utilisateur connecté peut les ouvrir, et ils peuvent concerner une **autre**
 * organisation que la sienne : ils gardent « FleetAi ».
 * `tests/inertia/app_brand.spec.ts` y impose toute page dont le
 * layout n'est pas celui de l'application.
 */
export const UNBRANDED_PAGES: readonly string[] = [
  'marketing/',
  'book/',
  'pay/',
  'auth/forgot_password',
  'auth/login',
  'auth/reset_password',
  'auth/signup',
  'auth/two_factor_challenge',
  'design_system',
  'errors/maintenance',
  'invitations/accept',
  'notifications/lifecycle_unsubscribe',
  'notifications/unsubscribe',
  'reports/digest_unsubscribe',
]

export function isUnbrandedPage(component: string): boolean {
  return UNBRANDED_PAGES.some((page) =>
    page.endsWith('/') ? component.startsWith(page) : component === page
  )
}

/**
 * Marque de la page. La règle de plan n'est pas rejouée ici : le serveur ne
 * partage `branding` que si le plan ouvre la marque blanche
 * (`resolveSharedBranding`). Le back-office plateforme reste celui de FleetAi.
 */
export function appBrandOf(page: BrandedPage): AppBrand {
  const branding = page.props?.branding
  const isPlatformPage =
    isUnbrandedPage(page.component ?? '') || isNavPathActive(page.props?.path ?? '', '/admin')
  if (!branding || isPlatformPage) return { name: APP_NAME, logoUrl: null, hasCustomName: false }

  return {
    name: branding.appName || APP_NAME,
    logoUrl: branding.logoUrl,
    hasCustomName: Boolean(branding.appName),
  }
}

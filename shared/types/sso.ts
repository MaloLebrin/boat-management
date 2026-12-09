/**
 * SSO OIDC « Se connecter avec Google / Microsoft » (#874, étape 1).
 *
 * Réservé au plan Entreprise (`PLAN_LIMITS.enterprise.canUseSso`). SAML 2.0 et
 * SCIM viendront dans des étapes ultérieures.
 */

export const SSO_PROVIDERS = ['google', 'microsoft'] as const

export type SsoProvider = (typeof SSO_PROVIDERS)[number]

export function isSsoProvider(value: unknown): value is SsoProvider {
  return typeof value === 'string' && (SSO_PROVIDERS as readonly string[]).includes(value)
}

/**
 * Profil rendu par le fournisseur d'identité, une fois le paramètre `state`
 * contrôlé et le code échangé. `emailVerified` n'est vrai que si l'IdP
 * **affirme** avoir vérifié l'adresse : c'est la seule condition qui autorise
 * à lier un compte existant par e-mail.
 */
export interface SsoProfile {
  provider: SsoProvider
  /** Identifiant stable chez l'IdP (`sub` Google, `tid:oid` Microsoft). */
  subject: string
  /** Adresse normalisée en minuscules, `null` si l'IdP n'en fournit pas. */
  email: string | null
  emailVerified: boolean
  name: string | null
}

/**
 * Sous-ensemble d'un driver Ally utilisé par le callback. Typé ici pour que le
 * service ne dépende pas du driver concret et qu'un test puisse le simuler.
 */
export interface SsoDriverUser {
  id: string
  name: string | null
  email: string | null
  emailVerificationState: 'verified' | 'unverified' | 'unsupported'
  /** Charge utile brute de l'IdP (Google : `hd`, domaine Workspace). */
  original?: unknown
}

/** Driver Ally vu par l'aller vers l'IdP (`SsoDriverResolver.redirect`). */
export interface SsoRedirectDriver {
  redirect(): Promise<void>
}

export interface SsoCallbackDriver {
  accessDenied(): boolean
  stateMisMatch(): boolean
  hasError(): boolean
  user(): Promise<SsoDriverUser>
}

/** Ce qu'a produit la résolution du compte au retour de l'IdP. */
export type SsoResolution = 'existing_identity' | 'linked_by_email' | 'created_by_domain'

/**
 * Connexion SSO à journaliser **une fois la session ouverte** — après le
 * second facteur FleetAi s'il est actif (`SsoService.recordLogin`).
 */
export interface SsoCompletedLogin {
  provider: SsoProvider
  subject: string
  resolution: SsoResolution
}

/** Résultat de `SsoService.resolveUser` : le compte et la façon dont il a été trouvé. */
export interface SsoUserResolution<TUser> {
  user: TUser
  resolution: SsoResolution
}

/** Props de la page `/login` (#874) : fournisseurs dont les clés sont posées. */
export interface LoginPageProps {
  ssoProviders: SsoProvider[]
}

/** Carte « Connexion SSO » de `/settings/org`. */
export interface OrganizationSsoSettings {
  /** Plan Entreprise : sinon la carte présente l'offre au lieu du formulaire. */
  available: boolean
  /** Domaine e-mail de l'organisation (`exemple.fr`), `null` si non déclaré. */
  domain: string | null
  /** Création de compte au premier login SSO d'une adresse de ce domaine. */
  autoSignup: boolean
  /** Fournisseurs configurés côté serveur. */
  providers: SsoProvider[]
}

export interface OrganizationSsoSettingsInput {
  domain: string | null
  autoSignup: boolean
}

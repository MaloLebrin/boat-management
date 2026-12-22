import type { CurrencyCode } from './currency.js'

export type OrgRole = 'admin' | 'member' | 'mechanic' | 'boat_owner'

const ORG_ROLES: ReadonlySet<string> = new Set<OrgRole>([
  'admin',
  'member',
  'mechanic',
  'boat_owner',
])

/** Garde de type : une valeur lue au journal des actions admin (#1140) est-elle un rôle ? */
export function isOrgRole(value: unknown): value is OrgRole {
  return typeof value === 'string' && ORG_ROLES.has(value)
}

export type InvitationStatus = 'pending' | 'accepted' | 'cancelled'

/**
 * Business profile collected at signup (`organizations.type`).
 * Single source for `signupValidator` and for the `<BaseSelect>` options of
 * `SignupOrganizationFields.vue`; labels live under `auth.signup.orgTypes.*`.
 */
export const ORGANIZATION_TYPES = ['rental', 'school', 'marina', 'private'] as const
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number]

/**
 * Declared fleet size bracket collected at signup (`organizations.fleet_size`).
 * Same contract as {@link ORGANIZATION_TYPES}; labels under
 * `auth.signup.fleetSizes.*`.
 */
export const FLEET_SIZES = ['1-4', '5-20', '21-50', '51+'] as const
export type FleetSize = (typeof FLEET_SIZES)[number]

/**
 * Payload accepted by `UserService.signupWithOrganization` — mirrors the fields
 * actually rendered by the signup form.
 */
export interface SignupInput {
  firstName: string
  lastName: string
  email: string
  password: string
  organizationName: string
  organizationType?: OrganizationType | null
  fleetSize?: FleetSize | null
}

/**
 * Payload accepted by `OrganizationService.createForSignup`.
 */
/** Props `organization` de `/settings/org` (renommage + devise de travail, #627). */
export interface OrganizationSettingsData {
  id: number
  name: string
  currency: CurrencyCode
}

/**
 * Renommage et devise de travail de l'organisation (`PUT /settings/org`,
 * `OrganizationService.updateDetails`). Sans `currency`, la devise ne bouge
 * pas : un ancien formulaire ne remet pas l'organisation en euros (#627).
 */
export interface UpdateOrganizationDetailsInput {
  name: string
  currency?: CurrencyCode
}

/**
 * Personnalisation du copilote (`PUT /settings/ai`,
 * `OrganizationService.updateAiSettings`). `null` rend la valeur par défaut.
 */
export interface UpdateOrganizationAiSettingsInput {
  aiSystemPrompt: string | null
  aiModelOverride: string | null
}

export interface CreateOrganizationForSignupInput {
  name: string
  type?: OrganizationType | null
  fleetSize?: FleetSize | null
}

export interface OrganizationMemberData {
  id: number
  userId: number
  fullName: string | null
  email: string
  role: OrgRole
  /** Double authentification active (#884). */
  twoFactorEnabled: boolean
}

/** Bateau proposé dans le sélecteur d'une invitation `boat_owner` (#1186). */
export interface InvitationBoatOption {
  id: number
  name: string
}

/** Props de `inertia/pages/organization/members.vue` (#1186). */
export interface OrganizationMembersPageProps {
  members: OrganizationMemberData[]
  canManageMembers: boolean
  boatOptions: InvitationBoatOption[]
}

export interface OrganizationInvitationData {
  id: number
  email: string
  role: OrgRole
  status: InvitationStatus
  invitedByName: string | null
  expiresAt: string
  createdAt: string
  boatIds: number[] | null
}

/** Champs du formulaire d'inscription depuis une invitation (#1112). */
export interface InvitationSignupInput {
  firstName: string
  lastName: string
  password: string
}

/** Invitation affichée par `/invitations/accept`. */
export interface InvitationAcceptDetails {
  email: string
  role: OrgRole
  orgName: string
  invitedByName: string | null
  expiresAt: string
}

export type InvitationAcceptError = 'not_found' | 'expired' | 'already_used'

/**
 * Props de `inertia/pages/invitations/accept.vue` (#1062). `accountExists`
 * choisit, pour un visiteur anonyme, entre le formulaire d'inscription et le
 * bouton de connexion (#1112).
 */
export interface InvitationAcceptPageProps {
  error: InvitationAcceptError | null
  invitation: InvitationAcceptDetails | null
  isAuthenticated: boolean
  accountExists: boolean
  token: string | null
}

import type { OrgRole } from '#shared/types/organization'

export type Capability =
  | 'members.view'
  | 'members.manage'
  | 'invitations.view'
  | 'invitations.manage'
  | 'ai.configure'
  | 'branding.configure'
  | 'organization.manage'
  | 'audit_log.view'
  | 'api.manage'
  | 'boats.view'
  | 'boats.create'
  | 'boats.edit'
  | 'boats.delete'
  | 'boats.manage'
  | 'boats.reservations.delete'
  | 'boats.reservations.force'
  | 'clients.create'
  | 'clients.update'
  | 'clients.delete'
  | 'clients.anonymize'
  | 'crew.create'
  | 'crew.update'
  | 'crew.delete'
  | 'fuel_logs.create'
  | 'fuel_logs.delete'
  | 'equipmentActions.view'
  | 'equipmentActions.create'
  | 'equipmentActions.edit'
  | 'equipmentActions.delete'
  | 'import.run'
  | 'instruments.manage'
  | 'incidents.view'
  | 'incidents.create'
  | 'incidents.edit'
  | 'incidents.delete'
  | 'inspections.view'
  | 'inspections.create'
  | 'inspections.edit'
  | 'inspections.delete'
  | 'inventory.view'
  | 'inventory.manage'
  | 'inventory.delete'
  | 'invoices.view'
  | 'invoices.create'
  | 'invoices.update'
  | 'invoices.delete'
  | 'maintenance.view'
  | 'maintenance.create'
  | 'maintenance.edit'
  | 'maintenance.delete'
  | 'mouillages.view'
  | 'mouillages.create'
  | 'mouillages.edit'
  | 'mouillages.delete'
  | 'navigation_logs.create'
  | 'navigation_logs.update'
  | 'navigation_logs.delete'
  | 'ports.view'
  | 'ports.create'
  | 'ports.edit'
  | 'ports.delete'
  | 'pricing_seasons.create'
  | 'pricing_seasons.update'
  | 'pricing_seasons.delete'
  | 'reports.view'
  | 'rentalContracts.view'
  | 'rentalContracts.create'
  | 'rentalContracts.edit'
  | 'rentalContracts.delete'
  | 'simulator.manage_leads'
  | 'spots.view'
  | 'spots.create'
  | 'spots.edit'
  | 'spots.delete'
  | 'subscription.view'
  | 'subscription.manage'
  | 'tags.view'
  | 'tags.manage'
  | 'tags.delete'

const ADMIN_ONLY_CAPABILITIES: Capability[] = [
  'members.manage',
  'invitations.manage',
  'ai.configure',
  'branding.configure',
  // Jetons de l'API publique (#873) : un jeton lit toute l'organisation —
  // clients, factures — au-delà de ce que voit un membre. Admin seul.
  'api.manage',
  // Renommer l'organisation (#761) : aligné sur `branding.configure`, pas sur
  // `members.view` qui ouvre l'écran. La raison sociale est reprise sur les
  // factures émises, les PDF (contrats, carnets d'entretien) et le branding —
  // c'est une identité contractuelle, pas une préférence d'affichage.
  'organization.manage',
  // Import CSV en masse (#715) : réservé à l'admin, comme `maintenance.delete`.
  // Écrire un historique d'entretien que seul un admin peut ensuite corriger
  // n'est pas du même ordre qu'une saisie unitaire.
  'import.run',
  'boats.delete',
  // Poser une réservation confirmée sur un bateau indisponible (#870), avec
  // un motif tracé : une décision d'exploitant, pas une saisie courante.
  'boats.reservations.force',
  'clients.delete',
  'clients.anonymize',
  'crew.delete',
  'fuel_logs.delete',
  'equipmentActions.delete',
  'incidents.delete',
  'inspections.delete',
  // Instruments de bord (#988) : enregistrer ou révoquer le serveur Signal K
  // d'un bateau et son jeton. Un member lit les jauges et pousse la
  // télémétrie (`boats.edit`) ; brancher une source reste à l'admin.
  'instruments.manage',
  // Inventaire (#892) : supprimer un article efface son journal de mouvements,
  // supprimer un fournisseur ou un bon de commande, la trace d'un achat.
  'inventory.delete',
  'invoices.delete',
  'maintenance.delete',
  'mouillages.create',
  'mouillages.edit',
  'mouillages.delete',
  'navigation_logs.delete',
  'ports.create',
  'ports.edit',
  'ports.delete',
  'pricing_seasons.delete',
  'rentalContracts.delete',
  // Reporting financier de flotte (#887) : marge, revenus et coûts de toute
  // la flotte — même périmètre que la carte « Dépenses » du tableau de bord,
  // réservée à l'admin (#832). Les membres gardent le budget par bateau.
  'reports.view',
  'simulator.manage_leads',
  'spots.delete',
  'subscription.manage',
  // Tags (#1157) : supprimer un tag le retire de tous les objets qui le portent.
  'tags.delete',
]

const MEMBER_CAPABILITIES: Capability[] = [
  'members.view',
  'invitations.view',
  'audit_log.view',
  'boats.view',
  'boats.create',
  'boats.edit',
  'boats.manage',
  'boats.reservations.delete',
  'clients.create',
  'clients.update',
  'crew.create',
  'crew.update',
  'fuel_logs.create',
  'equipmentActions.view',
  'equipmentActions.create',
  'equipmentActions.edit',
  'incidents.view',
  'incidents.create',
  'incidents.edit',
  'inspections.view',
  'inspections.create',
  'inspections.edit',
  'inventory.view',
  'inventory.manage',
  'invoices.view',
  'invoices.create',
  'invoices.update',
  'maintenance.view',
  'maintenance.create',
  'maintenance.edit',
  'mouillages.view',
  'navigation_logs.create',
  'navigation_logs.update',
  'ports.view',
  'pricing_seasons.create',
  'pricing_seasons.update',
  'rentalContracts.view',
  'rentalContracts.create',
  'rentalContracts.edit',
  'spots.view',
  'spots.create',
  'spots.edit',
  'subscription.view',
  'tags.view',
  'tags.manage',
]

// Staff restreint au module maintenance, organisation entière (pas d'assignation par tâche).
const MECHANIC_CAPABILITIES: Capability[] = [
  'maintenance.view',
  'maintenance.create',
  'maintenance.edit',
  // Facturation en lecture (#843, #1220) : le mechanic, rôle interne, ouvre
  // `/settings/billing` (`accessOrganizationSettings`) ; la capability aligne
  // l'onglet des réglages et l'outil `get_organization_status` du copilote sur
  // cette règle. Aucune écriture : `subscription.manage` reste à l'admin.
  'subscription.view',
]

// Accès self-service en lecture seule au portail dédié /owner/boats/:id, scopé par
// ownership au niveau requête (BoatOwnerService.getOwnedBoat), jamais par capability.
// Volontairement vide : aucune capability staff (boats.view, invoices.view...) ne doit
// être accordée ici, sous peine de donner accès aux pages staff complètes (/boats/:id,
// /invoices) qui exposent bien plus que le périmètre du portail.
const BOAT_OWNER_CAPABILITIES: Capability[] = []

export const ROLE_PERMISSIONS: Record<OrgRole, ReadonlySet<Capability>> = {
  admin: new Set([...MEMBER_CAPABILITIES, ...ADMIN_ONLY_CAPABILITIES]),
  member: new Set(MEMBER_CAPABILITIES),
  mechanic: new Set(MECHANIC_CAPABILITIES),
  boat_owner: new Set(BOAT_OWNER_CAPABILITIES),
}

/**
 * Rôles internes de l'organisation (#1188), par opposition au `boat_owner`,
 * client externe. Liste positive : un rôle ajouté plus tard reste hors des
 * écrans staff tant qu'on ne l'y range pas ici.
 */
export const STAFF_ROLES: readonly OrgRole[] = ['admin', 'member', 'mechanic']

export function isStaffRole(role: OrgRole | null | undefined): boolean {
  return role !== null && role !== undefined && STAFF_ROLES.includes(role)
}

export type PermissionsSharedProps = {
  role: OrgRole | null
  capabilities: Capability[]
}

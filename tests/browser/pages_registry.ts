/**
 * Toutes les pages Inertia, et comment un navigateur les atteint (#1268).
 *
 * `every_page.spec.ts` ouvre chaque entrée ; `tests/unit/hygiene/e2e_pages.spec.ts`
 * échoue en nommant la page de `inertia/pages/` qui n'y figure pas. Ce module ne
 * porte que des données : il reste importable par la suite `unit`, sans base.
 */

/** Qui ouvre la page. `guest` : aucun compte connecté. */
export type PageActor = 'guest' | 'admin' | 'mechanic' | 'boatOwner' | 'platformAdmin'

/** Identifiants et jetons des lignes créées par `every_page.spec.ts`. */
export interface PageDecor {
  boatId: number
  engineId: number
  partId: number
  sailId: number
  safetyId: number
  genericId: number
  incidentId: number
  logId: number
  reservationId: number
  portId: number
  clientId: number
  crewMemberId: number
  draftInvoiceId: number
  sentInvoiceId: number
  paymentToken: string
  inventoryItemId: number
  organizationId: number
  organizationSlug: string
  boatSlug: string
  userId: number
  contactMessageId: string
  shareToken: string
  unsubscribeToken: string
  digestToken: string
  lifecycleToken: string
  simulatorLeadToken: string
  simulatorSignupPath: string
  announcementId: number
}

export interface PageEntry {
  /** Nom du composant, soit le chemin sous `inertia/pages/` sans `.vue`. */
  page: string
  actor: PageActor
  path: (decor: PageDecor) => string
  /** Statut HTTP attendu, 200 par défaut. */
  status?: number
}

const as =
  (actor: PageActor) =>
  (page: string, path: string | ((decor: PageDecor) => string), status?: number): PageEntry => ({
    page,
    actor,
    path: typeof path === 'string' ? () => path : path,
    status,
  })

const guest = as('guest')
const admin = as('admin')
const platformAdmin = as('platformAdmin')

const boat = (d: PageDecor) => `/boats/${d.boatId}`
const engine = (d: PageDecor) => `${boat(d)}/engines/${d.engineId}`
const reservation = (d: PageDecor) => `${boat(d)}/reservations/${d.reservationId}`

export const PAGES: readonly PageEntry[] = [
  // Site public
  guest('marketing/home', '/en'),
  guest('marketing/home', '/fr'),
  guest('marketing/pricing', '/en/pricing'),
  guest('marketing/pricing', '/fr/tarifs'),
  guest('marketing/about', '/en/about'),
  guest('marketing/about', '/fr/a-propos'),
  guest('marketing/contact', '/en/contact'),
  guest('marketing/contact', '/fr/contact'),
  guest('marketing/contact', '/contact'),
  guest('marketing/feature', '/en/boat-maintenance-log'),
  guest('marketing/feature', '/fr/gestion-flotte-bateaux'),
  guest('marketing/feature', '/en/ai-boat-assistant'),
  guest('marketing/instruments', '/en/connected-boat-instruments'),
  guest('marketing/install_signalk', '/en/install-signal-k-on-board'),
  guest('marketing/guide', '/en/boat-maintenance-cost'),
  guest('marketing/help', '/en/help'),
  guest('marketing/simulator', '/en/maintenance-cost-simulator'),
  guest('marketing/simulator', '/fr/simulateur-cout-entretien'),
  guest('marketing/simulator_share', (d) => `/simulator/r/${d.shareToken}`),
  guest(
    'marketing/simulator_follow_up',
    (d) => `/en/simulator/unsubscribe/${d.simulatorLeadToken}`
  ),
  guest('marketing/diagnosis_ai', '/en/engine-diagnosis-ai'),
  guest('marketing/parts_ai', '/en/engine-part-finder-ai'),
  guest('marketing/privacy', '/en/privacy'),
  guest('marketing/privacy', '/fr/confidentialite'),
  guest('marketing/terms', '/en/terms'),
  guest('marketing/sales_terms', '/en/sales-terms'),
  guest('marketing/sales_terms', '/fr/cgv'),
  guest('marketing/legal_notice', '/en/legal-notice'),
  guest('marketing/legal_notice', '/fr/mentions-legales'),
  guest('design_system', '/design-system'),
  guest('auth/login', '/login'),
  guest('auth/signup', '/signup'),
  guest('auth/forgot_password', '/forgot-password'),
  guest('auth/reset_password', '/reset-password'),
  guest('invitations/accept', '/invitations/accept'),
  guest('book/fleet', (d) => `/book/${d.organizationSlug}`),
  guest('book/show', (d) => `/book/${d.organizationSlug}/${d.boatSlug}`),
  guest('pay/show', (d) => `/pay/${d.paymentToken}`),
  guest('notifications/unsubscribe', (d) => `/notifications/unsubscribe/${d.unsubscribeToken}`),
  guest(
    'notifications/lifecycle_unsubscribe',
    (d) => `/emails/lifecycle/unsubscribe/${d.lifecycleToken}`
  ),
  guest('reports/digest_unsubscribe', (d) => `/reports/digest/unsubscribe/${d.digestToken}`),
  // Hors production, une URL sans route rend la page de debug, pas `errors/not_found`.
  guest('errors/not_found', '/book/unknown-organization', 404),

  // Application, admin d'une organisation Entreprise
  admin('dashboard', '/dashboard'),
  admin('auth/verify_email', '/verify-email'),
  admin('boats/index', '/boats'),
  admin('boats/new', '/boats/new'),
  admin('boats/show', boat),
  admin('boats/edit', (d) => `${boat(d)}/edit`),
  admin('boats/budget', (d) => `${boat(d)}/budget`),
  // Le lien d'un e-mail pose le bateau en session, puis mène à la page.
  admin('marketing/simulator_add_boat', (d) => d.simulatorSignupPath),
  admin('boats/simulator', (d) => `${boat(d)}/simulator`),
  admin('boats/engine_show', engine),
  admin('boats/engine_edit', (d) => `${engine(d)}/edit`),
  admin('boats/engine_part_show', (d) => `${engine(d)}/parts/${d.partId}`),
  admin('boats/sail_show', (d) => `${boat(d)}/sails/${d.sailId}`),
  admin('boats/sail_edit', (d) => `${boat(d)}/sails/${d.sailId}/edit`),
  admin('boats/rig_show', (d) => `${boat(d)}/rig`),
  admin('boats/rig_edit', (d) => `${boat(d)}/rig/edit`),
  admin('boats/safety_equipment_show', (d) => `${boat(d)}/safety-equipment/${d.safetyId}`),
  admin('boats/generic_equipment_show', (d) => `${boat(d)}/generic-equipment/${d.genericId}`),
  admin('boats/incident_show', (d) => `${boat(d)}/incidents/${d.incidentId}`),
  admin('boats/navigation_log_show', (d) => `${boat(d)}/navigation-logs/${d.logId}`),
  admin('boats/reservations', (d) => `${boat(d)}/reservations`),
  admin('boats/reservation_contract', (d) => `${reservation(d)}/contract`),
  admin('boats/reservation_crew', (d) => `${reservation(d)}/crew`),
  admin('boats/reservation_inspection', (d) => `${reservation(d)}/inspection`),
  admin('engines/index', '/engines'),
  admin('diagnostic/index', '/diagnostic'),
  admin('diagnostic/first_contact', '/diagnostic/first-contact'),
  admin('diagnostic/checklist', (d) => `${engine(d)}/diagnostic`),
  admin('diagnostic/sheet', (d) => `${engine(d)}/diagnostic/sheets/fuel`),
  admin('spare_parts/index', '/spare-parts'),
  admin('spare_parts/identify', (d) => `${engine(d)}/spare-parts`),
  admin('spare_parts/assembly', (d) => `${engine(d)}/spare-parts/assemblies/lower-unit`),
  admin('spare_parts/chat', (d) => `${engine(d)}/spare-parts/chat`),
  admin('inventory/index', '/inventory'),
  admin('inventory/orders', '/inventory/orders'),
  admin('inventory/show', (d) => `/inventory/${d.inventoryItemId}`),
  admin('maintenance/history', '/maintenance/history'),
  admin('planning/index', '/planning'),
  admin('navigation/logbook', '/navigation/logbook'),
  admin('navigation/fuel', '/navigation/fuel'),
  admin('navigation/incidents', '/navigation/incidents'),
  admin('ports/index', '/ports'),
  admin('ports/new', '/ports/new'),
  admin('ports/show', (d) => `/ports/${d.portId}`),
  admin('ports/edit', (d) => `/ports/${d.portId}/edit`),
  admin('reservations/index', '/reservations'),
  admin('pricing/seasons/index', '/pricing/seasons'),
  admin('clients/index', '/clients'),
  admin('clients/show', (d) => `/clients/${d.clientId}`),
  admin('invoices/index', '/invoices'),
  admin('invoices/form', '/invoices/new'),
  admin('invoices/form', (d) => `/invoices/${d.draftInvoiceId}/edit`),
  admin('invoices/show', (d) => `/invoices/${d.sentInvoiceId}`),
  admin('invoices/credit_note', (d) => `/invoices/${d.sentInvoiceId}/credit-note`),
  admin('reports/index', '/reports'),
  admin('notifications/index', '/notifications'),
  admin('organization/members', '/organization/members'),
  admin('organization/crew', '/crew'),
  admin('organization/crew_member', (d) => `/crew/${d.crewMemberId}`),
  admin('organization/crew_planning', '/crew/planning'),
  admin('settings/me', '/settings/me'),
  admin('settings/notifications', '/settings/notifications'),
  admin('settings/org', '/settings/org'),
  admin('settings/members', '/settings/members'),
  admin('settings/billing', '/settings/billing'),
  admin('settings/ai', '/settings/ai'),
  admin('settings/api', '/settings/api'),
  admin('settings/audit_log', '/settings/audit-log'),
  admin('settings/branding', '/settings/branding'),
  admin('settings/exports', '/settings/exports'),
  admin('settings/import', '/settings/import'),
  admin('settings/import_guide', '/settings/import/guide'),
  admin('settings/tags', '/settings/tags'),

  // Rôles restreints
  as('mechanic')('dashboard/mechanic', '/dashboard'),
  as('mechanic')('errors/forbidden', '/boats', 403),
  as('boatOwner')('owner/boats/index', '/owner/boats'),
  as('boatOwner')('owner/boats/show', (d) => `/owner/boats/${d.boatId}`),

  // Back-office plateforme
  platformAdmin('admin/dashboard', '/admin'),
  platformAdmin('admin/organizations/index', '/admin/organizations'),
  platformAdmin('admin/organizations/create', '/admin/organizations/create'),
  platformAdmin('admin/organizations/show', (d) => `/admin/organizations/${d.organizationId}`),
  platformAdmin('admin/users/index', '/admin/users'),
  platformAdmin('admin/users/show', (d) => `/admin/users/${d.userId}`),
  platformAdmin('admin/contact_messages/index', '/admin/contact-messages'),
  platformAdmin(
    'admin/contact_messages/show',
    (d) => `/admin/contact-messages/${d.contactMessageId}`
  ),
  platformAdmin('admin/simulator_leads/index', '/admin/simulator-leads'),
  platformAdmin('admin/catalogs/index', '/admin/catalogs/engine-models'),
  platformAdmin('admin/catalogs/form', '/admin/catalogs/engine-brands/create'),
  platformAdmin('admin/announcements/index', '/admin/announcements'),
  platformAdmin('admin/announcements/create', '/admin/announcements/create'),
  platformAdmin('admin/announcements/edit', (d) => `/admin/announcements/${d.announcementId}/edit`),
  platformAdmin('admin/feature_flags/index', '/admin/feature-flags'),
  platformAdmin('admin/feature_flags/show', '/admin/feature-flags/tags'),
  platformAdmin('admin/subscriptions/index', '/admin/subscriptions'),
  platformAdmin('admin/ai_usage/index', '/admin/ai-usage'),
  platformAdmin('admin/jobs/index', '/admin/jobs'),
  platformAdmin('admin/data_transfers/index', '/admin/data-transfers'),
  platformAdmin('admin/actions/index', '/admin/actions'),
]

/** Pages qu'une simple visite n'atteint pas, avec la raison et ce qui les couvre. */
export const PAGES_WITHOUT_DIRECT_VISIT: Readonly<Record<string, string>> = {
  'auth/two_factor_challenge':
    'exige un mot de passe validé juste avant : parcours 2FA du lot #1271, tests/functional/auth/two_factor.spec.ts',
  'errors/maintenance':
    'jamais servie par Inertia, le mode maintenance répond en HTML statique : tests/functional/errors/http_status_pages.spec.ts',
  'errors/server_error':
    'exige une exception non gérée, et aucune route saine n’en lève : couverte par Vitest',
  'errors/session_expired':
    'réponse à un POST sans jeton CSRF, Shield étant retiré en test : tests/functional/errors/http_status_pages.spec.ts',
  'errors/too_many_requests':
    'réponse à un POST au-delà du plafond : tests/functional/errors/http_status_pages.spec.ts',
  'settings/index': 'gabarit vide : la route /settings redirige vers /settings/me',
}

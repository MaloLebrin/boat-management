import '@adonisjs/inertia/types'

import type { VNodeProps, AllowedComponentProps, ComponentInstance } from 'vue'

type ExtractProps<T> = Omit<
  ComponentInstance<T>['$props'],
  keyof VNodeProps | keyof AllowedComponentProps
>

declare module '@adonisjs/inertia/types' {
  export interface InertiaPages {
    'admin/actions/index': ExtractProps<(typeof import('../../inertia/pages/admin/actions/index.vue'))['default']>
    'admin/ai_usage/index': ExtractProps<(typeof import('../../inertia/pages/admin/ai_usage/index.vue'))['default']>
    'admin/contact_messages/index': ExtractProps<(typeof import('../../inertia/pages/admin/contact_messages/index.vue'))['default']>
    'admin/contact_messages/show': ExtractProps<(typeof import('../../inertia/pages/admin/contact_messages/show.vue'))['default']>
    'admin/dashboard': ExtractProps<(typeof import('../../inertia/pages/admin/dashboard.vue'))['default']>
    'admin/feature_flags/index': ExtractProps<(typeof import('../../inertia/pages/admin/feature_flags/index.vue'))['default']>
    'admin/feature_flags/show': ExtractProps<(typeof import('../../inertia/pages/admin/feature_flags/show.vue'))['default']>
    'admin/jobs/index': ExtractProps<(typeof import('../../inertia/pages/admin/jobs/index.vue'))['default']>
    'admin/organizations/create': ExtractProps<(typeof import('../../inertia/pages/admin/organizations/create.vue'))['default']>
    'admin/organizations/index': ExtractProps<(typeof import('../../inertia/pages/admin/organizations/index.vue'))['default']>
    'admin/organizations/show': ExtractProps<(typeof import('../../inertia/pages/admin/organizations/show.vue'))['default']>
    'admin/subscriptions/index': ExtractProps<(typeof import('../../inertia/pages/admin/subscriptions/index.vue'))['default']>
    'admin/users/index': ExtractProps<(typeof import('../../inertia/pages/admin/users/index.vue'))['default']>
    'admin/users/show': ExtractProps<(typeof import('../../inertia/pages/admin/users/show.vue'))['default']>
    'auth/forgot_password': ExtractProps<(typeof import('../../inertia/pages/auth/forgot_password.vue'))['default']>
    'auth/login': ExtractProps<(typeof import('../../inertia/pages/auth/login.vue'))['default']>
    'auth/reset_password': ExtractProps<(typeof import('../../inertia/pages/auth/reset_password.vue'))['default']>
    'auth/signup': ExtractProps<(typeof import('../../inertia/pages/auth/signup.vue'))['default']>
    'auth/two_factor_challenge': ExtractProps<(typeof import('../../inertia/pages/auth/two_factor_challenge.vue'))['default']>
    'auth/verify_email': ExtractProps<(typeof import('../../inertia/pages/auth/verify_email.vue'))['default']>
    'boats/budget': ExtractProps<(typeof import('../../inertia/pages/boats/budget.vue'))['default']>
    'boats/edit': ExtractProps<(typeof import('../../inertia/pages/boats/edit.vue'))['default']>
    'boats/engine_edit': ExtractProps<(typeof import('../../inertia/pages/boats/engine_edit.vue'))['default']>
    'boats/engine_part_show': ExtractProps<(typeof import('../../inertia/pages/boats/engine_part_show.vue'))['default']>
    'boats/engine_show': ExtractProps<(typeof import('../../inertia/pages/boats/engine_show.vue'))['default']>
    'boats/generic_equipment_show': ExtractProps<(typeof import('../../inertia/pages/boats/generic_equipment_show.vue'))['default']>
    'boats/incident_show': ExtractProps<(typeof import('../../inertia/pages/boats/incident_show.vue'))['default']>
    'boats/index': ExtractProps<(typeof import('../../inertia/pages/boats/index.vue'))['default']>
    'boats/navigation_log_show': ExtractProps<(typeof import('../../inertia/pages/boats/navigation_log_show.vue'))['default']>
    'boats/new': ExtractProps<(typeof import('../../inertia/pages/boats/new.vue'))['default']>
    'boats/reservation_contract': ExtractProps<(typeof import('../../inertia/pages/boats/reservation_contract.vue'))['default']>
    'boats/reservation_crew': ExtractProps<(typeof import('../../inertia/pages/boats/reservation_crew.vue'))['default']>
    'boats/reservation_inspection': ExtractProps<(typeof import('../../inertia/pages/boats/reservation_inspection.vue'))['default']>
    'boats/reservations': ExtractProps<(typeof import('../../inertia/pages/boats/reservations.vue'))['default']>
    'boats/rig_edit': ExtractProps<(typeof import('../../inertia/pages/boats/rig_edit.vue'))['default']>
    'boats/rig_show': ExtractProps<(typeof import('../../inertia/pages/boats/rig_show.vue'))['default']>
    'boats/safety_equipment_show': ExtractProps<(typeof import('../../inertia/pages/boats/safety_equipment_show.vue'))['default']>
    'boats/sail_edit': ExtractProps<(typeof import('../../inertia/pages/boats/sail_edit.vue'))['default']>
    'boats/sail_show': ExtractProps<(typeof import('../../inertia/pages/boats/sail_show.vue'))['default']>
    'boats/show': ExtractProps<(typeof import('../../inertia/pages/boats/show.vue'))['default']>
    'boats/simulator': ExtractProps<(typeof import('../../inertia/pages/boats/simulator.vue'))['default']>
    'book/fleet': ExtractProps<(typeof import('../../inertia/pages/book/fleet.vue'))['default']>
    'book/show': ExtractProps<(typeof import('../../inertia/pages/book/show.vue'))['default']>
    'clients/index': ExtractProps<(typeof import('../../inertia/pages/clients/index.vue'))['default']>
    'clients/show': ExtractProps<(typeof import('../../inertia/pages/clients/show.vue'))['default']>
    'dashboard': ExtractProps<(typeof import('../../inertia/pages/dashboard.vue'))['default']>
    'dashboard/mechanic': ExtractProps<(typeof import('../../inertia/pages/dashboard/mechanic.vue'))['default']>
    'design_system': ExtractProps<(typeof import('../../inertia/pages/design_system.vue'))['default']>
    'diagnostic/checklist': ExtractProps<(typeof import('../../inertia/pages/diagnostic/checklist.vue'))['default']>
    'diagnostic/first_contact': ExtractProps<(typeof import('../../inertia/pages/diagnostic/first_contact.vue'))['default']>
    'diagnostic/index': ExtractProps<(typeof import('../../inertia/pages/diagnostic/index.vue'))['default']>
    'diagnostic/sheet': ExtractProps<(typeof import('../../inertia/pages/diagnostic/sheet.vue'))['default']>
    'engines/index': ExtractProps<(typeof import('../../inertia/pages/engines/index.vue'))['default']>
    'errors/forbidden': ExtractProps<(typeof import('../../inertia/pages/errors/forbidden.vue'))['default']>
    'errors/maintenance': ExtractProps<(typeof import('../../inertia/pages/errors/maintenance.vue'))['default']>
    'errors/not_found': ExtractProps<(typeof import('../../inertia/pages/errors/not_found.vue'))['default']>
    'errors/server_error': ExtractProps<(typeof import('../../inertia/pages/errors/server_error.vue'))['default']>
    'errors/session_expired': ExtractProps<(typeof import('../../inertia/pages/errors/session_expired.vue'))['default']>
    'errors/too_many_requests': ExtractProps<(typeof import('../../inertia/pages/errors/too_many_requests.vue'))['default']>
    'inventory/index': ExtractProps<(typeof import('../../inertia/pages/inventory/index.vue'))['default']>
    'inventory/orders': ExtractProps<(typeof import('../../inertia/pages/inventory/orders.vue'))['default']>
    'inventory/show': ExtractProps<(typeof import('../../inertia/pages/inventory/show.vue'))['default']>
    'invitations/accept': ExtractProps<(typeof import('../../inertia/pages/invitations/accept.vue'))['default']>
    'invoices/credit_note': ExtractProps<(typeof import('../../inertia/pages/invoices/credit_note.vue'))['default']>
    'invoices/form': ExtractProps<(typeof import('../../inertia/pages/invoices/form.vue'))['default']>
    'invoices/index': ExtractProps<(typeof import('../../inertia/pages/invoices/index.vue'))['default']>
    'invoices/show': ExtractProps<(typeof import('../../inertia/pages/invoices/show.vue'))['default']>
    'maintenance/history': ExtractProps<(typeof import('../../inertia/pages/maintenance/history.vue'))['default']>
    'marketing/about': ExtractProps<(typeof import('../../inertia/pages/marketing/about.vue'))['default']>
    'marketing/contact': ExtractProps<(typeof import('../../inertia/pages/marketing/contact.vue'))['default']>
    'marketing/diagnosis_ai': ExtractProps<(typeof import('../../inertia/pages/marketing/diagnosis_ai.vue'))['default']>
    'marketing/feature': ExtractProps<(typeof import('../../inertia/pages/marketing/feature.vue'))['default']>
    'marketing/guide': ExtractProps<(typeof import('../../inertia/pages/marketing/guide.vue'))['default']>
    'marketing/help': ExtractProps<(typeof import('../../inertia/pages/marketing/help.vue'))['default']>
    'marketing/home': ExtractProps<(typeof import('../../inertia/pages/marketing/home.vue'))['default']>
    'marketing/install_signalk': ExtractProps<(typeof import('../../inertia/pages/marketing/install_signalk.vue'))['default']>
    'marketing/instruments': ExtractProps<(typeof import('../../inertia/pages/marketing/instruments.vue'))['default']>
    'marketing/legal_notice': ExtractProps<(typeof import('../../inertia/pages/marketing/legal_notice.vue'))['default']>
    'marketing/parts_ai': ExtractProps<(typeof import('../../inertia/pages/marketing/parts_ai.vue'))['default']>
    'marketing/pricing': ExtractProps<(typeof import('../../inertia/pages/marketing/pricing.vue'))['default']>
    'marketing/privacy': ExtractProps<(typeof import('../../inertia/pages/marketing/privacy.vue'))['default']>
    'marketing/sales_terms': ExtractProps<(typeof import('../../inertia/pages/marketing/sales_terms.vue'))['default']>
    'marketing/simulator_share': ExtractProps<(typeof import('../../inertia/pages/marketing/simulator_share.vue'))['default']>
    'marketing/simulator': ExtractProps<(typeof import('../../inertia/pages/marketing/simulator.vue'))['default']>
    'marketing/terms': ExtractProps<(typeof import('../../inertia/pages/marketing/terms.vue'))['default']>
    'navigation/fuel': ExtractProps<(typeof import('../../inertia/pages/navigation/fuel.vue'))['default']>
    'navigation/incidents': ExtractProps<(typeof import('../../inertia/pages/navigation/incidents.vue'))['default']>
    'navigation/logbook': ExtractProps<(typeof import('../../inertia/pages/navigation/logbook.vue'))['default']>
    'notifications/index': ExtractProps<(typeof import('../../inertia/pages/notifications/index.vue'))['default']>
    'notifications/lifecycle_unsubscribe': ExtractProps<(typeof import('../../inertia/pages/notifications/lifecycle_unsubscribe.vue'))['default']>
    'notifications/unsubscribe': ExtractProps<(typeof import('../../inertia/pages/notifications/unsubscribe.vue'))['default']>
    'organization/crew_member': ExtractProps<(typeof import('../../inertia/pages/organization/crew_member.vue'))['default']>
    'organization/crew_planning': ExtractProps<(typeof import('../../inertia/pages/organization/crew_planning.vue'))['default']>
    'organization/crew': ExtractProps<(typeof import('../../inertia/pages/organization/crew.vue'))['default']>
    'organization/members': ExtractProps<(typeof import('../../inertia/pages/organization/members.vue'))['default']>
    'owner/boats/index': ExtractProps<(typeof import('../../inertia/pages/owner/boats/index.vue'))['default']>
    'owner/boats/show': ExtractProps<(typeof import('../../inertia/pages/owner/boats/show.vue'))['default']>
    'pay/show': ExtractProps<(typeof import('../../inertia/pages/pay/show.vue'))['default']>
    'planning/index': ExtractProps<(typeof import('../../inertia/pages/planning/index.vue'))['default']>
    'ports/edit': ExtractProps<(typeof import('../../inertia/pages/ports/edit.vue'))['default']>
    'ports/index': ExtractProps<(typeof import('../../inertia/pages/ports/index.vue'))['default']>
    'ports/new': ExtractProps<(typeof import('../../inertia/pages/ports/new.vue'))['default']>
    'ports/show': ExtractProps<(typeof import('../../inertia/pages/ports/show.vue'))['default']>
    'pricing/seasons/index': ExtractProps<(typeof import('../../inertia/pages/pricing/seasons/index.vue'))['default']>
    'reports/digest_unsubscribe': ExtractProps<(typeof import('../../inertia/pages/reports/digest_unsubscribe.vue'))['default']>
    'reports/index': ExtractProps<(typeof import('../../inertia/pages/reports/index.vue'))['default']>
    'reservations/index': ExtractProps<(typeof import('../../inertia/pages/reservations/index.vue'))['default']>
    'settings/ai': ExtractProps<(typeof import('../../inertia/pages/settings/ai.vue'))['default']>
    'settings/api': ExtractProps<(typeof import('../../inertia/pages/settings/api.vue'))['default']>
    'settings/audit_log': ExtractProps<(typeof import('../../inertia/pages/settings/audit_log.vue'))['default']>
    'settings/billing': ExtractProps<(typeof import('../../inertia/pages/settings/billing.vue'))['default']>
    'settings/branding': ExtractProps<(typeof import('../../inertia/pages/settings/branding.vue'))['default']>
    'settings/exports': ExtractProps<(typeof import('../../inertia/pages/settings/exports.vue'))['default']>
    'settings/import_guide': ExtractProps<(typeof import('../../inertia/pages/settings/import_guide.vue'))['default']>
    'settings/import': ExtractProps<(typeof import('../../inertia/pages/settings/import.vue'))['default']>
    'settings/index': ExtractProps<(typeof import('../../inertia/pages/settings/index.vue'))['default']>
    'settings/me': ExtractProps<(typeof import('../../inertia/pages/settings/me.vue'))['default']>
    'settings/members': ExtractProps<(typeof import('../../inertia/pages/settings/members.vue'))['default']>
    'settings/notifications': ExtractProps<(typeof import('../../inertia/pages/settings/notifications.vue'))['default']>
    'settings/org': ExtractProps<(typeof import('../../inertia/pages/settings/org.vue'))['default']>
    'settings/tags': ExtractProps<(typeof import('../../inertia/pages/settings/tags.vue'))['default']>
    'spare_parts/assembly': ExtractProps<(typeof import('../../inertia/pages/spare_parts/assembly.vue'))['default']>
    'spare_parts/chat': ExtractProps<(typeof import('../../inertia/pages/spare_parts/chat.vue'))['default']>
    'spare_parts/identify': ExtractProps<(typeof import('../../inertia/pages/spare_parts/identify.vue'))['default']>
    'spare_parts/index': ExtractProps<(typeof import('../../inertia/pages/spare_parts/index.vue'))['default']>
  }
}

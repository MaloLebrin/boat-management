import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = new URL('../../../', import.meta.url).pathname
const EMAILS_DIR = join(ROOT, 'resources/views/emails')

/**
 * Marque de chaque gabarit d'e-mail (#1285). Un nouveau gabarit se range ici :
 *
 * - `ORGANIZATION` : envoyé au nom d'une organisation, il porte sa marque
 *   blanche et transmet donc `branding` à `emails/_layout` ;
 * - `PLATFORM` : envoyé par FleetAi en son nom (compte, sécurité, abonnement,
 *   back-office, contact, simulateur), il garde la marque FleetAi.
 */
const ORGANIZATION = [
  'inspection',
  'invitation',
  'invoice',
  'invoice_reminder',
  'monthly_report',
  'notification',
  'notification_digest',
  'public_booking',
  'reminder_boat_check_tasks',
  'reminder_crew_certification_expiry',
  'reminder_document_expiry',
  'reminder_engine_tasks',
  'reminder_inactive_account',
  'reminder_incomplete_boats',
  'reminder_incomplete_ports',
  'reminder_overdue_tasks',
  'rental_contract',
  'weekly_digest',
]

const PLATFORM = [
  'ai_token_quota_warning',
  'contact_message_ack',
  'contact_message_notification',
  'deletion_scheduled',
  'email_verification',
  'free_period_ending',
  'invitation_localized',
  'module_deactivated',
  'new_login',
  'nurturing_d3',
  'nurturing_d7',
  'password_reset',
  'plan_downgrade',
  'reminder_inactive_login',
  'simulator_report',
  'storage_quota_warning',
  'two_factor_changed',
  'welcome',
]

/** Gabarits rendus avec un modèle de vue nommé, dont `branding` est typé ailleurs. */
const VIEW_VARIABLE = /^emails\/(weekly_digest|monthly_report)$/

/** Les fragments (`_layout`, pieds de page) ne sont pas des e-mails. */
const templates = readdirSync(EMAILS_DIR)
  .filter((file) => file.endsWith('.edge') && !file.startsWith('_'))
  .map((file) => file.replace(/\.edge$/, ''))
  .sort()

function passesBranding(template: string): boolean {
  const source = readFileSync(join(EMAILS_DIR, `${template}.edge`), 'utf8')
  return /@component\('emails\/_layout',\s*\{[^}]*\bbranding\b[^}]*\}\)/.test(source)
}

test.group("Marque des gabarits d'e-mail (unit)", () => {
  test('every template declares whose brand it carries', ({ assert }) => {
    assert.deepEqual(
      templates,
      [...ORGANIZATION, ...PLATFORM].sort(),
      'Gabarit non classé : ajoutez-le à ORGANIZATION ou à PLATFORM'
    )
  })

  test('organization templates hand branding over to the layout', ({ assert }) => {
    assert.deepEqual(
      ORGANIZATION.filter((template) => !passesBranding(template)),
      [],
      "Gabarit d'organisation sans `branding` : @component('emails/_layout', { branding })"
    )
  })

  test('platform templates keep the FleetAi brand', ({ assert }) => {
    assert.deepEqual(PLATFORM.filter(passesBranding), [])
  })

  test('every rendering of an organization template provides branding', ({ assert }) => {
    const files = readdirSync(join(ROOT, 'app'), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
      .map((entry) => relative(ROOT, join(entry.parentPath, entry.name)))
      // Aperçus de développement : données factices, sans organisation.
      .filter((file) => !file.startsWith('app/controllers/dev/'))

    const rendered = new Set<string>()
    const offenders: string[] = []
    for (const file of files) {
      const source = readFileSync(join(ROOT, file), 'utf8')
      for (const [, view, args] of source.matchAll(
        /edge\.render\(\s*'(emails\/\w+)',\s*([\s\S]*?)\)\n/g
      )) {
        const template = view.replace('emails/', '')
        rendered.add(template)
        if (!ORGANIZATION.includes(template) || VIEW_VARIABLE.test(view)) continue
        if (!/\bbranding\b/.test(args)) offenders.push(`${file} → ${view}`)
      }
    }

    assert.deepEqual(offenders, [])
    // Le motif a bien trouvé les envois : sinon, ce test passerait à vide.
    assert.includeMembers([...rendered], ['invitation', 'invoice', 'rental_contract', 'inspection'])
  })
})

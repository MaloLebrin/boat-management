import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const EMAILS_DIR = new URL('../../../resources/views/emails', import.meta.url).pathname

/**
 * Tout e-mail récurrent porte un pied de désinscription (#1317), relances du simulateur comprises (#1314). Un nouveau
 * rappel (`reminder_*.edge`) est pris en compte sans toucher à ce fichier.
 */
const RECURRING =
  /^(reminder_\w+|notification|notification_digest|lifecycle|weekly_digest|monthly_report|nurturing_\w+|simulator_report)\.edge$/

test('every recurring e-mail includes an unsubscribe footer', ({ assert }) => {
  const recurring = readdirSync(EMAILS_DIR).filter((file) => RECURRING.test(file))
  assert.isAtLeast(recurring.length, 10)
  assert.deepEqual(
    recurring.filter(
      (file) =>
        !/@include\('emails\/_(notification|fleet_digest|simulator)_footer'\)/.test(
          readFileSync(join(EMAILS_DIR, file), 'utf8')
        )
    ),
    []
  )
})

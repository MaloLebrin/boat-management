import { test } from '@japa/runner'
import {
  daysUntil,
  describeDueDate,
  describeDueHours,
  describePastDate,
  hasCrossedDeadline,
  parenthesized,
  selectTasksForPrompt,
} from '#ai/prompts/deadlines'

test.group('deadlines — échéances pré-calculées des prompts (#1345)', () => {
  test('daysUntil compte en jours calendaires, changement de mois et d’année compris', ({
    assert,
  }) => {
    assert.equal(daysUntil('2026-06-15', '2026-06-15'), 0)
    assert.equal(daysUntil('2026-07-01', '2026-06-15'), 16)
    assert.equal(daysUntil('2026-06-03', '2026-06-15'), -12)
    assert.equal(daysUntil('2027-01-01', '2026-12-31'), 1)
    // Année bissextile : 2028-02-29 existe.
    assert.equal(daysUntil('2028-03-01', '2028-02-28'), 2)
    // Une date-heure ISO est lue sur son jour.
    assert.equal(daysUntil('2026-06-16T08:00:00.000Z', '2026-06-15'), 1)
  })

  test('une date illisible ne produit aucun calcul', ({ assert }) => {
    assert.isNull(daysUntil('bientôt', '2026-06-15'))
    assert.isNull(daysUntil('2026-06-15', ''))
    assert.isNull(describeDueDate('bientôt', '2026-06-15', 'fr'))
    assert.isNull(describePastDate('bientôt', '2026-06-15', 'fr'))
  })

  test('describeDueDate distingue retard, jour même et marge', ({ assert }) => {
    assert.equal(describeDueDate('2026-06-03', '2026-06-15', 'fr'), 'en retard de 12 j')
    assert.equal(describeDueDate('2026-06-15', '2026-06-15', 'fr'), "aujourd'hui")
    assert.equal(describeDueDate('2026-07-15', '2026-06-15', 'fr'), 'dans 30 j')
    assert.equal(describeDueDate('2026-06-03', '2026-06-15', 'en'), '12 d overdue')
    assert.equal(describeDueDate('2026-06-15', '2026-06-15', 'en'), 'today')
    assert.equal(describeDueDate('2026-07-15', '2026-06-15', 'en'), 'in 30 d')
  })

  test('describePastDate ne commente pas une date future', ({ assert }) => {
    assert.equal(describePastDate('2026-06-05', '2026-06-15', 'fr'), 'il y a 10 j')
    assert.equal(describePastDate('2026-06-05', '2026-06-15', 'en'), '10 d ago')
    assert.equal(describePastDate('2026-06-15', '2026-06-15', 'fr'), "aujourd'hui")
    assert.isNull(describePastDate('2026-06-20', '2026-06-15', 'fr'))
  })

  test('describeDueHours distingue dépassement, seuil atteint et marge', ({ assert }) => {
    assert.equal(describeDueHours(500, 480, 'fr'), 'reste 20h')
    assert.equal(describeDueHours(500, 500, 'fr'), 'seuil atteint')
    assert.equal(describeDueHours(500, 512.5, 'fr'), 'dépassé de 12.5h')
    assert.equal(describeDueHours(500, 480, 'en'), '20h left')
    assert.equal(describeDueHours(500, 500, 'en'), 'threshold reached')
    assert.equal(describeDueHours(500, 512.5, 'en'), '12.5h overdue')
    // Compteurs décimaux : pas de 19.999999999999996.
    assert.equal(describeDueHours(500.1, 480.2, 'fr'), 'reste 19.9h')
    assert.isNull(describeDueHours(500, null, 'fr'))
  })

  test('parenthesized ne laisse aucune parenthèse vide', ({ assert }) => {
    assert.equal(parenthesized('dans 3 j'), ' (dans 3 j)')
    assert.equal(parenthesized(null), '')
  })
})

test.group('deadlines — ordre des tâches et seuils franchis (#1345)', () => {
  test('retards, puis imminentes, puis lointaines, puis sans échéance', ({ assert }) => {
    const task = (
      title: string,
      dueAt: string | null,
      dueEngineHours: number | null = null,
      engineHours: number | null = 100
    ) => ({ title, dueAt, dueEngineHours, engineHours })
    const { listed, omitted } = selectTasksForPrompt(
      [
        task('libre', null),
        task('lointaine', '2026-12-01'),
        task('sans compteur', null, 50, null),
        task('imminente en heures', null, 105),
        task('imminente en jours', '2026-06-20'),
        task('seuil atteint', null, 100),
        task('en retard', '2026-06-01'),
        task('date lointaine, heures dépassées', '2026-12-31', 90),
      ],
      '2026-06-15',
      (item) => item.engineHours
    )

    assert.deepEqual(
      listed.map((item) => item.title),
      [
        'en retard',
        'date lointaine, heures dépassées',
        'seuil atteint',
        'imminente en jours',
        'imminente en heures',
        'lointaine',
        'sans compteur',
        'libre',
      ]
    )
    assert.equal(omitted, 0)
  })

  test('une échéance ne franchit que deux seuils : approche et retard', ({ assert }) => {
    const due = ['2026-06-30']
    assert.isFalse(hasCrossedDeadline(due, '2026-05-01', '2026-05-30'))
    assert.isTrue(hasCrossedDeadline(due, '2026-05-01', '2026-05-31'))
    assert.isFalse(hasCrossedDeadline(due, '2026-05-31', '2026-06-30'))
    assert.isTrue(hasCrossedDeadline(due, '2026-06-30', '2026-07-01'))
    assert.isFalse(hasCrossedDeadline(due, '2026-07-01', '2026-08-01'))
    assert.isFalse(hasCrossedDeadline([null, 'illisible'], '2026-05-01', '2026-07-01'))
  })
})

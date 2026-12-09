import { test } from '@japa/runner'
import { parseBoatTable, validateBoatRow, boatDuplicateKeys } from '#services/boat_import_service'
import {
  clientDuplicateKeys,
  normalizePhone,
  parseConsent,
  validateClientRow,
} from '#services/client_import_service'
import { resolveAliasedHeaders } from '#services/aliased_table_service'
import { BOAT_HEADER_ALIASES } from '#shared/constants/csv_import'
import { BOAT_CSV_HEADERS, BOAT_CSV_REQUIRED_HEADERS } from '#shared/types/csv'

/**
 * Validation ligne à ligne de l'import de flotte (#872) : pure, sans base.
 * Le rapprochement du catalogue et les doublons, qui lisent la base, sont
 * couverts par `tests/functional/settings/csv_import_fleet.spec.ts`.
 */

test.group('Import de flotte — en-têtes', () => {
  test('les en-têtes FR accentuées sont ramenées aux clés canoniques', ({ assert }) => {
    const { canonical, missingHeaders } = resolveAliasedHeaders(
      ['Nom', 'Année', "Port d'attache", 'Colonne inconnue', 'Immatriculation'],
      BOAT_CSV_HEADERS,
      BOAT_HEADER_ALIASES,
      BOAT_CSV_REQUIRED_HEADERS
    )
    assert.deepEqual(canonical, ['name', 'year_built', 'home_port', null, 'registration_number'])
    assert.deepEqual(missingHeaders, [])
  })

  test('sans colonne nom, l’en-tête manquant est signalé', ({ assert }) => {
    const result = parseBoatTable({ headers: ['marque'], rows: [['Bénéteau']] })
    assert.deepEqual(result.missingHeaders, ['name'])
    assert.lengthOf(result.validRows, 0)
  })
})

test.group('Import de flotte — ligne bateau', () => {
  test('une longueur en pieds ou en pouces est refusée, pas lue en mètres', ({ assert }) => {
    for (const length of ["40'", '40′', '40 ft', '40 pieds', '40 pi', '480"', "12'6"]) {
      const { errors, row } = validateBoatRow({ name: 'Albatros', length_m: length })
      assert.isNull(row, length)
      assert.deepEqual(
        errors.map((error) => error.column),
        ['length_m'],
        length
      )
    }
    assert.equal(validateBoatRow({ name: 'Albatros', length_m: '12,1 m' }).row?.lengthM, 12.1)
  })

  test('le numéro de ligne de l’aperçu suit le fichier, lignes vides comprises', ({ assert }) => {
    const result = parseBoatTable({
      headers: ['nom', 'année'],
      rows: [
        ['Albatros', '2019'],
        ['Zodiac', '19'],
      ],
      lines: [2, 6],
    })
    assert.deepEqual(
      result.previewRows.map((row) => row.line),
      [2, 6]
    )
  })

  test('une ligne complète est normalisée', ({ assert }) => {
    const { errors, row } = validateBoatRow({
      name: ' Albatros ',
      year_built: '2019.0',
      length_m: '12,10 m',
      registration_number: 'SM 1',
      manufacturer: '',
    })
    assert.deepEqual(errors, [])
    assert.deepEqual(row, {
      name: 'Albatros',
      manufacturer: null,
      model: null,
      yearBuilt: 2019,
      lengthM: 12.1,
      registrationNumber: 'SM 1',
      hullIdentificationNumber: null,
      homePort: null,
    })
  })

  test('nom manquant, année et longueur invalides sont autant d’erreurs', ({ assert }) => {
    const { errors, row } = validateBoatRow({ name: '', year_built: '1700', length_m: '-3' })
    assert.isNull(row)
    assert.deepEqual(
      errors.map((e) => [e.column, e.key]),
      [
        ['name', 'flash.csv.rowErrors.required'],
        ['year_built', 'flash.csv.rowErrors.yearInvalid'],
        ['length_m', 'flash.csv.rowErrors.lengthInvalid'],
      ]
    )
  })

  test('un nom trop court ou une immatriculation trop longue sont refusés', ({ assert }) => {
    const { errors } = validateBoatRow({ name: 'X', registration_number: 'A'.repeat(65) })
    assert.deepEqual(
      errors.map((e) => e.key),
      ['flash.csv.rowErrors.tooShort', 'flash.csv.rowErrors.tooLong']
    )
  })

  test('clés de doublon : nom sans casse, immatriculation si présente', ({ assert }) => {
    assert.deepEqual(boatDuplicateKeys({ name: 'Albatros', registrationNumber: 'SM 1' }), [
      'name:albatros',
      'reg:sm 1',
    ])
    assert.deepEqual(boatDuplicateKeys({ name: 'Albatros', registrationNumber: null }), [
      'name:albatros',
    ])
  })
})

test.group('Import de flotte — ligne client', () => {
  test('consentement explicite : oui/yes/1 vrai, vide/non faux, autre chose invalide', ({
    assert,
  }) => {
    for (const value of ['oui', 'YES', '1', 'x', 'Vrai']) assert.isTrue(parseConsent(value))
    for (const value of ['', 'non', 'No', '0']) assert.isFalse(parseConsent(value))
    assert.isNull(parseConsent('peut-être'))
  })

  test('téléphones français équivalents se normalisent pareil', ({ assert }) => {
    assert.equal(normalizePhone('+33 6 12 34 56 78'), '0612345678')
    assert.equal(normalizePhone('0033612345678'), '0612345678')
    assert.equal(normalizePhone('06.12.34.56.78'), '0612345678')
  })

  test('clés de doublon : e-mail sans casse et téléphone normalisé', ({ assert }) => {
    assert.deepEqual(clientDuplicateKeys({ email: 'A@B.fr', phone: '+33 6 12 34 56 78' }), [
      'email:a@b.fr',
      'phone:0612345678',
    ])
    assert.deepEqual(clientDuplicateKeys({ email: null, phone: null }), [])
  })

  test('une ligne valide garde le consentement, un e-mail invalide est refusé', ({ assert }) => {
    const ok = validateClientRow({
      first_name: 'Camille',
      last_name: 'Martin',
      gdpr_consent: 'oui',
    })
    assert.deepEqual(ok.row, {
      firstName: 'Camille',
      lastName: 'Martin',
      email: null,
      phone: null,
      address: null,
      notes: null,
      gdprConsent: true,
    })

    const ko = validateClientRow({ first_name: 'Camille', last_name: '', email: 'nope' })
    assert.isNull(ko.row)
    assert.deepEqual(
      ko.errors.map((e) => e.column),
      ['last_name', 'email']
    )
  })
})

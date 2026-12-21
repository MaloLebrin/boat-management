import { BaseSchema } from '@adonisjs/lucid/schema'

const CONSTRAINT = 'boat_reservations_no_confirmed_overlap'

/**
 * Filet en base contre deux réservations `confirmed` qui se chevauchent sur un
 * même bateau (#1180).
 *
 * Le service sérialise déjà les écritures d'un bateau (`SELECT … FOR UPDATE`
 * sur `boats`) ; la contrainte garantit l'invariant même si un chemin oublie le
 * verrou. Elle ne couvre que la paire `confirmed`/`confirmed` : la règle
 * « une `option` est bloquée par toute réservation non annulée » dépend du
 * statut entrant et de l'annulation des options chevauchées par une
 * confirmation, ce qu'une contrainte d'exclusion ne sait pas exprimer sans
 * durcir la règle. Les bornes `[)` suivent `checkConflict` : une arrivée le
 * jour d'un départ ne chevauche pas.
 *
 * **Données existantes** — si des confirmations se chevauchent déjà (créées
 * par la course que corrige l'issue), la migration échoue en listant les
 * paires plutôt que d'annuler une réservation à la place du loueur : elles se
 * tranchent à la main, puis la migration se rejoue. Même chose pour une
 * confirmation aux dates inversées (`starts_at > ends_at`) : `tstzrange` la
 * refuserait avec un message qui ne dit pas quelle ligne corriger.
 *
 * Le nom de la contrainte est repris par `BoatReservationService`
 * (`CONFIRMED_OVERLAP_CONSTRAINT`) pour traduire sa violation en conflit.
 *
 * `down()` retire la contrainte mais laisse l'extension `btree_gist`, qui peut
 * avoir été installée avant ou servir ailleurs.
 */
export default class extends BaseSchema {
  protected tableName = 'boat_reservations'

  async up() {
    this.defer(async (db) => {
      await db.rawQuery('CREATE EXTENSION IF NOT EXISTS btree_gist')

      const inverted = await db.rawQuery<{ rows: { id: number }[] }>(
        `SELECT id FROM boat_reservations
          WHERE status = 'confirmed' AND starts_at > ends_at
          ORDER BY id
          LIMIT 50`
      )
      if (inverted.rows.length > 0) {
        const ids = inverted.rows.map((r) => r.id).join(', ')
        throw new Error(
          `boat_reservations: confirmed reservations ending before they start must be fixed before adding ${CONSTRAINT} (ids: ${ids})`
        )
      }

      const { rows } = await db.rawQuery<{ rows: { a: number; b: number }[] }>(
        `SELECT r1.id AS a, r2.id AS b
           FROM boat_reservations r1
           JOIN boat_reservations r2
             ON r2.boat_id = r1.boat_id
            AND r2.id > r1.id
            AND r2.status = 'confirmed'
            AND r2.starts_at < r1.ends_at
            AND r2.ends_at > r1.starts_at
          WHERE r1.status = 'confirmed'
          ORDER BY r1.id, r2.id
          LIMIT 50`
      )
      if (rows.length > 0) {
        const pairs = rows.map((r) => `${r.a}/${r.b}`).join(', ')
        throw new Error(
          `boat_reservations: overlapping confirmed reservations must be resolved before adding ${CONSTRAINT} (ids: ${pairs})`
        )
      }

      await db.rawQuery(
        `ALTER TABLE boat_reservations
           ADD CONSTRAINT ${CONSTRAINT}
           EXCLUDE USING gist (
             boat_id WITH =,
             tstzrange(starts_at, ends_at, '[)') WITH &&
           )
           WHERE (status = 'confirmed')`
      )
    })
  }

  async down() {
    this.schema.raw(`ALTER TABLE boat_reservations DROP CONSTRAINT IF EXISTS ${CONSTRAINT}`)
  }
}

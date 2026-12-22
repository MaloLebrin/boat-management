import BoatReservation from '#models/boat_reservation'
import Factory from '@adonisjs/lucid/factories'
import type { FactoryContextContract } from '@adonisjs/lucid/types/factory'
import { DateTime } from 'luxon'

/**
 * Statut par défaut `option`, jamais tiré au hasard (#1214) : la base refuse
 * deux réservations `confirmed` qui se chevauchent sur un même bateau (#1180),
 * et les dates par défaut sont aléatoires. Un test qui a besoin d'une
 * réservation confirmée le demande, avec ses dates.
 */
export const BoatReservationFactory = Factory.define(
  BoatReservation,
  ({ faker }: FactoryContextContract) => {
    const startsAt = DateTime.now().plus({ days: faker.number.int({ min: 1, max: 60 }) })
    const endsAt = startsAt.plus({ days: faker.number.int({ min: 1, max: 14 }) })
    return {
      status: 'option' as const,
      startsAt,
      endsAt,
      clientName: faker.person.fullName(),
      clientEmail: faker.internet.email(),
      clientPhone: null,
      notes: null,
      totalPrice: null,
    }
  }
).build()

import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import AuditLog from '#models/audit_log'
import type BoatReservation from '#models/boat_reservation'
import type User from '#models/user'
import ReservationPaymentService from '#services/reservation_payment_service'
import { ReservationNotFoundError, ReservationPaymentError } from '#exceptions/reservation_errors'
import { BoatFactory } from '#database/factories/boat_factory'
import { BoatReservationFactory } from '#database/factories/boat_reservation_factory'
import { UserFactory } from '#database/factories/user_factory'

/**
 * `ReservationPaymentService` (#875), testé en direct (#1070) : acompte, solde,
 * remboursement et caution d'une location. Les montants sont des chaînes
 * décimales ; le service calcule en centimes.
 */

async function rental(
  overrides: Partial<
    Pick<
      BoatReservation,
      | 'status'
      | 'totalPrice'
      | 'depositAmount'
      | 'securityDepositAmount'
      | 'paidAmount'
      | 'paymentStatus'
    >
  > = {}
): Promise<{ user: User; reservation: BoatReservation }> {
  const user = await UserFactory.with('organization').create()
  const boat = await BoatFactory.merge({ organizationId: user.organizationId! }).create()
  const reservation = await BoatReservationFactory.merge({
    boatId: boat.id,
    organizationId: boat.organizationId,
    status: 'confirmed',
    totalPrice: '1000.00',
    ...overrides,
  }).create()
  // Défauts de colonne (`unpaid`, `none`, `0`) relus depuis la base.
  await reservation.refresh()
  return { user, reservation }
}

async function rejectsWith(
  assert: { equal: (a: unknown, b: unknown, m?: string) => void; fail: (m: string) => never },
  run: () => Promise<unknown>,
  errorCode: string
) {
  try {
    await run()
  } catch (error) {
    if (!(error instanceof ReservationPaymentError)) throw error
    assert.equal(error.errorCode, errorCode)
    return
  }
  assert.fail(`ReservationPaymentError(${errorCode}) attendue`)
}

test.group('ReservationPaymentService — applyDefaults', () => {
  test('à la confirmation : acompte de 30 % et caution copiée du tarif', async ({ assert }) => {
    const { reservation } = await rental()
    const service = await app.container.make(ReservationPaymentService)

    service.applyDefaults(reservation, '1500')

    assert.equal(reservation.depositAmount, '300.00')
    assert.equal(reservation.securityDepositAmount, '1500.00')
  })

  test('une caution nulle au tarif n’est pas posée ; une option ne reçoit rien', async ({
    assert,
  }) => {
    const { reservation } = await rental()
    const service = await app.container.make(ReservationPaymentService)
    service.applyDefaults(reservation, '0')
    assert.isNull(reservation.securityDepositAmount)

    const { reservation: option } = await rental({ status: 'option' })
    service.applyDefaults(option, '1500')
    assert.isNull(option.depositAmount)
    assert.isNull(option.securityDepositAmount)
  })

  test('un prix relevé après le solde fait redescendre le dossier à « acompte reçu »', async ({
    assert,
  }) => {
    const { reservation } = await rental({ paidAmount: '1000.00', paymentStatus: 'paid' })
    const service = await app.container.make(ReservationPaymentService)

    reservation.totalPrice = '1200.00'
    service.applyDefaults(reservation, null)

    assert.equal(reservation.paymentStatus, 'deposit_paid')
  })
})

test.group('ReservationPaymentService — encaissements', () => {
  test('acompte puis solde : montants cumulés, statut et journal', async ({ assert }) => {
    const { user, reservation } = await rental({ depositAmount: '300.00' })
    const service = await app.container.make(ReservationPaymentService)

    await service.recordPayment(user, reservation, { kind: 'deposit', method: 'transfer' })
    assert.equal(reservation.paidAmount, '300.00')
    assert.equal(reservation.paymentStatus, 'deposit_paid')
    assert.isNotNull(reservation.depositPaidAt)
    assert.equal(reservation.paymentMethod, 'transfer')

    await service.recordPayment(user, reservation, { kind: 'balance', method: 'card' })
    await reservation.refresh()
    assert.equal(reservation.paidAmount, '1000.00')
    assert.equal(reservation.paymentStatus, 'paid')
    assert.isNotNull(reservation.balancePaidAt)
    assert.equal(reservation.paymentMethod, 'card')

    const logs = await AuditLog.query()
      .where('action', 'reservation.payment_recorded')
      .where('entityId', reservation.id)
      .orderBy('id', 'asc')
    assert.deepEqual(
      logs.map((log) => [log.metadata?.kind, log.metadata?.amount, log.metadata?.paymentStatus]),
      [
        ['deposit', '300.00', 'deposit_paid'],
        ['balance', '700.00', 'paid'],
      ]
    )
  })

  test('un acompte égal au prix solde directement le dossier', async ({ assert }) => {
    const { user, reservation } = await rental()
    const service = await app.container.make(ReservationPaymentService)

    await service.recordPayment(user, reservation, { kind: 'deposit', amount: 1000 })

    assert.equal(reservation.paymentStatus, 'paid')
    assert.isNotNull(reservation.balancePaidAt)
  })

  test('sans acompte attendu, l’acompte vaut 30 % du prix', async ({ assert }) => {
    const { user, reservation } = await rental()
    const service = await app.container.make(ReservationPaymentService)

    await service.recordPayment(user, reservation, { kind: 'deposit' })

    assert.equal(reservation.paidAmount, '300.00')
  })

  test('refus : acompte au-delà du prix, deuxième acompte, dossier soldé, annulé', async ({
    assert,
  }) => {
    const service = await app.container.make(ReservationPaymentService)

    const above = await rental()
    await rejectsWith(
      assert,
      () => service.recordPayment(above.user, above.reservation, { kind: 'deposit', amount: 1500 }),
      'amountAboveTotal'
    )

    const twice = await rental()
    await service.recordPayment(twice.user, twice.reservation, { kind: 'deposit' })
    await rejectsWith(
      assert,
      () => service.recordPayment(twice.user, twice.reservation, { kind: 'deposit' }),
      'depositAlreadyPaid'
    )

    const paid = await rental({ paidAmount: '1000.00', paymentStatus: 'paid' })
    await rejectsWith(
      assert,
      () => service.recordPayment(paid.user, paid.reservation, { kind: 'balance' }),
      'alreadyPaid'
    )

    const cancelled = await rental({ status: 'cancelled' })
    await rejectsWith(
      assert,
      () => service.recordPayment(cancelled.user, cancelled.reservation, { kind: 'deposit' }),
      'cancelled'
    )
    await cancelled.reservation.refresh()
    assert.equal(cancelled.reservation.paidAmount, '0.00')
  })

  test('sans prix : ni acompte calculable, ni solde', async ({ assert }) => {
    const { user, reservation } = await rental({ totalPrice: null })
    const service = await app.container.make(ReservationPaymentService)

    await rejectsWith(
      assert,
      () => service.recordPayment(user, reservation, { kind: 'deposit' }),
      'amountRequired'
    )
    await rejectsWith(
      assert,
      () => service.recordPayment(user, reservation, { kind: 'balance' }),
      'noPrice'
    )
  })

  test('remboursement : tout l’encaissé, une seule fois', async ({ assert }) => {
    const { user, reservation } = await rental()
    const service = await app.container.make(ReservationPaymentService)
    await rejectsWith(
      assert,
      () => service.recordPayment(user, reservation, { kind: 'refund' }),
      'nothingToRefund'
    )

    await service.recordPayment(user, reservation, { kind: 'deposit' })
    await service.recordPayment(user, reservation, { kind: 'refund', method: 'transfer' })
    assert.equal(reservation.paymentStatus, 'refunded')

    await rejectsWith(
      assert,
      () => service.recordPayment(user, reservation, { kind: 'refund' }),
      'nothingToRefund'
    )
    const refunds = await AuditLog.query()
      .where('action', 'reservation.payment_recorded')
      .where('entityId', reservation.id)
      .whereRaw("metadata->>'kind' = 'refund'")
    assert.lengthOf(refunds, 1)
    assert.equal(refunds[0].metadata?.amount, '300.00')
  })

  test('la réservation d’une autre organisation est introuvable, rien n’est écrit', async ({
    assert,
  }) => {
    const { reservation } = await rental()
    const intruder = await UserFactory.with('organization').create()
    const service = await app.container.make(ReservationPaymentService)

    await assert.rejects(
      () => service.recordPayment(intruder, reservation, { kind: 'deposit' }),
      ReservationNotFoundError
    )
    await assert.rejects(
      () => service.settleSecurityDeposit(intruder, reservation, { action: 'hold', amount: 500 }),
      ReservationNotFoundError
    )
    await reservation.refresh()
    assert.equal(reservation.paymentStatus, 'unpaid')
    assert.equal(reservation.securityDepositStatus, 'none')
  })
})

test.group('ReservationPaymentService — caution', () => {
  test('bloquée puis restituée : le motif facultatif est gardé, rien n’est retenu', async ({
    assert,
  }) => {
    const { user, reservation } = await rental({ securityDepositAmount: '1500.00' })
    const service = await app.container.make(ReservationPaymentService)

    await service.settleSecurityDeposit(user, reservation, { action: 'hold' })
    assert.equal(reservation.securityDepositStatus, 'held')
    assert.equal(reservation.securityDepositAmount, '1500.00')

    await service.settleSecurityDeposit(user, reservation, {
      action: 'release',
      note: '  RAS  ',
    })
    assert.equal(reservation.securityDepositStatus, 'released')
    assert.isNull(reservation.securityDepositRetainedAmount)
    assert.equal(reservation.securityDepositNote, 'RAS')

    const actions = await AuditLog.query()
      .where('entityId', reservation.id)
      .whereLike('action', 'reservation.security_deposit_%')
      .orderBy('id', 'asc')
    assert.deepEqual(
      actions.map((log) => log.action),
      ['reservation.security_deposit_held', 'reservation.security_deposit_released']
    )
  })

  test('retenue : montant borné par la caution, motif obligatoire', async ({ assert }) => {
    const { user, reservation } = await rental()
    const service = await app.container.make(ReservationPaymentService)
    await service.settleSecurityDeposit(user, reservation, { action: 'hold', amount: 800 })

    await rejectsWith(
      assert,
      () =>
        service.settleSecurityDeposit(user, reservation, {
          action: 'retain',
          amount: 900,
          note: 'Coque rayée',
        }),
      'retainedAboveDeposit'
    )
    await rejectsWith(
      assert,
      () => service.settleSecurityDeposit(user, reservation, { action: 'retain', amount: 200 }),
      'noteRequired'
    )
    await rejectsWith(
      assert,
      () =>
        service.settleSecurityDeposit(user, reservation, {
          action: 'retain',
          note: 'Sans montant',
        }),
      'amountRequired'
    )

    await service.settleSecurityDeposit(user, reservation, {
      action: 'retain',
      amount: 200,
      note: 'Coque rayée',
    })
    await reservation.refresh()
    assert.equal(reservation.securityDepositStatus, 'retained')
    assert.equal(reservation.securityDepositRetainedAmount, '200.00')
    assert.equal(reservation.securityDepositNote, 'Coque rayée')
  })

  test('transitions refusées : double blocage, restitution sans blocage, sans montant', async ({
    assert,
  }) => {
    const service = await app.container.make(ReservationPaymentService)

    const none = await rental()
    await rejectsWith(
      assert,
      () => service.settleSecurityDeposit(none.user, none.reservation, { action: 'release' }),
      'depositNotHeld'
    )
    await rejectsWith(
      assert,
      () => service.settleSecurityDeposit(none.user, none.reservation, { action: 'hold' }),
      'amountRequired'
    )

    const held = await rental({ securityDepositAmount: '500.00' })
    await service.settleSecurityDeposit(held.user, held.reservation, { action: 'hold' })
    await rejectsWith(
      assert,
      () => service.settleSecurityDeposit(held.user, held.reservation, { action: 'hold' }),
      'depositNotNone'
    )

    const cancelled = await rental({ status: 'cancelled', securityDepositAmount: '500.00' })
    await rejectsWith(
      assert,
      () =>
        service.settleSecurityDeposit(cancelled.user, cancelled.reservation, { action: 'hold' }),
      'cancelled'
    )
  })
})

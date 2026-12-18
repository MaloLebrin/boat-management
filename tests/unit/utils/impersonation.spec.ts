import { test } from '@japa/runner'
import { IMPERSONATION_MASKED_TOKEN } from '#shared/constants/impersonation'
import { isImpersonating, maskUrlToken } from '#utils/impersonation'

test.group('utils/impersonation (#1141)', () => {
  test('maskUrlToken masque le jeton final et garde l’extension', ({ assert }) => {
    assert.equal(
      maskUrlToken('https://app.example.com/pay/abc123def'),
      `https://app.example.com/pay/${IMPERSONATION_MASKED_TOKEN}`
    )
    assert.equal(
      maskUrlToken('https://app.example.com/calendar/f00dbabe.ics'),
      `https://app.example.com/calendar/${IMPERSONATION_MASKED_TOKEN}.ics`
    )
  })

  test('isImpersonating suit la présence de ctx.impersonation', ({ assert }) => {
    assert.isFalse(isImpersonating({ impersonation: undefined }))
    assert.isTrue(
      isImpersonating({
        impersonation: {
          adminUserId: 1,
          targetUserId: 2,
          startedAt: '2026-12-18T10:00:00.000Z',
          expiresAt: '2026-12-18T10:30:00.000Z',
          targetEmail: 'cible@example.com',
          targetFullName: null,
        },
      })
    )
  })
})

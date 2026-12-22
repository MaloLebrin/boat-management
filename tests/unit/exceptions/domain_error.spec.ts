import { test } from '@japa/runner'
import { readFileSync } from 'node:fs'
import HttpExceptionHandler from '#exceptions/handler'
import { DomainError, DOMAIN_ERROR_STATUS } from '#exceptions/domain_error'
import {
  CannotEditPaymentError,
  CannotMarkPaidError,
  InvoiceAlreadyPaidError,
  CreditNoteDeleteError,
  InvoiceLockedError,
  InvoiceNotFoundError,
  NotAQuoteError,
  QuoteAlreadyConvertedError,
} from '#exceptions/invoice_errors'
import type { DomainErrorKind } from '#shared/types/domain_error'
import type { HttpContext } from '@adonisjs/core/http'

class SampleError extends DomainError {
  name = 'SampleError'
  readonly flashKey = 'flash.sample.refused'

  constructor(
    readonly kind: DomainErrorKind,
    readonly redirectTo?: string,
    readonly forwardQueryString?: boolean
  ) {
    super('sample')
  }
}

interface Recorded {
  flashes: [string, string][]
  redirect: string | null
  forwardQs?: boolean
  status: number | null
  json: unknown
}

/** Contexte HTTP minimal : note ce que le handler écrit dans la réponse. */
function fakeContext(url: string): { ctx: HttpContext; recorded: Recorded } {
  const recorded: Recorded = { flashes: [], redirect: null, status: null, json: undefined }
  const response = {
    status(code: number) {
      recorded.status = code
      return response
    },
    json(body: unknown) {
      recorded.json = body
    },
    redirect(path?: string) {
      if (path !== undefined) {
        recorded.redirect = path
        return undefined
      }
      const builder = {
        back() {
          recorded.redirect = 'back'
        },
        withQs(forward: boolean) {
          recorded.forwardQs = forward
          return builder
        },
        toPath(target: string) {
          recorded.redirect = target
        },
      }
      return builder
    },
  }
  const ctx = {
    request: { url: () => url },
    response,
    session: { flash: (key: string, value: string) => recorded.flashes.push([key, value]) },
    i18n: { t: (key: string) => `translated:${key}` },
  }
  return { ctx: ctx as unknown as HttpContext, recorded }
}

test.group('HttpExceptionHandler — DomainError (#1061)', () => {
  test('écran Inertia : flash traduit puis retour en arrière', async ({ assert }) => {
    const { ctx, recorded } = fakeContext('/invoices/12/convert')

    await new HttpExceptionHandler().handle(new SampleError('conflict'), ctx)

    assert.deepEqual(recorded.flashes, [['error', 'translated:flash.sample.refused']])
    assert.equal(recorded.redirect, 'back')
    assert.isNull(recorded.status)
    assert.isUndefined(recorded.json)
  })

  test("écran Inertia : redirection vers la destination portée par l'erreur", async ({
    assert,
  }) => {
    const { ctx, recorded } = fakeContext('/invoices/12')

    await new HttpExceptionHandler().handle(new SampleError('not_found', '/invoices'), ctx)

    assert.deepEqual(recorded.flashes, [['error', 'translated:flash.sample.refused']])
    assert.equal(recorded.redirect, '/invoices')
  })

  test('forwardQueryString = false : la query string n’est pas recopiée (#874)', async ({
    assert,
  }) => {
    const { ctx, recorded } = fakeContext('/auth/sso/google/callback?code=x&state=y')

    await new HttpExceptionHandler().handle(new SampleError('forbidden', '/login', false), ctx)

    assert.equal(recorded.redirect, '/login')
    assert.isFalse(recorded.forwardQs)
  })

  for (const [kind, status] of Object.entries(DOMAIN_ERROR_STATUS) as [DomainErrorKind, number][]) {
    test(`/api : ${kind} répond en JSON au statut ${status}, sans flash ni redirection`, async ({
      assert,
    }) => {
      const { ctx, recorded } = fakeContext('/api/v1/things/12')

      // Une destination de redirection ne doit pas l'emporter sur le JSON.
      await new HttpExceptionHandler().handle(new SampleError(kind, '/invoices'), ctx)

      assert.equal(recorded.status, status)
      assert.deepEqual(recorded.json, {
        error: kind,
        message: 'translated:flash.sample.refused',
      })
      assert.deepEqual(recorded.flashes, [])
      assert.isNull(recorded.redirect)
    })
  }

  test('chaque nature a un statut 4xx distinct de 500', ({ assert }) => {
    assert.deepEqual(DOMAIN_ERROR_STATUS, {
      not_found: 404,
      conflict: 409,
      validation: 422,
      forbidden: 403,
      quota: 402,
    })
  })

  test("une erreur métier n'est pas journalisée comme une erreur serveur", async ({ assert }) => {
    const { ctx } = fakeContext('/invoices/12')
    const logged: unknown[] = []
    const withLogger = Object.assign(ctx, {
      logger: new Proxy({}, { get: () => (entry: unknown) => logged.push(entry) }),
    })

    await new HttpExceptionHandler().report(new SampleError('conflict'), withLogger)

    assert.deepEqual(logged, [])
  })
})

test.group('Erreurs du domaine factures (#1061)', () => {
  const cases: {
    error: DomainError
    kind: DomainErrorKind
    flashKey: string
    redirectTo: string | undefined
  }[] = [
    {
      error: new InvoiceNotFoundError(),
      kind: 'not_found',
      flashKey: 'flash.invoices.notFound',
      redirectTo: '/invoices',
    },
    {
      error: new NotAQuoteError(),
      kind: 'conflict',
      flashKey: 'flash.invoices.notAQuote',
      redirectTo: undefined,
    },
    {
      error: new QuoteAlreadyConvertedError(),
      kind: 'conflict',
      flashKey: 'flash.invoices.alreadyConverted',
      redirectTo: undefined,
    },
    {
      error: new CannotMarkPaidError(),
      kind: 'conflict',
      flashKey: 'flash.invoices.cannotMarkPaid',
      redirectTo: undefined,
    },
    {
      error: new InvoiceAlreadyPaidError(),
      kind: 'conflict',
      flashKey: 'flash.invoices.alreadyPaid',
      redirectTo: undefined,
    },
    {
      error: new InvoiceLockedError(42),
      kind: 'conflict',
      flashKey: 'flash.invoices.locked',
      redirectTo: '/invoices/42',
    },
    {
      error: new CannotEditPaymentError(42),
      kind: 'conflict',
      flashKey: 'flash.invoices.cannotEditPayment',
      redirectTo: '/invoices/42',
    },
    {
      error: new CreditNoteDeleteError(42),
      kind: 'conflict',
      flashKey: 'flash.invoices.creditNoteDelete',
      redirectTo: '/invoices/42',
    },
  ]

  for (const { error, kind, flashKey, redirectTo } of cases) {
    test(`${error.name} : ${kind}, ${flashKey}, vers ${redirectTo ?? 'la page précédente'}`, ({
      assert,
    }) => {
      assert.isTrue(error instanceof DomainError)
      assert.instanceOf(error, Error)
      assert.equal(error.kind, kind)
      assert.equal(error.flashKey, flashKey)
      assert.equal(error.redirectTo, redirectTo)
    })
  }

  test('chaque clé de flash existe dans les deux locales', ({ assert }) => {
    for (const locale of ['en', 'fr']) {
      const flash = JSON.parse(
        readFileSync(
          new URL(`../../../resources/lang/${locale}/flash.json`, import.meta.url),
          'utf8'
        )
      ) as Record<string, Record<string, string>>
      for (const { flashKey } of cases) {
        const [, domain, key] = flashKey.split('.')
        assert.isString(flash[domain]?.[key], `${flashKey} manque dans ${locale}/flash.json`)
      }
    }
  })
})

import type { InvoiceReminderSkipReason } from '#shared/types/invoice_reminder'
import { DomainError } from '#exceptions/domain_error'

/**
 * Les erreurs que lève `InvoicesController` étendent `DomainError` (#1061) : le
 * handler global les traduit en flash + redirection, le controller ne les
 * rattrape plus. Celles des avoirs et des relances suivront avec leur controller.
 */
const INVOICES_PATH = '/invoices'

export class InvoiceNotFoundError extends DomainError {
  name = 'InvoiceNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.invoices.notFound'
  readonly redirectTo = INVOICES_PATH
}

/**
 * Raised when trying to convert a document that is not a quote (kind !== 'quote').
 */
export class NotAQuoteError extends DomainError {
  name = 'NotAQuoteError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.invoices.notAQuote'
}

/**
 * Raised when trying to convert a quote that has already been converted into an invoice.
 */
export class QuoteAlreadyConvertedError extends DomainError {
  name = 'QuoteAlreadyConvertedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.invoices.alreadyConverted'
}

/**
 * Raised when trying to mark a document as paid while it cannot transition to `paid`
 * (not an invoice, or already cancelled).
 */
export class CannotMarkPaidError extends DomainError {
  name = 'CannotMarkPaidError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.invoices.cannotMarkPaid'
}

/**
 * Raised when marking paid an invoice that already is (#1183) : double clic,
 * onglet resté ouvert ou appel direct. Rien n'est réécrit — ni `paidAt`, ni le
 * journal, ni la notification `InvoicePaid`.
 */
export class InvoiceAlreadyPaidError extends DomainError {
  name = 'InvoiceAlreadyPaidError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.invoices.alreadyPaid'
}

/**
 * « Marquer comme envoyée » (#1182) : seul un brouillon s'émet sans e-mail. Un
 * avoir naît émis ; une pièce déjà envoyée, payée ou annulée ne se réémet pas.
 */
export class CannotMarkSentError extends DomainError {
  name = 'CannotMarkSentError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.invoices.cannotMarkSent'
}

/**
 * Raised when trying to rewrite an issued invoice (#717) — a real invoice that
 * has left the `draft` status. Only its payment date and payment method remain
 * editable, through the dedicated payment route.
 */
export class InvoiceLockedError extends DomainError {
  name = 'InvoiceLockedError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.invoices.locked'

  /** Renvoie sur la fiche du document concerné. */
  readonly redirectTo: string

  constructor(invoiceId: number) {
    super('InvoiceLockedError')
    this.redirectTo = `${INVOICES_PATH}/${invoiceId}`
  }
}

/**
 * Raised when trying to edit the payment information of a document that cannot
 * carry any: a quote, a draft invoice (which goes through the regular form) or a
 * cancelled invoice.
 */
export class CannotEditPaymentError extends DomainError {
  name = 'CannotEditPaymentError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.invoices.cannotEditPayment'

  /** Renvoie sur la fiche du document concerné. */
  readonly redirectTo: string

  constructor(invoiceId: number) {
    super('CannotEditPaymentError')
    this.redirectTo = `${INVOICES_PATH}/${invoiceId}`
  }
}

/**
 * Raised when issuing a credit note (#877) on a document that cannot carry one:
 * a quote, a draft, a cancelled invoice or an invoice already fully credited.
 */
export class CannotIssueCreditNoteError extends Error {
  name = 'CannotIssueCreditNoteError'
}

/**
 * Raised when a credit note (#877) would credit more than what remains of the
 * invoice (its total minus the credit notes already issued), or nothing at all.
 */
export class CreditNoteAmountError extends Error {
  name = 'CreditNoteAmountError'
}

/**
 * Raised when a credit note is requested without lines on an invoice that
 * already carries one (#877): the mirror of the invoice would over-credit it.
 */
export class CreditNoteLinesRequiredError extends Error {
  name = 'CreditNoteLinesRequiredError'
}

/**
 * Raised when deleting a credit note, or an invoice that carries credit notes
 * (#877): both are accounting records tied together.
 */
export class CreditNoteDeleteError extends DomainError {
  name = 'CreditNoteDeleteError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.invoices.creditNoteDelete'

  /** Renvoie sur la fiche du document concerné. */
  readonly redirectTo: string

  constructor(invoiceId: number) {
    super('CreditNoteDeleteError')
    this.redirectTo = `${INVOICES_PATH}/${invoiceId}`
  }
}

/**
 * Raised when a reminder (#878) is requested on a document that cannot be
 * reminded: not an overdue invoice, or reminders disabled on it.
 */
export class CannotRemindInvoiceError extends Error {
  name = 'CannotRemindInvoiceError'
}

/**
 * Raised when a manual reminder (#878) has nobody to write to: no CRM client,
 * client without e-mail, anonymized or blacklisted client.
 */
export class InvoiceReminderRecipientError extends Error {
  name = 'InvoiceReminderRecipientError'

  constructor(public readonly reason: InvoiceReminderSkipReason) {
    super(`Invoice reminder has no recipient: ${reason}`)
  }
}

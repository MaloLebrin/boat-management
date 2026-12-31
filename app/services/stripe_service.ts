import {
  CheckoutSessionUrlMissingError,
  StripeNotConfiguredError,
} from '#exceptions/billing_errors'
import Organization from '#models/organization'
import type { BillingInterval } from '#shared/types/billing'
import type { PlanAddon, PlanModule } from '#shared/types/plan'
import { inject } from '@adonisjs/core'
import env from '#start/env'
import Stripe from 'stripe'

/**
 * `discounts` arrive en identifiants nus, et le coupon comme le code promo
 * d'une remise ne sont lus que développés (#955).
 */
const SUBSCRIPTION_EXPAND = [
  'items.data.price',
  'discounts.source.coupon',
  'discounts.promotion_code',
]

/** Coupons des offres du back-office : `fleetai-offer-3m`, `fleetai-offer-forever`. */
const OFFER_COUPON_PREFIX = 'fleetai-offer-'

/** Nom lu par le client sur ses factures et sur la page Facturation. */
const OFFER_COUPON_NAME = 'FleetAi'

/**
 * Moyen de paiement par défaut d'un client Stripe (#1144), lu sur l'objet tel
 * que le donne l'API ou le payload de `customer.updated` — sans appel réseau.
 */
export function customerDefaultPaymentMethod(
  customer: Stripe.Customer | Stripe.DeletedCustomer
): boolean {
  if (customer.deleted) return false
  return Boolean(customer.invoice_settings?.default_payment_method || customer.default_source)
}

/** Moyen de paiement par défaut porté par l'abonnement lui-même (#1144). */
export function subscriptionDefaultPaymentMethod(stripeSub: Stripe.Subscription): boolean {
  return Boolean(stripeSub.default_payment_method || stripeSub.default_source)
}

@inject()
export default class StripeService {
  private get stripe(): Stripe {
    // `?.release()` avant le test de présence : la variable est vide en test
    // (`.env.test`), et un `Secret('')` serait truthy.
    const key = env.get('STRIPE_SECRET_KEY')?.release()
    if (!key) throw new StripeNotConfiguredError()
    return new Stripe(key)
  }

  /** Vrai si la clé API est posée : sans elle, aucun appel Stripe n'aboutit. */
  isConfigured(): boolean {
    return Boolean(env.get('STRIPE_SECRET_KEY')?.release())
  }

  async getOrCreateCustomer(org: Organization, email: string): Promise<string> {
    if (org.stripeCustomerId) return org.stripeCustomerId

    const customer = await this.stripe.customers.create({
      email,
      metadata: { organizationId: String(org.id) },
    })

    org.stripeCustomerId = customer.id
    await org.save()

    return customer.id
  }

  /**
   * Session Checkout d'abonnement. Avec `promotionCodeId`, la remise est
   * pré-appliquée via `discounts` (#955) ; Stripe refuse de le combiner avec
   * `allow_promotion_codes`, qu'on ne pose donc jamais — le code est saisi et
   * vérifié dans l'app, pas sur la page Stripe.
   *
   * `payment_method_collection: 'if_required'` (#1144) : Stripe ne demande de
   * moyen de paiement que si le premier montant dû n'est pas nul. Un abonnement
   * sans remise, ou à remise partielle, en exige donc toujours un ; seule une
   * période offerte (coupon à 100 %) s'en dispense.
   */
  async createCheckoutSession(opts: {
    customerId: string
    priceIds: string[]
    successUrl: string
    cancelUrl: string
    promotionCodeId?: string
  }): Promise<string> {
    const session = await this.stripe.checkout.sessions.create({
      customer: opts.customerId,
      line_items: opts.priceIds.map((price) => ({ price, quantity: 1 })),
      mode: 'subscription',
      payment_method_collection: 'if_required',
      success_url: opts.successUrl,
      cancel_url: opts.cancelUrl,
      ...(opts.promotionCodeId ? { discounts: [{ promotion_code: opts.promotionCodeId }] } : {}),
    })

    return this.#checkoutUrl(session)
  }

  /**
   * Le code promo **actif** portant ce code, coupon développé, ou `null` (#955).
   * Stripe compare les codes sans tenir compte de la casse : la saisie est
   * transmise telle quelle et `promo.code` rend la graphie canonique.
   */
  async findPromotionCode(code: string): Promise<Stripe.PromotionCode | null> {
    const { data } = await this.stripe.promotionCodes.list({
      code,
      active: true,
      limit: 1,
      expand: ['data.promotion.coupon'],
    })
    return data[0] ?? null
  }

  /**
   * Vrai si le client Stripe a un moyen de paiement par défaut (#1144) : celui
   * des factures (`invoice_settings.default_payment_method`, posé par le portail
   * client) ou une ancienne source par défaut. Un client supprimé n'en a pas.
   */
  async customerHasDefaultPaymentMethod(customerId: string): Promise<boolean> {
    const customer = await this.stripe.customers.retrieve(customerId)
    return customerDefaultPaymentMethod(customer)
  }

  async createPortalSession(customerId: string, returnUrl: string): Promise<string> {
    const portalId = env.get('STRIPE_CUSTOMER_PORTAL_ID')

    const session = await this.stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
      ...(portalId ? { configuration: portalId } : {}),
    })

    return session.url
  }

  async retrieveSubscription(subscriptionId: string): Promise<Stripe.Subscription> {
    return this.stripe.subscriptions.retrieve(subscriptionId, { expand: SUBSCRIPTION_EXPAND })
  }

  /**
   * Programme (ou déprogramme) la fin d'un abonnement à l'échéance (#886) :
   * posé à la demande de suppression d'une organisation, levé si elle est
   * annulée pendant la période de grâce. Le webhook synchronise la base.
   */
  async setCancelAtPeriodEnd(subscriptionId: string, cancel: boolean): Promise<void> {
    await this.stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: cancel })
  }

  /** Résiliation immédiate (#886) : purge définitive d'une organisation. */
  async cancelSubscriptionNow(subscriptionId: string): Promise<void> {
    await this.stripe.subscriptions.cancel(subscriptionId)
  }

  /**
   * Ajoute un item (module add-on) à un abonnement existant (#327). Stripe
   * proratise par défaut ; le webhook `customer.subscription.updated` déclenche
   * ensuite la réconciliation en base.
   *
   * Une **clé d'idempotence** (dérivée de l'abonnement + du prix) garantit que
   * deux requêtes concurrentes — que le garde applicatif `hasModule` ne peut pas
   * intercepter avant l'écriture du webhook — ne créent qu'un seul item facturé
   * (durcissement #332, lot 5c).
   */
  async addSubscriptionItem(
    subscriptionId: string,
    priceId: string,
    quantity: number = 1
  ): Promise<void> {
    await this.stripe.subscriptionItems.create(
      {
        subscription: subscriptionId,
        price: priceId,
        quantity,
      },
      { idempotencyKey: this.moduleIdempotencyKey(subscriptionId, priceId) }
    )
  }

  /**
   * Met à jour la quantité d'un item d'abonnement existant (add-on quantitatif,
   * #333). Stripe proratise ; le webhook `customer.subscription.updated`
   * réconcilie ensuite la quantité en base.
   */
  async updateSubscriptionItemQuantity(
    subscriptionItemId: string,
    quantity: number
  ): Promise<void> {
    await this.stripe.subscriptionItems.update(subscriptionItemId, { quantity })
  }

  // ── Offres du back-office : abonnement et mois offerts ─────────────────────

  /**
   * Coupon à 100 % des offres du back-office, sur `months` mois ou sans limite
   * (`null`). Son identifiant est déterministe : on le crée à la première
   * offre d'une durée donnée, Stripe refuse ensuite le doublon et on réutilise
   * l'existant. Un coupon supprimé dans Stripe est donc recréé tout seul.
   */
  async ensureOfferCoupon(months: number | null): Promise<string> {
    const id = `${OFFER_COUPON_PREFIX}${months === null ? 'forever' : `${months}m`}`
    try {
      await this.stripe.coupons.create({
        id,
        name: OFFER_COUPON_NAME,
        percent_off: 100,
        ...(months === null
          ? { duration: 'forever' as const }
          : { duration: 'repeating' as const, duration_in_months: months }),
      })
    } catch (error) {
      const exists =
        error instanceof Stripe.errors.StripeError && error.code === 'resource_already_exists'
      if (!exists) throw error
    }
    return id
  }

  /**
   * Abonnement offert, créé sans passer par Checkout : le coupon à 100 % rend
   * la première facture nulle, il est donc `active` sans moyen de paiement.
   * `default_incomplete` évite qu'un montant dû inattendu échoue sur l'absence
   * de carte : l'abonnement resterait `incomplete`, sans rien ouvrir.
   */
  async createOfferedSubscription(opts: {
    customerId: string
    priceId: string
    couponId: string
    organizationId: number
    idempotencyKey: string
  }): Promise<Stripe.Subscription> {
    return this.stripe.subscriptions.create(
      {
        customer: opts.customerId,
        items: [{ price: opts.priceId, quantity: 1 }],
        discounts: [{ coupon: opts.couponId }],
        payment_behavior: 'default_incomplete',
        metadata: { organizationId: String(opts.organizationId), offeredBy: 'back-office' },
        expand: SUBSCRIPTION_EXPAND,
      },
      { idempotencyKey: opts.idempotencyKey }
    )
  }

  /**
   * Change le prix de l'item de plan **sans prorata** : rien n'est facturé ni
   * remboursé aujourd'hui, le nouveau prix vaut au prochain renouvellement.
   * `removedItemIds` : modules et add-ons que le nouveau plan inclut déjà.
   */
  async changeSubscriptionPlan(opts: {
    subscriptionId: string
    tierItemId: string
    priceId: string
    removedItemIds: string[]
  }): Promise<Stripe.Subscription> {
    return this.stripe.subscriptions.update(opts.subscriptionId, {
      items: [
        { id: opts.tierItemId, price: opts.priceId },
        ...opts.removedItemIds.map((id) => ({ id, deleted: true })),
      ],
      proration_behavior: 'none',
      expand: SUBSCRIPTION_EXPAND,
    })
  }

  /**
   * Pose un coupon sur un abonnement en cours. Il passe **en tête** des
   * remises, seule position que la synchro lit ; `keptDiscountIds` garde les
   * autres, qui reprennent leur effet à la fin du coupon.
   */
  async applySubscriptionCoupon(opts: {
    subscriptionId: string
    couponId: string
    keptDiscountIds: string[]
  }): Promise<Stripe.Subscription> {
    return this.stripe.subscriptions.update(opts.subscriptionId, {
      discounts: [
        { coupon: opts.couponId },
        ...opts.keptDiscountIds.map((discount) => ({ discount })),
      ],
      proration_behavior: 'none',
      expand: SUBSCRIPTION_EXPAND,
    })
  }

  /** Clé d'idempotence Stripe pour l'ajout d'un item de module (#332, lot 5c). */
  moduleIdempotencyKey(subscriptionId: string, priceId: string): string {
    return `add-module:${subscriptionId}:${priceId}`
  }

  /** Retire un item d'abonnement (module résilié). Le webhook réconcilie ensuite. */
  async removeSubscriptionItem(subscriptionItemId: string): Promise<void> {
    await this.stripe.subscriptionItems.del(subscriptionItemId)
  }

  /**
   * Lit un prix du catalogue Stripe. Utilisé par `pricing:check` (#612) pour
   * confronter les montants réellement facturés au barème du code.
   */
  async retrievePrice(priceId: string): Promise<Stripe.Price> {
    return this.stripe.prices.retrieve(priceId)
  }

  // ── Stripe Connect : encaissement pour le compte de l'organisation (#876) ──

  /**
   * Crée le compte connecté **Standard** de l'organisation : le loueur possède
   * son compte Stripe, reçoit les fonds directement et gère lui-même
   * remboursements et litiges depuis son tableau de bord.
   */
  async createConnectedAccount(org: Organization, email: string): Promise<string> {
    const account = await this.stripe.accounts.create(
      {
        type: 'standard',
        email,
        metadata: { organizationId: String(org.id) },
      },
      // Un double clic sur « Connecter » ne crée qu'un compte.
      { idempotencyKey: `connect-account:${org.id}` }
    )
    return account.id
  }

  /** Lien d'onboarding hébergé par Stripe (à usage unique, expire en quelques minutes). */
  async createAccountLink(opts: {
    accountId: string
    refreshUrl: string
    returnUrl: string
  }): Promise<string> {
    const link = await this.stripe.accountLinks.create({
      account: opts.accountId,
      refresh_url: opts.refreshUrl,
      return_url: opts.returnUrl,
      type: 'account_onboarding',
    })
    return link.url
  }

  async retrieveAccount(accountId: string): Promise<Stripe.Account> {
    return this.stripe.accounts.retrieve(accountId)
  }

  /**
   * Session Checkout de paiement d'une facture, créée **sur le compte
   * connecté** (charge directe) : l'argent ne transite pas par FleetAi.
   * Les métadonnées sont posées sur la session et sur le PaymentIntent, pour
   * que le webhook retrouve la facture quel que soit l'événement lu.
   */
  async createInvoiceCheckoutSession(opts: {
    accountId: string
    amountCents: number
    currency: string
    productName: string
    customerEmail: string | null
    successUrl: string
    cancelUrl: string
    metadata: Record<string, string>
  }): Promise<{ id: string; url: string }> {
    const session = await this.stripe.checkout.sessions.create(
      {
        mode: 'payment',
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: opts.currency.toLowerCase(),
              unit_amount: opts.amountCents,
              product_data: { name: opts.productName },
            },
          },
        ],
        ...(opts.customerEmail ? { customer_email: opts.customerEmail } : {}),
        success_url: opts.successUrl,
        cancel_url: opts.cancelUrl,
        metadata: opts.metadata,
        payment_intent_data: { metadata: opts.metadata },
      },
      { stripeAccount: opts.accountId }
    )

    return { id: session.id, url: this.#checkoutUrl(session) }
  }

  /** URL de redirection d'une session Checkout, jamais `null` (#960). */
  #checkoutUrl(session: Stripe.Checkout.Session): string {
    if (!session.url) throw new CheckoutSessionUrlMissingError(session.id)
    return session.url
  }

  /**
   * Vérifie un événement de l'endpoint « comptes connectés ». Stripe signe
   * cet endpoint avec son propre secret : il ne se confond pas avec celui des
   * abonnements.
   */
  constructConnectWebhookEvent(rawBody: string, signature: string): Stripe.Event {
    const secret = env.get('STRIPE_CONNECT_WEBHOOK_SECRET')?.release()
    if (!secret) throw new StripeNotConfiguredError()
    return Stripe.webhooks.constructEvent(rawBody, signature, secret)
  }

  constructWebhookEvent(rawBody: string, signature: string): Stripe.Event {
    const secret = env.get('STRIPE_WEBHOOK_SECRET')?.release()
    if (!secret) throw new StripeNotConfiguredError()
    // Vérification purement cryptographique (HMAC SHA-256 sur le corps brut) :
    // aucun appel réseau, donc aucun besoin de la clé API. Passer par
    // `this.stripe` liait le rejet d'une signature à la présence de
    // STRIPE_SECRET_KEY — sans elle, l'endpoint répondait 400 à *tous* les
    // événements et Stripe retentait indéfiniment (#698).
    return Stripe.webhooks.constructEvent(rawBody, signature, secret)
  }

  priceIdFor(planTier: 'pro' | 'enterprise', interval: 'month' | 'year'): string {
    const map: Record<string, string | undefined> = {
      pro_month: env.get('STRIPE_PRO_MONTHLY_PRICE_ID'),
      pro_year: env.get('STRIPE_PRO_ANNUAL_PRICE_ID'),
      enterprise_month: env.get('STRIPE_ENTERPRISE_MONTHLY_PRICE_ID'),
      enterprise_year: env.get('STRIPE_ENTERPRISE_ANNUAL_PRICE_ID'),
    }

    const priceId = map[`${planTier}_${interval}`]
    if (!priceId) throw new StripeNotConfiguredError()

    return priceId
  }

  /** Prix Stripe d'un module add-on (épic #327) pour un intervalle donné. */
  priceIdForModule(module: PlanModule, interval: BillingInterval): string {
    const map: Record<string, string | undefined> = {
      charter_month: env.get('STRIPE_MODULE_CHARTER_MONTHLY_PRICE_ID'),
      charter_year: env.get('STRIPE_MODULE_CHARTER_ANNUAL_PRICE_ID'),
      crm_invoicing_month: env.get('STRIPE_MODULE_CRM_INVOICING_MONTHLY_PRICE_ID'),
      crm_invoicing_year: env.get('STRIPE_MODULE_CRM_INVOICING_ANNUAL_PRICE_ID'),
    }

    const priceId = map[`${module}_${interval}`]
    if (!priceId) throw new StripeNotConfiguredError()

    return priceId
  }

  /**
   * Module add-on correspondant à un priceId Stripe, ou `null` si le prix est
   * un tier ou un prix inconnu. Utilisé par la sync webhook multi-items pour
   * réconcilier les items d'abonnement vers `organization_modules`.
   */
  moduleForPriceId(priceId: string): PlanModule | null {
    const map: Record<string, PlanModule | undefined> = {
      [env.get('STRIPE_MODULE_CHARTER_MONTHLY_PRICE_ID') ?? '']: 'charter',
      [env.get('STRIPE_MODULE_CHARTER_ANNUAL_PRICE_ID') ?? '']: 'charter',
      [env.get('STRIPE_MODULE_CRM_INVOICING_MONTHLY_PRICE_ID') ?? '']: 'crm_invoicing',
      [env.get('STRIPE_MODULE_CRM_INVOICING_ANNUAL_PRICE_ID') ?? '']: 'crm_invoicing',
    }

    // Un priceId vide/inconnu ne doit jamais matcher la clé '' du fallback.
    if (!priceId) return null
    return map[priceId] ?? null
  }

  /** Prix Stripe d'un add-on quantitatif (épic #333) pour un intervalle donné. */
  priceIdForAddon(addon: PlanAddon, interval: BillingInterval): string {
    const map: Record<string, string | undefined> = {
      extra_boats_month: env.get('STRIPE_ADDON_EXTRA_BOATS_MONTHLY_PRICE_ID'),
      extra_boats_year: env.get('STRIPE_ADDON_EXTRA_BOATS_ANNUAL_PRICE_ID'),
    }

    const priceId = map[`${addon}_${interval}`]
    if (!priceId) throw new StripeNotConfiguredError()

    return priceId
  }

  /**
   * Add-on quantitatif correspondant à un priceId Stripe, ou `null` si le prix
   * est un tier, un module ou un prix inconnu. Utilisé par la sync webhook
   * multi-items pour réconcilier les items d'abonnement vers `organization_modules`.
   */
  addonForPriceId(priceId: string): PlanAddon | null {
    const map: Record<string, PlanAddon | undefined> = {
      [env.get('STRIPE_ADDON_EXTRA_BOATS_MONTHLY_PRICE_ID') ?? '']: 'extra_boats',
      [env.get('STRIPE_ADDON_EXTRA_BOATS_ANNUAL_PRICE_ID') ?? '']: 'extra_boats',
    }

    if (!priceId) return null
    return map[priceId] ?? null
  }
}

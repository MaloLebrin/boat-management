import OrganizationModuleDeactivated from '#events/organization_module_deactivated'
import { StripeNotConfiguredError } from '#exceptions/billing_errors'
import {
  AdminFreePeriodAnnualError,
  AdminFreePeriodCancelingError,
  AdminFreePeriodPastDueError,
  AdminModuleRequiresProError,
  AdminModuleSubscribedError,
  AdminModuleUnchangedError,
  AdminOrganizationNotFoundError,
  AdminOrganizationPendingDeletionError,
  AdminStripeNotConfiguredError,
  AdminStripeRequestFailedError,
  AdminSubscriptionAlreadyLiveError,
  AdminSubscriptionNoContactError,
  AdminSubscriptionNotFoundError,
  AdminSubscriptionSamePlanError,
  AdminSubscriptionUnsettledError,
} from '#exceptions/platform_admin_errors'
import Organization from '#models/organization'
import OrganizationMembership from '#models/organization_membership'
import Subscription from '#models/subscription'
import OrganizationInvitationService from '#services/organization_invitation_service'
import OrganizationModuleService from '#services/organization_module_service'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import StripeService from '#services/stripe_service'
import SubscriptionService from '#services/subscription_service'
import { ADMIN_OFFER_FOREVER } from '#shared/constants/admin'
import { DEMO_ORG_SLUG } from '#shared/constants/demo'
import { isPgIntegerId } from '#shared/helpers/query'
import { subscriptionState } from '#shared/helpers/subscription_state'
import type {
  AdminFreePeriodInput,
  AdminGrantedModuleInput,
  AdminPlanChangeInput,
  AdminSubscriptionOfferInput,
  PlatformAdminActionMetadata,
  PlatformAdminActionType,
  PlatformAdminActor,
} from '#shared/types/admin'
import { isPlanModule } from '#shared/types/plan'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Stripe from 'stripe'

/**
 * Abonnement d'une organisation depuis sa fiche du back-office : offrir un
 * abonnement, changer de plan, offrir des mois ou des modules.
 *
 * **Stripe reste la source de vérité** : ce service n'écrit jamais
 * `organizations.plan`. Il agit chez Stripe, puis passe l'abonnement rendu à
 * `SubscriptionService.syncFromSubscriptionEvent()`, le chemin du webhook. Il
 * n'attend pas celui-ci : l'admin voit le résultat au retour, et l'app
 * n'écoute pas `customer.subscription.created`. Seuls les modules offerts se
 * passent de Stripe (`organization_modules`, `source = granted`).
 *
 * L'organisation reste verrouillée pendant l'appel Stripe : un double clic
 * attend, puis échoue sur le garde-fou. Synchro et journal sont dans la même
 * transaction. Si elle échoue après l'appel Stripe, le webhook rattrape une
 * modification, et une offre relancée reprend le même abonnement grâce à sa
 * clé d'idempotence.
 */
@inject()
export default class AdminOrganizationSubscriptionService {
  constructor(
    private stripeService: StripeService,
    private subscriptionService: SubscriptionService,
    private organizationModuleService: OrganizationModuleService,
    private organizationInvitationService: OrganizationInvitationService,
    private platformAdminActionService: PlatformAdminActionService
  ) {}

  /** Offre un abonnement (facturation mensuelle, remise de 100 %, sans carte). */
  async offer(
    organizationId: number,
    input: AdminSubscriptionOfferInput,
    actor: PlatformAdminActor
  ): Promise<void> {
    const months = this.#months(input.duration)

    // Transaction à part : la synchro, comme le webhook, retrouve
    // l'organisation par son client Stripe, qui doit donc être validé avant.
    await db.transaction(async (trx) => {
      const organization = await this.#lockOrganization(organizationId, trx)
      await this.#assertCanOffer(organization.id, trx)
      if (organization.stripeCustomerId) return
      const email = await this.#contactEmail(organization.id, trx)
      await this.#stripe(organization.id, () =>
        this.stripeService.getOrCreateCustomer(organization, email)
      )
    })

    await db.transaction(async (trx) => {
      const organization = await this.#lockOrganization(organizationId, trx)
      const previous = await this.#assertCanOffer(organization.id, trx)

      const stripeSub = await this.#stripe(organization.id, async () => {
        const priceId = this.stripeService.priceIdFor(input.planTier, 'month')
        const couponId = await this.stripeService.ensureOfferCoupon(months)
        return this.stripeService.createOfferedSubscription({
          customerId: String(organization.stripeCustomerId),
          priceId,
          couponId,
          organizationId: organization.id,
          idempotencyKey: [
            'offer-subscription',
            organization.id,
            previous?.stripeSubscriptionId ?? 'none',
            priceId,
            couponId,
          ].join(':'),
        })
      })

      const synced = await this.#sync(organization.id, stripeSub, trx)
      await this.#record(
        actor,
        organization.id,
        'organizationSubscriptionOffered',
        {
          before: organization.plan,
          after: input.planTier,
          offeredMonths: months,
          ...this.#expiry(synced),
        },
        trx
      )
    })
    this.#log('subscription offered', organizationId, actor, { ...input })
  }

  /**
   * Change le plan de l'abonnement en cours, payant ou offert, sans prorata.
   * L'intervalle et les remises sont conservés. Vers Entreprise, les modules
   * et add-ons facturés sortent de l'abonnement : le plan les inclut.
   */
  async changePlan(
    organizationId: number,
    input: AdminPlanChangeInput,
    actor: PlatformAdminActor
  ): Promise<void> {
    await db.transaction(async (trx) => {
      const organization = await this.#lockOrganization(organizationId, trx)
      const subscription = await this.#liveSubscription(organization.id, trx)
      if (subscription.planTier === input.planTier) throw new AdminSubscriptionSamePlanError()

      const updated = await this.#stripe(organization.id, async () => {
        const priceId = this.stripeService.priceIdFor(input.planTier, subscription.billingInterval)
        const current = await this.stripeService.retrieveSubscription(
          subscription.stripeSubscriptionId
        )
        const extras = current.items.data.filter((item) => this.#isExtra(item.price.id))
        const tierItem = current.items.data.find((item) => !this.#isExtra(item.price.id))
        if (!tierItem) throw new AdminSubscriptionNotFoundError()
        return this.stripeService.changeSubscriptionPlan({
          subscriptionId: current.id,
          tierItemId: tierItem.id,
          priceId,
          removedItemIds: input.planTier === 'enterprise' ? extras.map((item) => item.id) : [],
        })
      })

      await this.#sync(organization.id, updated, trx)
      await this.#record(
        actor,
        organization.id,
        'organizationPlanChanged',
        { before: subscription.planTier, after: input.planTier },
        trx
      )
    })
    this.#log('plan changed', organizationId, actor, { ...input })
  }

  /**
   * Offre des mois sur l'abonnement en cours : remise de 100 % à partir
   * d'aujourd'hui, sur tout l'abonnement. Elle remplace une offre déjà en
   * place ; une autre remise du client est gardée et reprend ensuite.
   */
  async grantFreePeriod(
    organizationId: number,
    input: AdminFreePeriodInput,
    actor: PlatformAdminActor
  ): Promise<void> {
    const months = this.#months(input.duration)
    await db.transaction(async (trx) => {
      const organization = await this.#lockOrganization(organizationId, trx)
      const subscription = await this.#liveSubscription(organization.id, trx)
      if (subscription.status === 'past_due') throw new AdminFreePeriodPastDueError()
      if (subscription.cancelAtPeriodEnd) throw new AdminFreePeriodCancelingError()
      if (subscription.billingInterval === 'year' && months !== null) {
        throw new AdminFreePeriodAnnualError()
      }

      const updated = await this.#stripe(organization.id, async () => {
        const couponId = await this.stripeService.ensureOfferCoupon(months)
        const current = await this.stripeService.retrieveSubscription(
          subscription.stripeSubscriptionId
        )
        return this.stripeService.applySubscriptionCoupon({
          subscriptionId: current.id,
          couponId,
          keptDiscountIds: this.#otherDiscountIds(current),
        })
      })

      const synced = await this.#sync(organization.id, updated, trx)
      await this.#record(
        actor,
        organization.id,
        'organizationFreePeriodGranted',
        {
          before: subscription.planTier,
          after: subscription.planTier,
          offeredMonths: months,
          ...this.#expiry(synced),
        },
        trx
      )
    })
    this.#log('free period granted', organizationId, actor, { ...input })
  }

  /**
   * Offre un module ou des unités d'add-on, ou les retire (`quantity = 0`),
   * sans Stripe. Un module souscrit n'est jamais touché : il est facturé.
   */
  async setGrantedModule(
    organizationId: number,
    input: AdminGrantedModuleInput,
    actor: PlatformAdminActor
  ): Promise<void> {
    const { module } = input
    // Un module booléen est présent ou absent : sa quantité vaut toujours 1.
    const quantity = isPlanModule(module) ? Math.min(input.quantity, 1) : input.quantity

    await db.transaction(async (trx) => {
      const organization = await this.#lockOrganization(organizationId, trx)
      if (quantity > 0 && organization.plan !== 'pro') throw new AdminModuleRequiresProError()

      const existing = await this.organizationModuleService.findRow(organization.id, module, trx)
      if (existing?.source === 'subscription') throw new AdminModuleSubscribedError()
      const before = existing?.quantity ?? 0
      if (before === quantity) throw new AdminModuleUnchangedError()

      const options = { source: 'granted' as const, client: trx }
      if (!isPlanModule(module)) {
        await this.organizationModuleService.setAddonQuantity(
          organization.id,
          module,
          quantity,
          options
        )
      } else if (quantity > 0) {
        await this.organizationModuleService.grantModule(organization.id, module, options)
      } else {
        await this.organizationModuleService.revokeModule(organization.id, module, options)
        // Entreprise inclut les modules : le client n'y perd rien.
        if (organization.plan !== 'enterprise') {
          trx.after('commit', () => OrganizationModuleDeactivated.dispatch(organization, module))
        }
      }

      await this.#record(
        actor,
        organization.id,
        quantity > 0 ? 'organizationModuleGranted' : 'organizationModuleRevoked',
        { before, after: quantity, module },
        trx
      )
    })
    this.#log('granted module set', organizationId, actor, { module, quantity })
  }

  /** `null` : sans limite. Le validateur n'admet que `ADMIN_OFFER_DURATIONS`. */
  #months(duration: string): number | null {
    return duration === ADMIN_OFFER_FOREVER ? null : Number(duration)
  }

  /** Item de module ou d'add-on, par opposition à l'item qui porte le plan. */
  #isExtra(priceId: string): boolean {
    return (
      this.stripeService.moduleForPriceId(priceId) !== null ||
      this.stripeService.addonForPriceId(priceId) !== null
    )
  }

  /** Remises à conserver : toutes, sauf une offre à 100 % que la nouvelle remplace. */
  #otherDiscountIds(stripeSub: Stripe.Subscription): string[] {
    return (stripeSub.discounts ?? []).flatMap((discount) => {
      if (typeof discount === 'string') return [discount]
      const { coupon } = discount.source
      const isOffer = coupon !== null && typeof coupon === 'object' && coupon.percent_off === 100
      return isOffer ? [] : [discount.id]
    })
  }

  #expiry(subscription: Subscription): { expiresAt?: string } {
    const expiresAt = subscription.discountEnd?.toISO()
    return expiresAt ? { expiresAt } : {}
  }

  /**
   * Applique l'abonnement rendu par Stripe, puis vérifie qu'il est bien en
   * base : la synchro ignore en silence ce qu'elle ne sait pas rattacher, et
   * l'admin ne doit pas lire « c'est fait » dans ce cas.
   */
  async #sync(
    organizationId: number,
    stripeSub: Stripe.Subscription,
    trx: TransactionClientContract
  ): Promise<Subscription> {
    await this.#stripe(organizationId, () =>
      this.subscriptionService.syncFromSubscriptionEvent(stripeSub, trx)
    )
    const synced = await this.#findSubscription(organizationId, trx)
    if (synced?.stripeSubscriptionId !== stripeSub.id || synced.status === 'incomplete') {
      logger.error(
        { organizationId, stripeSubscriptionId: stripeSub.id, status: stripeSub.status },
        'AdminOrganizationSubscriptionService: subscription not applied'
      )
      throw new AdminStripeRequestFailedError()
    }
    return synced
  }

  /** Traduit un échec de Stripe en erreur métier ; le détail part au logger. */
  async #stripe<T>(organizationId: number, work: () => Promise<T>): Promise<T> {
    try {
      return await work()
    } catch (error) {
      if (error instanceof StripeNotConfiguredError) throw new AdminStripeNotConfiguredError()
      if (error instanceof Stripe.errors.StripeError) {
        logger.error(
          { err: error, organizationId },
          'AdminOrganizationSubscriptionService: Stripe request failed'
        )
        throw new AdminStripeRequestFailedError()
      }
      throw error
    }
  }

  async #assertCanOffer(
    organizationId: number,
    trx: TransactionClientContract
  ): Promise<Subscription | null> {
    const subscription = await this.#findSubscription(organizationId, trx)
    const state = subscriptionState(subscription?.status ?? null)
    if (state === 'live') throw new AdminSubscriptionAlreadyLiveError()
    if (state === 'unsettled') throw new AdminSubscriptionUnsettledError()
    return subscription
  }

  async #liveSubscription(
    organizationId: number,
    trx: TransactionClientContract
  ): Promise<Subscription> {
    const subscription = await this.#findSubscription(organizationId, trx)
    if (!subscription || subscriptionState(subscription.status) !== 'live') {
      throw new AdminSubscriptionNotFoundError()
    }
    return subscription
  }

  async #findSubscription(
    organizationId: number,
    trx: TransactionClientContract
  ): Promise<Subscription | null> {
    return Subscription.query({ client: trx })
      .select(
        'id',
        'organizationId',
        'stripeSubscriptionId',
        'planTier',
        'status',
        'billingInterval',
        'cancelAtPeriodEnd',
        'discountEnd'
      )
      .where('organizationId', organizationId)
      .first()
  }

  /**
   * Adresse du client Stripe : le plus ancien admin de l'organisation, sinon
   * son responsable invité — on peut offrir un plan avant qu'il ne rejoigne.
   */
  async #contactEmail(organizationId: number, trx: TransactionClientContract): Promise<string> {
    const admin = await OrganizationMembership.query({ client: trx })
      .select('id', 'userId')
      .where('organizationId', organizationId)
      .where('role', 'admin')
      .whereHas('user', (user) => user.whereNull('anonymizedAt'))
      .preload('user', (user) => user.select('id', 'email'))
      .orderBy('createdAt', 'asc')
      .orderBy('id', 'asc')
      .first()
    if (admin) return admin.user.email

    const invitation = await this.organizationInvitationService.latestPending(organizationId, trx)
    if (!invitation) throw new AdminSubscriptionNoContactError()
    return invitation.email
  }

  /** Voir `AdminOrganizationManagementService.#lockOrganization` : mêmes garde-fous. */
  async #lockOrganization(
    organizationId: number,
    trx: TransactionClientContract
  ): Promise<Organization> {
    if (!isPgIntegerId(organizationId)) throw new AdminOrganizationNotFoundError()
    const query = Organization.query({ client: trx })
      .select('id', 'name', 'plan', 'stripeCustomerId', 'deletionRequestedAt')
      .where('id', organizationId)
      .whereNot('slug', DEMO_ORG_SLUG)
    query.knexQuery.forNoKeyUpdate()
    const organization = await query.first()
    if (!organization) throw new AdminOrganizationNotFoundError()
    if (organization.deletionRequestedAt !== null) throw new AdminOrganizationPendingDeletionError()
    return organization
  }

  #record(
    actor: PlatformAdminActor,
    organizationId: number,
    action: PlatformAdminActionType,
    metadata: PlatformAdminActionMetadata,
    trx: TransactionClientContract
  ): Promise<void> {
    return this.platformAdminActionService.record(
      actor,
      {
        action,
        targetType: 'organization',
        targetId: String(organizationId),
        organizationId,
        metadata,
      },
      trx
    )
  }

  #log(
    event: string,
    organizationId: number,
    actor: PlatformAdminActor,
    details: Record<string, unknown>
  ): void {
    logger.info(
      { organizationId, adminUserId: actor.userId, ...details },
      `AdminOrganizationSubscriptionService: ${event}`
    )
  }
}

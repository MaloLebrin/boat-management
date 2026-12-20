import AdminSubscriptionService from '#services/admin_subscription_service'
import {
  ADMIN_FREE_PERIOD_WATCH_DAYS,
  ADMIN_STRIPE_WEBHOOK_STALE_HOURS,
  ADMIN_STRIPE_WEBHOOK_WINDOW_DAYS,
} from '#shared/constants/admin'
import type { AdminSubscriptionsIndexProps } from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'

/**
 * Back-office plateforme : abonnements, en lecture seule (#1155). Monté
 * derrière `middleware.platformAdmin()` — 404 pour tout autre visiteur. Les
 * chiffres viennent des tables synchronisées par le webhook Stripe, sans
 * appel à l'API Stripe.
 */
@inject()
export default class AdminSubscriptionsController {
  constructor(private adminSubscriptionService: AdminSubscriptionService) {}

  async index({ inertia, request }: HttpContext) {
    const filters = this.adminSubscriptionService.normalizeFilters(request.qs())
    const now = DateTime.now()
    const [overview, watchlists, webhook, subscriptions] = await Promise.all([
      this.adminSubscriptionService.overview(now),
      this.adminSubscriptionService.watchlists(now),
      this.adminSubscriptionService.webhookHealth(now),
      this.adminSubscriptionService.search(filters, now),
    ])
    const props: AdminSubscriptionsIndexProps = {
      overview,
      watchlists,
      webhook,
      subscriptions,
      filters,
      freePeriodWatchDays: ADMIN_FREE_PERIOD_WATCH_DAYS,
      webhookStaleHours: ADMIN_STRIPE_WEBHOOK_STALE_HOURS,
      webhookWindowDays: ADMIN_STRIPE_WEBHOOK_WINDOW_DAYS,
    }
    return inertia.render('admin/subscriptions/index', props)
  }
}

import { middleware } from '#start/kernel'
import router from '@adonisjs/core/services/router'

const NotificationsController = () => import('#controllers/notifications_controller')
const NotificationPreferencesController = () =>
  import('#controllers/notification_preferences_controller')
const LifecycleUnsubscribeController = () => import('#controllers/lifecycle_unsubscribe_controller')

router
  .group(() => {
    router.get('notifications', [NotificationsController, 'index']).as('notifications.index')
    router
      .patch('notifications/read-all', [NotificationsController, 'markAllAsRead'])
      .as('notifications.markAllAsRead')
    router
      .patch('notifications/:id/read', [NotificationsController, 'markAsRead'])
      .as('notifications.markAsRead')
    router
      .delete('notifications/:id', [NotificationsController, 'destroy'])
      .as('notifications.destroy')
  })
  .use(middleware.auth())

// Désinscription en un clic depuis le pied d'un e-mail (#888) : jeton signé
// (utilisateur, famille), pas de session — le destinataire peut lire ses
// e-mails sans être connecté.
router
  .get('notifications/unsubscribe/:token', [
    NotificationPreferencesController,
    'confirmUnsubscribe',
  ])
  .as('notifications.unsubscribe')
router
  .post('notifications/unsubscribe/:token', [NotificationPreferencesController, 'unsubscribe'])
  .as('notifications.unsubscribe.confirm')

// Désinscription des conseils et relances (#1318) : jeton signé, sans session.
// Le POST est aussi envoyé par les messageries (`List-Unsubscribe-Post`) : son
// motif est exempté de CSRF dans `config/shield.ts`.
router
  .get('emails/lifecycle/unsubscribe/:token', [LifecycleUnsubscribeController, 'show'])
  .as('emails.lifecycle.unsubscribe')
router
  .post('emails/lifecycle/unsubscribe/:token', [LifecycleUnsubscribeController, 'store'])
  .as('emails.lifecycle.unsubscribe.confirm')

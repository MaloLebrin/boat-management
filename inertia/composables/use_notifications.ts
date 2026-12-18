import { computed, onMounted, ref, watch } from 'vue'
import type { NotificationForFront } from '#shared/types/notification'
import { useSharedProps } from '~/composables/use_shared_props'
import { createClientSingleton } from '~/utils/client_singleton'

/**
 * Singleton côté navigateur — il survit aux navigations Inertia. Pendant le
 * rendu serveur, chaque appel reçoit un état neuf : le module y est partagé
 * entre toutes les requêtes (#1074).
 */
const useNotificationsState = createClientSingleton(() => ({
  storedUnreadCount: ref(0),
  storedRecent: ref<NotificationForFront[]>([]),
}))

let subscribedUserId: number | null = null
let isSubscribing = false
let activeSubscription: { delete(): Promise<void> } | null = null

/**
 * Exception CSRF documentée dans CLAUDE.md (#1073) : les requêtes d'abonnement
 * Transmit ne sont pas des visites Inertia, le jeton est donc posé ici.
 */
function addCsrfHeader(init: RequestInit): void {
  const token = document.cookie
    .split('; ')
    .find((c) => c.startsWith('XSRF-TOKEN='))
    ?.split('=')[1]
  if (!token) return
  init.headers = {
    ...(init.headers as Record<string, string>),
    'X-XSRF-TOKEN': decodeURIComponent(token),
  }
}

async function resetSubscription(): Promise<void> {
  if (activeSubscription) {
    try {
      await activeSubscription.delete()
    } catch {}
    activeSubscription = null
  }
  subscribedUserId = null
  isSubscribing = false
}

export function useNotifications() {
  const shared = useSharedProps()
  const { storedUnreadCount, storedRecent } = useNotificationsState()

  const sharedProps = computed(
    () => shared.value.notifications ?? { unreadCount: 0, recent: [] as NotificationForFront[] }
  )

  // Keep reactive state in sync with Inertia shared props on page navigations
  watch(
    sharedProps,
    (val) => {
      storedUnreadCount.value = val.unreadCount
      storedRecent.value = val.recent
    },
    { immediate: true }
  )

  // Reset subscription when user changes (logout + login without full page reload)
  watch(
    () => shared.value.user,
    async (newUser, oldUser) => {
      if (newUser?.id !== oldUser?.id) {
        await resetSubscription()
        if (!newUser?.id) {
          storedUnreadCount.value = 0
          storedRecent.value = []
        }
      }
    }
  )

  onMounted(async () => {
    // Sous automation (Playwright), ne pas ouvrir de flux SSE persistant : une
    // connexion EventSource ouverte empêche `networkidle` de se stabiliser et
    // fait expirer les tests e2e. Le badge reste alimenté par les shared props.
    if (typeof navigator !== 'undefined' && navigator.webdriver) return

    // Impersonation en lecture seule (#1141) : pas d'abonnement temps réel au
    // nom du compte — le `POST` d'abonnement serait de toute façon refusé.
    if (shared.value.impersonation) return

    const user = shared.value.user
    if (!user?.id || subscribedUserId === user.id || isSubscribing) return

    isSubscribing = true
    subscribedUserId = user.id

    try {
      const { Transmit } = await import('@adonisjs/transmit-client')
      const transmitClient = new Transmit({
        baseUrl: window.location.origin,
        beforeSubscribe: addCsrfHeader,
        beforeUnsubscribe: addCsrfHeader,
      })

      const subscription = transmitClient.subscription(`notifications/${user.id}`)
      await subscription.create()
      activeSubscription = subscription as { delete(): Promise<void> }

      subscription.onMessage<{ notification: NotificationForFront }>((data) => {
        storedUnreadCount.value++
        storedRecent.value = [data.notification, ...storedRecent.value].slice(0, 5)
      })
    } catch {
      subscribedUserId = null
    } finally {
      isSubscribing = false
    }
  })

  return {
    unreadCount: computed(() => storedUnreadCount.value),
    recentNotifications: computed<NotificationForFront[]>(() => storedRecent.value),
    hasUnread: computed(() => storedUnreadCount.value > 0),
  }
}

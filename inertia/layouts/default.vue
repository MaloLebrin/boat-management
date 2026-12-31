<script setup lang="ts">
import { isSafeInternalPath } from '#shared/helpers/safe_path'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { router, usePage } from '@inertiajs/vue3'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Toaster } from 'vue-sonner'
import brandIconUrl from '~/assets/brand/fleetai_compass.svg'
import AsideMenu from '~/components/layout/AsideMenu.vue'
import AssistantPanel from '~/components/assistant/AssistantPanel.vue'
import AnnouncementBanner from '~/components/layout/AnnouncementBanner.vue'
import DemoSessionBanner from '~/components/layout/DemoSessionBanner.vue'
import EmailVerificationBanner from '~/components/layout/EmailVerificationBanner.vue'
import ImpersonationBanner from '~/components/layout/ImpersonationBanner.vue'
import OrganizationDeletionBanner from '~/components/layout/OrganizationDeletionBanner.vue'
import MobileBottomNav from '~/components/layout/MobileBottomNav.vue'
import MobileSidebarDrawer from '~/components/layout/MobileSidebarDrawer.vue'
import NotificationBell from '~/components/layout/NotificationBell.vue'
import { useAppBrand } from '~/composables/use_app_brand'
import { useAssistantOffline } from '~/composables/use_assistant_offline'
import { useAssistantPanel } from '~/composables/use_assistant_panel'
import { useConnectivity } from '~/composables/use_connectivity'
import { usePageTransitionKey } from '~/composables/use_page_transition_key'
import { usePermissions } from '~/composables/use_permissions'
import ConflictResolutionModal from '~/components/ConflictResolutionModal.vue'
import OfflinePendingQueue from '~/components/OfflinePendingQueue.vue'
import PushOptInCard from '~/components/pwa/PushOptInCard.vue'
import { useFlashToasts } from '~/composables/use_flash_toasts'
import { cancelScheduledRetry, useOfflineQueue } from '~/composables/use_offline_queue'
import { usePwaUpdate } from '~/composables/use_pwa_update'
import { useT } from '~/composables/use_t'

const page = usePage<Data.SharedProps>()
/** Pas de remontage sur une visite partielle (#571). */
const pageKey = usePageTransitionKey()
const isSidebarOpen = ref(false)

const { t } = useT()
const { appName, logoUrl } = useAppBrand()
const { state: connectivity, reachableCount } = useConnectivity()
const { isOpen: isAssistantOpen } = useAssistantPanel()
const { isBoatOwner } = usePermissions()
const {
  drainQueue,
  conflicts,
  resolveConflict,
  resolveAllConflicts,
  pendingCount,
  suspendedReason,
  isSyncing,
} = useOfflineQueue()
const { drainPendingQuestions } = useAssistantOffline()
const { dismissAll: dismissToasts } = useFlashToasts()
usePwaUpdate()

// Le drain ne part qu'après une probe `/up` réussie (#953) : l'événement
// `online` brut se déclenche dès que le Wi-Fi de bord est associé, WAN mort ou
// non. Chaque probe réussie relance une file non vide (y compris au chargement).
watch(reachableCount, () => {
  // Impersonation en lecture seule (#1141) : rien n'est rejoué au nom du compte.
  if (page.props.impersonation) return
  if (pendingCount.value > 0) drainQueue()
  else drainPendingQuestions()
})
// Questions posées au copilote hors-ligne (#971) : elles partent après la file
// de saisies, jamais en même temps — une visite Inertia annule celle en cours.
watch(isSyncing, (syncing) => {
  if (!syncing) drainPendingQuestions()
})
// Hors-ligne ou dégradé, une relance différée (#950) échouerait à coup sûr : la
// prochaine probe réussie relancera le drain.
watch(connectivity, (state) => {
  if (state !== 'online') cancelScheduledRetry()
})

const connectivityBanner = computed(() => {
  if (connectivity.value === 'offline') return t('common.offline.banner')
  if (connectivity.value === 'degraded') return t('common.offline.degradedBanner')
  return null
})

// Session expirée pendant la traversée (#950) : la file s'est mise en pause et
// l'utilisateur est passé par /login (layout `auth`, celui-ci démonté). Au
// remontage, `user` est de retour : on reprend sans attendre un événement
// réseau. L'état de la file est module-level, il survit à la navigation Inertia.
function resumeQueueIfSuspended() {
  if (page.props.impersonation) return
  if (page.props.user && suspendedReason.value === 'auth' && pendingCount.value > 0) {
    drainQueue()
  }
}
watch(() => Boolean(page.props.user), resumeQueueIfSuspended)

function closeSidebar() {
  isSidebarOpen.value = false
}

function openSidebar() {
  isSidebarOpen.value = true
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    closeSidebar()
  }
}

watch(
  () => page.url,
  () => {
    dismissToasts()
    closeSidebar()
  }
)

watch(
  () => isSidebarOpen.value,
  (open) => {
    if (open) {
      window.addEventListener('keydown', onKeydown)
      return
    }
    window.removeEventListener('keydown', onKeydown)
  }
)

// Clic sur une notification push : le SW poste { type: 'push:navigate', url }
// à la fenêtre focusée — navigation Inertia, pas de rechargement complet (#498)
function onSwMessage(event: MessageEvent) {
  const data = event.data as { type?: string; url?: string } | null
  // `typeof === 'string'` ne dit rien de la forme : on ne navigue que vers un
  // chemin interne (#780).
  if (data?.type === 'push:navigate' && isSafeInternalPath(data.url)) {
    router.visit(data.url)
  }
}

onMounted(() => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', onSwMessage)
  }
  resumeQueueIfSuspended()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.removeEventListener('message', onSwMessage)
  }
})
</script>

<template>
  <!-- h-dvh (pas h-screen) : sur iOS Safari, 100vh ignore la barre d'URL
       dynamique et le bas de page devient inaccessible avec overflow-hidden (#484) -->
  <div class="h-dvh overflow-hidden flex bg-navy-900">
    <!-- Lien d'évitement (#861) : premier arrêt de Tab, il saute la sidebar et
         l'en-tête. Une ancre de fragment, pas une navigation : <Link> n'a rien
         à faire ici. `tabindex="-1"` sur <main> y déplace réellement le focus. -->
    <a
      href="#main"
      class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-60 focus:rounded-(--radius-card) focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-on-brand focus:shadow-(--shadow-lg)"
    >
      {{ t('common.skipToContent') }}
    </a>

    <!-- Desktop Sidebar (always visible on lg+) -->
    <AsideMenu :user="page.props.user" />

    <!-- Main content area -->
    <div class="flex-1 flex flex-col overflow-hidden">
      <!-- Mobile header bar (hamburger + logo) - only on small screens -->
      <!-- pt = safe-area + py-3 : avec viewport-fit=cover le contenu passe sous
           l'encoche, le header doit dégager la safe area (#484) -->
      <header
        class="lg:hidden flex items-center justify-between px-4 py-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] bg-navy-900 border-b border-navy-700"
      >
        <Link href="/dashboard" class="flex min-w-0 items-center gap-3">
          <img
            :src="logoUrl ?? brandIconUrl"
            :alt="appName"
            class="h-9 w-9 shrink-0 rounded-lg object-contain shadow-md"
          />
          <span class="truncate font-display text-sm font-semibold text-white">{{ appName }}</span>
        </Link>
        <div class="flex items-center gap-1">
          <NotificationBell tone="onDark" />
          <!-- 44 px : seul accès à la navigation sur mobile (#494) -->
          <button
            type="button"
            class="inline-flex items-center justify-center w-11 h-11 rounded-lg text-navy-100 hover:bg-navy-700 hover:text-white transition-colors"
            aria-controls="auth-sidebar-drawer"
            :aria-expanded="isSidebarOpen ? 'true' : 'false'"
            @click="openSidebar"
          >
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
            <span class="sr-only">{{ t('nav.menu') }}</span>
          </button>
        </div>
      </header>

      <!-- Impersonation en lecture seule par un admin plateforme (#1141) -->
      <ImpersonationBanner />

      <!-- Annonce plateforme : maintenance prévue, nouveauté (#1364) -->
      <AnnouncementBanner />

      <!-- Demo session countdown (demo users only) -->
      <DemoSessionBanner />

      <!-- Rappel de vérification d'adresse (#768) -->
      <EmailVerificationBanner />

      <!-- Suppression programmée de l'organisation (#886) -->
      <OrganizationDeletionBanner />

      <!-- Connectivité : hors-ligne ou réseau dégradé (#953) -->
      <div
        v-if="connectivityBanner"
        class="bg-amber-600 text-white text-sm font-medium text-center py-1.5 px-4 shrink-0"
      >
        {{ connectivityBanner }}
      </div>

      <!-- Scrollable content area -->
      <main id="main" tabindex="-1" class="flex-1 overflow-y-auto bg-cream outline-none">
        <OfflinePendingQueue />
        <PushOptInCard v-if="!page.props.impersonation" />
        <Transition name="page" mode="out-in">
          <div :key="pageKey">
            <slot />
          </div>
        </Transition>
      </main>

      <!-- Bottom tab bar (mobile only, hors du main scrollable) -->
      <MobileBottomNav />
    </div>

    <!-- Copilote FleetAi : rail droit sur desktop, drawer sur mobile -->
    <AssistantPanel v-if="page.props.user && !isBoatOwner && isAssistantOpen" />

    <!-- Mobile sidebar drawer -->
    <MobileSidebarDrawer :open="isSidebarOpen" :user="page.props.user" @close="closeSidebar" />

    <Toaster
      position="top-center"
      rich-colors
      close-button
      :container-aria-label="t('common.toasts.region')"
      :toast-options="{ closeButtonAriaLabel: t('common.toasts.close') }"
    />

    <ConflictResolutionModal
      v-if="conflicts.length > 0"
      :conflicts="conflicts"
      @resolve="resolveConflict"
      @resolve-all="resolveAllConflicts"
    />
  </div>
</template>

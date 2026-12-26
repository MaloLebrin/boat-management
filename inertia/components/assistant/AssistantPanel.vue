<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { router, usePage } from '@inertiajs/vue3'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AssistantComposer from '~/components/assistant/AssistantComposer.vue'
import AssistantOfflinePane from '~/components/assistant/AssistantOfflinePane.vue'
import AssistantPlanEnded from '~/components/assistant/AssistantPlanEnded.vue'
import AssistantThread from '~/components/assistant/AssistantThread.vue'
import AssistantUpsell from '~/components/assistant/AssistantUpsell.vue'
import { useAppBrand } from '~/composables/use_app_brand'
import { useAssistantOffline } from '~/composables/use_assistant_offline'
import { useAssistantPanel } from '~/composables/use_assistant_panel'
import { useNumberFormat } from '~/composables/use_number_format'
import { useT } from '~/composables/use_t'
import { tzOffsetMinutes } from '~/utils/local_datetime'
import {
  ASSISTANT_AI_USAGE_WARNING_RATIO,
  ASSISTANT_MAX_USER_MESSAGES,
  ASSISTANT_PAGE_URL_MAX_LENGTH,
} from '#shared/types/assistant'

/**
 * Panneau du copilote FleetAi — rail droit sur desktop, drawer plein écran sur
 * mobile (même nœud, styles responsive). Surface navy permanente : exception
 * documentée dans CLAUDE.md, comme la sidebar et `DashboardAiPanel`.
 */
const { t } = useT()
const { appName } = useAppBrand()
const { formatNumber } = useNumberFormat()
const { conversation, aiUsage, starters, canUseAI, isAwaitingLoad, close, ensureLoaded } =
  useAssistantPanel()
// Sans réseau, l'aide produit locale répond — plan Starter compris (#971).
const { isOffline } = useAssistantOffline()

/**
 * Pied de consommation (#642) : la paire { used, limit } du mois, discrète en
 * temps normal, avertissement avec lien facturation au-delà de 80 %. `limit`
 * null = illimité (Entreprise ou BYOK) : rien à afficher.
 */
const usageLine = computed(() => {
  if (aiUsage.value === null || aiUsage.value.limit === null) return null
  return t('assistant.usage.line', {
    used: formatNumber(aiUsage.value.used),
    limit: formatNumber(aiUsage.value.limit),
  })
})

const usageWarning = computed(() => {
  if (aiUsage.value === null || aiUsage.value.limit === null) return false
  return aiUsage.value.used >= aiUsage.value.limit * ASSISTANT_AI_USAGE_WARNING_RATIO
})

const processing = ref(false)
/** Distinct de `processing`, qui affiche « réflexion en cours » dans le fil. */
const archiving = ref(false)
/** Message affiché en optimiste pendant l'appel Mistral synchrone. */
const pendingMessage = ref<string | null>(null)

const maxMessagesReached = computed(
  () =>
    conversation.value !== null &&
    conversation.value.userMessagesCount >= ASSISTANT_MAX_USER_MESSAGES
)

const composerDisabled = computed(
  () => processing.value || archiving.value || conversation.value?.pendingAction != null
)

const showComposer = computed(() => !maxMessagesReached.value)

const page = usePage()

function submit(message: string) {
  const url = conversation.value
    ? `/assistant/conversations/${conversation.value.token}/messages`
    : '/assistant/conversations'

  pendingMessage.value = message
  router.post(
    url,
    // `pageUrl` : la page depuis laquelle l'utilisateur écrit — le serveur la
    // résout en contexte de prompt (« ce bateau »), jamais stockée.
    // `tzOffsetMinutes` : la confirmation d'action n'envoie aucun payload, donc
    // l'offset part avec le message et suit la proposition jusqu'à l'exécution.
    {
      message,
      pageUrl: page.url.slice(0, ASSISTANT_PAGE_URL_MAX_LENGTH),
      tzOffsetMinutes: tzOffsetMinutes(),
    },
    {
      preserveScroll: true,
      preserveState: true,
      only: ['assistantConversation', 'errors', 'flash'],
      onStart: () => {
        processing.value = true
      },
      onFinish: () => {
        processing.value = false
        pendingMessage.value = null
      },
    }
  )
}

/** « Nouvelle conversation », ou simple archivage quand le plan n'a plus l'IA. */
function archiveConversation() {
  if (conversation.value === null || processing.value || archiving.value) return
  router.post(
    `/assistant/conversations/${conversation.value.token}/archive`,
    {},
    {
      preserveScroll: true,
      preserveState: true,
      only: ['assistantConversation', 'errors', 'flash'],
      onStart: () => {
        archiving.value = true
      },
      onFinish: () => {
        archiving.value = false
      },
    }
  )
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  ensureLoaded()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <!-- Backdrop mobile : le panneau se comporte en drawer sous lg -->
  <button
    type="button"
    class="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
    :aria-label="t('assistant.close')"
    @click="close"
  />
  <aside
    role="dialog"
    aria-modal="false"
    :aria-label="t('assistant.subtitle')"
    class="fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-md flex-col bg-navy-900 text-white shadow-2xl lg:static lg:z-auto lg:h-full lg:w-96 lg:max-w-none lg:shrink-0 lg:border-l lg:border-navy-700 lg:shadow-none"
  >
    <!-- Header -->
    <div
      class="shrink-0 border-b border-navy-700 px-4 py-4 pt-[calc(env(safe-area-inset-top)+1rem)] lg:pt-4"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="text-lilac-300" aria-hidden="true">&#10022;</span>
          <div class="leading-tight">
            <p class="font-display text-sm font-semibold text-white">
              Fleet<em class="text-coral-500">Ai</em>
            </p>
            <p class="text-xs text-navy-300">{{ t('assistant.subtitle') }}</p>
          </div>
        </div>
        <div class="flex items-center gap-1">
          <button
            v-if="conversation !== null && canUseAI"
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-lg text-navy-100 transition-colors hover:bg-navy-700 hover:text-white"
            :aria-label="t('assistant.newConversation')"
            :title="t('assistant.newConversation')"
            :disabled="processing || archiving"
            @click="archiveConversation"
          >
            <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M12 4v16m8-8H4"
              />
            </svg>
          </button>
          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-lg text-navy-100 transition-colors hover:bg-navy-700 hover:text-white"
            :aria-label="t('assistant.close')"
            @click="close"
          >
            <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>

    <AssistantOfflinePane v-if="isOffline" />

    <!-- Plan sans IA, fil pas encore reçu : ni upsell ni fil, pour ne pas clignoter -->
    <div v-else-if="!canUseAI && isAwaitingLoad" class="flex-1" aria-busy="true" />

    <!-- Plan sans IA : upsell, pas de chat -->
    <AssistantUpsell v-else-if="!canUseAI && conversation === null" />

    <!-- Plan rétrogradé avec un fil ouvert : lecture, refus et archivage (#1195) -->
    <template v-else-if="!canUseAI">
      <AssistantThread :conversation="conversation" :pending-message="null" :processing="false" />
      <AssistantPlanEnded
        :has-pending-action="conversation?.pendingAction != null"
        :archiving="archiving"
        @archive="archiveConversation"
      />
    </template>

    <template v-else>
      <AssistantThread
        :conversation="conversation"
        :pending-message="pendingMessage"
        :processing="processing"
        :starters="starters"
        @starter="submit"
      />

      <div
        class="shrink-0 border-t border-navy-700 px-4 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] lg:pb-3"
      >
        <p v-if="maxMessagesReached" class="mb-2 text-xs text-navy-300">
          {{ t('assistant.maxMessages') }}
        </p>
        <AssistantComposer
          v-if="showComposer"
          :mode="conversation === null ? 'start' : 'reply'"
          :processing="processing"
          :disabled="composerDisabled"
          @submit="submit"
        />
        <!-- Consommation IA du mois (#642) -->
        <p
          v-if="usageLine"
          :class="[
            'mt-2 text-[11px] leading-snug',
            usageWarning ? 'text-amber-400' : 'text-navy-400',
          ]"
        >
          {{ usageLine }}
          <Link
            v-if="usageWarning"
            href="/settings/billing"
            class="font-medium text-lilac-300 hover:underline"
          >
            {{ t('assistant.usage.manage') }}
          </Link>
        </p>
        <p class="mt-2 text-[11px] leading-snug text-navy-400">
          {{ t('assistant.disclaimer', { appName }) }}
        </p>
      </div>
    </template>
  </aside>
</template>

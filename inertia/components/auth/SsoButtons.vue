<script setup lang="ts">
import BaseButton from '~/components/base/BaseButton.vue'
import { useT } from '~/composables/use_t'
import type { SsoProvider } from '#shared/types/sso'

/**
 * Boutons « Continuer avec Google / Microsoft » de `/login` (#874).
 *
 * `external-href` : la route répond par un 302 vers le fournisseur d'identité
 * (autre origine) — une visite Inertia ne peut pas suivre cette redirection,
 * il faut une vraie navigation du navigateur.
 */
defineProps<{ providers: SsoProvider[] }>()

const { t } = useT()
</script>

<template>
  <div v-if="providers.length > 0" data-testid="sso-buttons">
    <div class="my-6 flex items-center gap-3 text-xs text-fg-subtle">
      <span class="h-px flex-1 bg-border" aria-hidden="true" />
      {{ t('auth.login.sso.divider') }}
      <span class="h-px flex-1 bg-border" aria-hidden="true" />
    </div>
    <div class="flex flex-col gap-2.5">
      <BaseButton
        v-for="provider in providers"
        :key="provider"
        :href="`/auth/sso/${provider}/redirect`"
        external-href
        variant="secondary"
        size="lg"
        class="w-full"
        :data-testid="`sso-${provider}`"
      >
        {{ t(`auth.login.sso.${provider}`) }}
      </BaseButton>
    </div>
    <p class="mt-3 text-center text-xs text-fg-muted">{{ t('auth.login.sso.hint') }}</p>
  </div>
</template>

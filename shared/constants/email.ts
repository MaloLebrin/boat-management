import type { AppLocale } from '#shared/helpers/locale_path'
import type { InactivityStep, LifecycleWindow, OnboardingStep } from '#shared/types/email'

/** Langues d'un e-mail bilingue, dans l'ordre d'affichage : le français d'abord. */
export const SUPPORTED_EMAIL_LOCALES: readonly AppLocale[] = ['fr', 'en']

/**
 * Conseils et relances (#1318). Chaque étape a sa fenêtre, en jours civils
 * (`until` exclu) : un cron manqué se rattrape le lendemain, et un ancien
 * compte n'entre dans aucune. L'inscription s'arrête au jour 14, où commence
 * l'inactivité : la dernière activité ne précède jamais l'inscription, un
 * compte n'est donc jamais dans les deux séries.
 */
export const ONBOARDING_WINDOWS: readonly LifecycleWindow<OnboardingStep>[] = [
  { step: 'd1', from: 1, until: 3 },
  { step: 'd3', from: 3, until: 7 },
  { step: 'd7', from: 7, until: 14 },
]

export const INACTIVITY_WINDOWS: readonly LifecycleWindow<InactivityStep>[] = [
  { step: 'd14', from: 14, until: 30 },
  { step: 'd30', from: 30, until: 60 },
  { step: 'd60', from: 60, until: 90 },
]

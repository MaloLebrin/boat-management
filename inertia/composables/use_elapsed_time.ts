import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

/** Deux passages par minute : l'affichage n'a jamais plus de 30 s de retard. */
const REFRESH_MS = 30_000

export interface ElapsedTime {
  days: number
  hours: number
  minutes: number
}

/**
 * Temps écoulé depuis `since`, rafraîchi tant que le composant est monté (#1193).
 *
 * `null` au rendu serveur et au premier rendu client : l'horloge n'est lue
 * qu'après le montage, sinon l'hydratation diverge dès que la minute change.
 * `null` aussi pour une date à venir. Le libellé reste à l'appelant, via `t()`.
 */
export function useElapsedTime(since: () => string) {
  const now = ref<number | null>(null)
  let timer: ReturnType<typeof setInterval> | null = null

  function tick() {
    now.value = Date.now()
  }

  onMounted(() => {
    tick()
    timer = setInterval(tick, REFRESH_MS)
  })

  onBeforeUnmount(() => {
    if (timer !== null) clearInterval(timer)
  })

  return computed<ElapsedTime | null>(() => {
    if (now.value === null) return null
    const elapsedMs = now.value - new Date(since()).getTime()
    if (elapsedMs < 0) return null
    const totalMinutes = Math.floor(elapsedMs / 60_000)
    return {
      days: Math.floor(totalMinutes / 1440),
      hours: Math.floor((totalMinutes % 1440) / 60),
      minutes: totalMinutes % 60,
    }
  })
}

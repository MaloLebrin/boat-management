import { onMounted, ref } from 'vue'
import { ANNOUNCEMENTS_DISMISSED_MAX } from '#shared/constants/announcement'

const STORAGE_KEY = 'fleetai:dismissed-announcements'

/** Lecture protégée : stockage absent, bloqué ou corrompu → rien de fermé. */
function readDismissed(): string[] {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(data) ? data.filter((key): key is string => typeof key === 'string') : []
  } catch {
    return []
  }
}

/**
 * Annonces fermées par l'utilisateur, retenues par le navigateur (#1364). Lues
 * au montage et non au `setup` : le premier rendu client doit égaler le HTML du
 * serveur, qui ne connaît pas ce stockage.
 */
export function useDismissedAnnouncements() {
  const dismissed = ref<string[]>([])

  onMounted(() => {
    dismissed.value = readDismissed()
  })

  function dismiss(key: string) {
    // Relu avant d'écrire : un autre onglet a pu fermer une autre annonce.
    const keys = new Set([...readDismissed(), ...dismissed.value, key])
    dismissed.value = [...keys].slice(-ANNOUNCEMENTS_DISMISSED_MAX)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dismissed.value))
    } catch {
      // Stockage indisponible : l'annonce reste fermée jusqu'au rechargement.
    }
  }

  return { dismissed, dismiss }
}

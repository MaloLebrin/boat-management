import { router } from '@inertiajs/vue3'
import { ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { toast } from 'vue-sonner'
import { useNetworkStatus } from '~/composables/use_network_status'
import { useOfflinePhotos } from '~/composables/use_offline_photos'
import { newTempId, useOfflineQueue } from '~/composables/use_offline_queue'
import { useT } from '~/composables/use_t'
import { CREATE_INCIDENT_ACTION, UPDATE_INCIDENT_ACTION } from '#shared/constants/offline_queue'
import { tzOffsetMinutes } from '~/utils/local_datetime'
import { sharedPropsOf } from '~/composables/use_shared_props'

/**
 * Charge utile acceptée par une visite Inertia. `@inertiajs/core` n'est pas une
 * dépendance directe : on dérive le type de la signature de `router.post`,
 * comme `use_offline_queue.ts`.
 */
type InertiaPayload = Extract<
  NonNullable<Parameters<typeof router.post>[1]>,
  Record<string, unknown>
>

/**
 * Page Inertia rendue après la création. Volontairement large : `Page<PageProps>`
 * ne serait pas assignable à une forme plus étroite, et on n'en lit que `flash`.
 */
interface SubmittedPage {
  props: Record<string, unknown>
}

/**
 * Ce que le flux attend du `useForm` de l'incident : de quoi poster et relire
 * la charge utile pour la file hors-ligne, rien de plus.
 */
interface IncidentForm {
  tzOffsetMinutes: number
  data(): InertiaPayload
  post(
    url: string,
    options: { preserveScroll: boolean; onSuccess: (page: SubmittedPage) => void }
  ): void
  put(url: string, options: { preserveScroll: boolean; onSuccess: () => void }): void
}

export interface IncidentPhotoFlowOptions {
  form: IncidentForm
  photos: Ref<File[]>
  boatId: MaybeRefOrGetter<number>
  actionUrl: MaybeRefOrGetter<string>
  isEditing: MaybeRefOrGetter<boolean>
  /**
   * `updatedAt` de l'incident édité (#970) : renvoyé en `_expectedUpdatedAt`
   * par le rejeu hors-ligne, il empêche d'écraser une édition faite à quai.
   */
  expectedUpdatedAt?: MaybeRefOrGetter<string | undefined>
  onDone: () => void
}

/**
 * Soumission d'un incident, photos comprises.
 *
 * Une photo est **obligatoire** à la déclaration, mais la création est un POST
 * JSON rejouable hors-ligne : on ne peut ni y glisser des `File` (la file
 * IndexedDB ne transporte que du `FormDataConvertible`, #621) ni basculer la
 * route en multipart (les six FK de cible repartiraient en chaînes vides).
 *
 * D'où deux temps : on crée l'incident, le contrôleur rend son id par le flash
 * `createdResourceId`, puis on envoie les photos sur `…/incidents/:id/photos`,
 * la route déjà validée et déjà plafonnée pour les lots.
 *
 * **Hors-ligne, la photo reste facultative** : mieux vaut un incident déclaré
 * sans photo sur un ponton qu'une saisie perdue. Celles qui sont prises
 * partent en file derrière l'incident (#969) : l'action photos dépend du
 * `tempId` de la création et rejoue sur `…/incidents/:id/photos` une fois l'id
 * réel flashé. Le verrou de clôture côté serveur réclamera la photo manquante.
 */
export function useIncidentPhotoFlow(options: IncidentPhotoFlowOptions) {
  const { t } = useT()
  const { isOnline } = useNetworkStatus()
  const { enqueue } = useOfflineQueue()
  const { queuePhotos } = useOfflinePhotos()

  const photoError = ref<string | null>(null)
  const isUploadingPhotos = ref(false)
  /**
   * Id de l'incident déjà créé dans cette session de formulaire. Il évite le
   * doublon : si l'envoi des photos échoue et que l'utilisateur resoumet, on
   * rejoue la seconde étape, jamais la première.
   */
  const createdIncidentId = ref<number | null>(null)

  function uploadPhotos(incidentId: number) {
    isUploadingPhotos.value = true
    router.post(
      `/boats/${toValue(options.boatId)}/incidents/${incidentId}/photos`,
      { files: options.photos.value },
      {
        forceFormData: true,
        preserveScroll: true,
        onError: () => toast.error(t('incidents.form.photoUploadFailed')),
        // `onFinish` et non `onSuccess` : l'incident existe déjà, laisser la
        // modale ouverte inviterait à le déclarer une seconde fois.
        onFinish: () => {
          isUploadingPhotos.value = false
          options.onDone()
        },
      }
    )
  }

  /**
   * Hors-ligne : l'incident, puis ses photos rattachées par jeton (#969). Une
   * édition ne porte pas de photos — elles se gèrent depuis la galerie.
   */
  async function queueOffline() {
    const isEditing = toValue(options.isEditing)
    const photos = isEditing ? [] : options.photos.value
    const tempId = photos.length > 0 ? newTempId() : undefined
    const url = toValue(options.actionUrl)
    const expectedUpdatedAt = toValue(options.expectedUpdatedAt)

    isUploadingPhotos.value = true
    try {
      await enqueue({
        type: isEditing ? UPDATE_INCIDENT_ACTION : CREATE_INCIDENT_ACTION,
        url,
        method: isEditing ? 'put' : 'post',
        // Verrou optimiste de l'édition (#970). Deux éditions hors-ligne du
        // même incident fusionnent (`dedupeKey`) : rejouées l'une après
        // l'autre, la seconde buterait sur le verrou posé par la première.
        payload:
          isEditing && expectedUpdatedAt
            ? { ...options.form.data(), _expectedUpdatedAt: expectedUpdatedAt }
            : options.form.data(),
        ...(isEditing ? { dedupeKey: `${UPDATE_INCIDENT_ACTION}:${url}` } : {}),
        ...(tempId ? { tempId } : {}),
      })
      if (tempId) {
        // Refus (quota, taille) : l'incident reste en file sans ses photos, le
        // toast l'a dit — la saisie principale n'est pas sacrifiée.
        await queuePhotos({
          url: `/boats/${toValue(options.boatId)}/incidents/${tempId}/photos`,
          files: photos,
          dependsOn: tempId,
        })
      }
    } finally {
      isUploadingPhotos.value = false
      options.onDone()
    }
  }

  function submit() {
    photoError.value = null

    // Relu à la soumission, pas à la construction : une saisie mise en file
    // part avec le fuseau dans lequel elle a été tapée et n'est jamais
    // recalculée au rejeu (#452, #489)
    options.form.tzOffsetMinutes = tzOffsetMinutes()

    if (!isOnline.value) {
      void queueOffline()
      return
    }

    if (toValue(options.isEditing)) {
      options.form.put(toValue(options.actionUrl), {
        preserveScroll: true,
        onSuccess: () => options.onDone(),
      })
      return
    }

    // Reprise après un envoi de photos raté : l'incident est déjà là.
    if (createdIncidentId.value !== null) {
      uploadPhotos(createdIncidentId.value)
      return
    }

    if (options.photos.value.length === 0) {
      photoError.value = t('incidents.form.photoRequired')
      return
    }

    options.form.post(toValue(options.actionUrl), {
      preserveScroll: true,
      onSuccess: (page: SubmittedPage) => {
        const flash = sharedPropsOf(page).flash
        const createdId =
          flash?.createdResourceType === CREATE_INCIDENT_ACTION ? flash?.createdResourceId : null

        // Flash perdu (session recyclée) : l'incident est créé, on ne peut
        // plus lui rattacher les photos. Le badge « photo manquante » et le
        // verrou de clôture prennent le relais.
        if (!createdId) {
          toast.error(t('incidents.form.photoUploadFailed'))
          options.onDone()
          return
        }

        createdIncidentId.value = Number(createdId)
        uploadPhotos(createdIncidentId.value)
      },
    })
  }

  return { submit, photoError, isUploadingPhotos, createdIncidentId }
}

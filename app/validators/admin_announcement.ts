import vine from '@vinejs/vine'
import { DateTime } from 'luxon'
import { ANNOUNCEMENT_MESSAGE_MAX_LENGTH } from '#shared/constants/announcement'
import { APP_TIME_ZONE } from '#shared/constants/time_zone'
import { ANNOUNCEMENT_AUDIENCES, ANNOUNCEMENT_KINDS } from '#shared/types/announcement'

/**
 * Annonces plateforme (#1364). Les dates sont saisies à l'heure de Paris, sans
 * décalage (`<input type="datetime-local">`) : le process tourne dans ce fuseau
 * (`start/time_zone.ts`), qui est donc celui dans lequel VineJS les lit.
 */
const LOCAL_MINUTE = 'YYYY-MM-DDTHH:mm'
const parisDateTime = () => vine.date({ formats: [LOCAL_MINUTE] })
const message = () => vine.string().trim().minLength(1).maxLength(ANNOUNCEMENT_MESSAGE_MAX_LENGTH)

const fields = () => ({
  kind: vine.enum(ANNOUNCEMENT_KINDS),
  audience: vine.enum(ANNOUNCEMENT_AUDIENCES),
  messageFr: message(),
  messageEn: message(),
  startsAt: parisDateTime(),
})

const endsAt = () => parisDateTime().afterField('startsAt', { compare: 'minute' })

/** Création : une fin déjà passée ne s'afficherait jamais. */
export const adminAnnouncementCreateValidator = vine.create(
  vine.object({
    ...fields(),
    endsAt: endsAt().after(
      () => DateTime.now().setZone(APP_TIME_ZONE).toFormat(`yyyy-MM-dd'T'HH:mm`),
      { compare: 'minute', format: LOCAL_MINUTE }
    ),
  })
)

/** Modification : une fin passée arrête l'annonce en la gardant dans la liste. */
export const adminAnnouncementUpdateValidator = vine.create(
  vine.object({ ...fields(), endsAt: endsAt() })
)

import PlatformAnnouncement from '#models/platform_announcement'
import { ANNOUNCEMENTS_SHARED_MAX } from '#shared/constants/announcement'
import { toAppLocale } from '#shared/helpers/locale_path'
import type { AnnouncementReader, AnnouncementsSharedProps } from '#shared/types/announcement'
import { DateTime } from 'luxon'

/**
 * Annonces en cours pour l'app connectée (#1364). Relues en base à chaque
 * page, sans cache de process : une annonce posée, corrigée ou retirée vaut
 * tout de suite pour tout le monde.
 */
export default class PlatformAnnouncementService {
  async sharedProps(
    reader: AnnouncementReader,
    now: DateTime = DateTime.now()
  ): Promise<AnnouncementsSharedProps> {
    const query = PlatformAnnouncement.query()
      .select('id', 'kind', 'message_fr', 'message_en', 'updated_at')
      .whereIn('audience', reader.plan ? ['all', reader.plan] : ['all'])
      .where('starts_at', '<=', now.toJSDate())
      .where('ends_at', '>', now.toJSDate())
      // Une coupure prévue passe avant une nouveauté.
      .orderByRaw(`case when kind = 'maintenance' then 0 else 1 end`)
      .orderBy('starts_at', 'desc')
      .orderBy('id', 'desc')
      .limit(ANNOUNCEMENTS_SHARED_MAX)

    // Le propriétaire de bateau est le client de notre client : une coupure de
    // service le concerne, pas les nouveautés du produit.
    if (reader.role === 'boat_owner') query.where('kind', 'maintenance')

    const announcements = await query
    const locale = toAppLocale(reader.locale)
    return announcements.map((announcement) => ({
      key: `${announcement.id}:${announcement.updatedAt.toMillis()}`,
      kind: announcement.kind,
      message: { fr: announcement.messageFr, en: announcement.messageEn }[locale],
    }))
  }
}

import type PlatformAnnouncement from '#models/platform_announcement'
import { APP_TIME_ZONE } from '#shared/constants/time_zone'
import type { AdminAnnouncementRow } from '#shared/types/admin'
import type { AnnouncementStatus } from '#shared/types/announcement'
import { DateTime } from 'luxon'

/** Annonce plateforme pour le back-office (#1364), dates à l'heure de Paris. */
export function toAdminAnnouncementRow(
  announcement: PlatformAnnouncement,
  now: DateTime = DateTime.now()
): AdminAnnouncementRow {
  return {
    id: announcement.id,
    kind: announcement.kind,
    audience: announcement.audience,
    status: announcementStatus(announcement, now),
    messageFr: announcement.messageFr,
    messageEn: announcement.messageEn,
    startsAt: parisMinute(announcement.startsAt),
    endsAt: parisMinute(announcement.endsAt),
  }
}

/** Début inclus, fin exclue : mêmes bornes que la lecture du bandeau. */
function announcementStatus(announcement: PlatformAnnouncement, now: DateTime): AnnouncementStatus {
  if (announcement.endsAt.toMillis() <= now.toMillis()) return 'ended'
  return announcement.startsAt.toMillis() <= now.toMillis() ? 'active' : 'scheduled'
}

function parisMinute(date: DateTime): string {
  return date.setZone(APP_TIME_ZONE).toFormat(`yyyy-MM-dd'T'HH:mm`)
}

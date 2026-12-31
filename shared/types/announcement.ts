import type { OrgRole } from './organization.js'
import type { PlanTier } from './plan.js'

/** Nature d'une annonce plateforme (#1364). */
export const ANNOUNCEMENT_KINDS = ['maintenance', 'feature'] as const
export type AnnouncementKind = (typeof ANNOUNCEMENT_KINDS)[number]

/** Destinataires : toutes les organisations, ou celles d'un plan (`organizations.plan`). */
export const ANNOUNCEMENT_AUDIENCES = [
  'all',
  'starter',
  'pro',
  'enterprise',
] as const satisfies readonly ('all' | PlanTier)[]
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number]

/** État calculé à la lecture, jamais enregistré. */
export const ANNOUNCEMENT_STATUSES = ['active', 'scheduled', 'ended'] as const
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number]

/**
 * Annonce en cours, telle que le bandeau la reçoit. Un alias et non une
 * interface : la prop partagée exige une signature d'index.
 */
export type SharedAnnouncement = {
  /** Identifie cette version de l'annonce : la modifier la réaffiche à qui l'avait fermée. */
  key: string
  kind: AnnouncementKind
  /** Dans la langue de l'utilisateur, texte simple. */
  message: string
}
export type AnnouncementsSharedProps = SharedAnnouncement[]

/** Ce que l'on sait du lecteur : son plan, son rôle et sa langue. */
export interface AnnouncementReader {
  /** Plan effectif (`organizations.plan`) ; absent pour un compte sans organisation. */
  plan: PlanTier | undefined
  role: OrgRole | null
  locale: string | undefined
}

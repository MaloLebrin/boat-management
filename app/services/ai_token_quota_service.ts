import { QuotaExceededError } from '#exceptions/quota_errors'
import AiFeatureTokenUsage from '#models/ai_feature_token_usage'
import AiTokenUsage from '#models/ai_token_usage'
import type Organization from '#models/organization'
import AiTokenThresholdCrossed from '#events/ai_token_threshold_crossed'
import type { AdminAiQuotaOverride } from '#shared/types/admin'
import type { AiFeature } from '#shared/types/ai'
import { PLAN_LIMITS, getUpgradeTier } from '#shared/types/plan'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'

const NO_RESERVATION: AiTokenReservation = { amount: 0, release: async () => {} }

/**
 * Tokens réservés le temps d'un appel IA (#776).
 *
 * Un appel Mistral dure des dizaines de secondes et son coût n'est connu
 * qu'à la fin. La réservation forfaitaire est ce qui rend le plafond
 * opposable **pendant** l'appel : un second processus qui vérifie le quota au
 * même moment voit la réservation et se fait refuser.
 *
 * Dimensionnée petit devant le seul plafond existant (1 000 000 pour le plan
 * `pro`) : elle borne la course sans amputer le budget visible, et un
 * processus qui meurt en plein appel ne fuit que ce montant — voir
 * `reserveTokens`. Seule `AiGateway` réserve et émarge (#1064).
 */
export const AI_CALL_TOKEN_RESERVATION = 4_000

/**
 * Réservation en vol. `release()` est idempotent et ne lève jamais : il est
 * appelé depuis un `finally`, sur un chemin où l'erreur intéressante est
 * celle de l'appel IA, pas celle du décompte.
 */
export interface AiTokenReservation {
  /** Montant effectivement réservé — `0` quand le plan est illimité. */
  readonly amount: number
  release(): Promise<void>
}

@inject()
export default class AiTokenQuotaService {
  /** Queue de promesses par organisation — voir `withBestEffortOrgLock`. */
  readonly #orgLocks = new Map<number, Promise<void>>()

  /**
   * Réserve de quoi couvrir un appel IA, ou lève `QuotaExceededError`.
   *
   * Remplace le couple `getUsage()` + `assertCanUseTokens()` protégé par un
   * mutex en mémoire. Ce mutex était mono-processus — le fichier le
   * documentait comme une limite à lever « en cas de scale horizontal », mais
   * le repo lance déjà trois processus (serveur web, `queue:work`,
   * `queue:work:ai`) et les appels au quota partent des deux côtés. Chacun
   * avait sa `Map`, donc le plafond se contournait par course, sur une
   * fenêtre large comme un appel Mistral.
   *
   * La vérification tient maintenant dans **une seule opération atomique** :
   * un `INSERT … ON CONFLICT DO UPDATE … WHERE` dont le zéro-ligne-retournée
   * signifie « plafond atteint ». La base est la seule autorité, et le nombre
   * de processus n'a plus d'influence.
   *
   * ⚠️ Un processus tué en plein appel ne relâche pas sa réservation : elle
   * reste comptée jusqu'à la remise à zéro mensuelle
   * (`ResetAiTokenUsage`). La fuite est bornée à
   * `AI_CALL_TOKEN_RESERVATION` par appel interrompu, soit 0,4 % du plafond
   * `pro` — `clearReservations()` existe pour le rattrapage manuel.
   */
  async reserveTokens(org: Organization): Promise<AiTokenReservation> {
    const limit = await this.monthlyLimit(org)
    if (limit === null) return NO_RESERVATION

    const month = this.currentMonthKey()
    // Un plafond plus petit que la réservation rendrait l'INSERT initial
    // (ligne absente, donc sans clause WHERE) faussement permissif.
    const amount = Math.min(AI_CALL_TOKEN_RESERVATION, limit)

    const result = await db.rawQuery<{ rowCount: number }>(
      `INSERT INTO ai_token_usages
         (organization_id, month, tokens_used, reserved_tokens, created_at, updated_at)
       VALUES (?, ?, 0, ?, NOW(), NOW())
       ON CONFLICT (organization_id, month)
       DO UPDATE SET reserved_tokens = ai_token_usages.reserved_tokens + ?,
                     updated_at = NOW()
       WHERE ai_token_usages.tokens_used + ai_token_usages.reserved_tokens + ? <= ?`,
      [org.id, month, amount, amount, amount, limit]
    )

    if (result.rowCount === 0) {
      throw new QuotaExceededError('ai_tokens', {
        limit,
        current: await this.getUsage(org.id, month),
        upgradeTo: getUpgradeTier(org.plan),
      })
    }

    return {
      amount,
      release: async () => {
        // `GREATEST` couvre le passage de mois entre la réservation et sa
        // libération : la ligne du mois suivant ne doit pas partir en négatif.
        await db
          .rawQuery(
            `UPDATE ai_token_usages
                SET reserved_tokens = GREATEST(reserved_tokens - ?, 0), updated_at = NOW()
              WHERE organization_id = ? AND month = ?`,
            [amount, org.id, month]
          )
          .catch(() => {})
      },
    }
  }

  /**
   * Sérialisation par organisation **au sein d'un processus**, pour les
   * invariants qui ne passent pas par le compteur de tokens — aujourd'hui le
   * seul plafond de conversations à vie du plan starter.
   *
   * Volontairement laissée en mémoire, et donc best-effort : deux processus
   * peuvent encore franchir le compteur ensemble. Le dépassement coûte **une
   * conversation**, pas un budget Mistral, et la corriger demanderait de tenir
   * un verrou de base pendant tout un appel IA. Le quota de tokens, lui, ne
   * dépend plus de ce verrou (#776).
   */
  async withBestEffortOrgLock<T>(orgId: number, fn: () => Promise<T>): Promise<T> {
    const previous = this.#orgLocks.get(orgId) ?? Promise.resolve()
    let release!: () => void
    const current = new Promise<void>((resolve) => {
      release = resolve
    })
    this.#orgLocks.set(
      orgId,
      previous.then(() => current)
    )
    await previous
    try {
      return await fn()
    } finally {
      release()
    }
  }

  /** Remet à zéro les réservations d'une organisation — rattrapage manuel. */
  async clearReservations(organizationId: number, month?: string): Promise<void> {
    await AiTokenUsage.query()
      .where('organizationId', organizationId)
      .where('month', month ?? this.currentMonthKey())
      .update({ reservedTokens: 0 })
  }

  /**
   * Plafond mensuel de tokens qui s'applique **maintenant**, ou `null` :
   * illimité.
   *
   * La surcharge temporaire posée depuis le back-office (#1140) passe avant le
   * plafond du plan, tant qu'elle n'a pas expiré : une surcharge expirée est
   * ignorée ici, sans job de nettoyage. Un plan sans plafond (illimité, ou
   * sans IA) le reste : une surcharge ne pose jamais de plafond là où le plan
   * n'en a pas.
   */
  async monthlyLimit(org: Pick<Organization, 'id' | 'plan'>): Promise<number | null> {
    const planLimit = PLAN_LIMITS[org.plan].aiTokensPerMonth
    if (planLimit === null) return null
    const override = await this.activeOverride(org.id)
    return override?.tokensPerMonth ?? planLimit
  }

  /** Surcharge du quota en vigueur (`expires_at` dans le futur), ou `null` (#1140). */
  async activeOverride(
    organizationId: number,
    now: DateTime = DateTime.now()
  ): Promise<AdminAiQuotaOverride | null> {
    const row: { tokens_per_month: string | number; expires_at: Date } | null = await db
      .from('organization_ai_quota_overrides')
      .select('tokens_per_month', 'expires_at')
      .where('organization_id', organizationId)
      .where('expires_at', '>', now.toJSDate())
      .first()
    if (!row) return null
    return {
      tokensPerMonth: Number(row.tokens_per_month),
      expiresAt: DateTime.fromJSDate(row.expires_at).toISO() ?? '',
    }
  }

  currentMonthKey(): string {
    return DateTime.now().toFormat('yyyy-MM')
  }

  async getUsage(organizationId: number, month?: string): Promise<number> {
    const key = month ?? this.currentMonthKey()
    const row = await AiTokenUsage.query()
      .where('organizationId', organizationId)
      .where('month', key)
      .first()
    return row ? Number(row.tokensUsed) : 0
  }

  /**
   * Reste-t-il du quota ce mois-ci ? Lecture seule, sans réservation : c'est
   * un filtre pour les traitements par lots (`AiGateway.hasCapacity`), pas le
   * contrôle opposable — celui-ci est `reserveTokens`.
   */
  async hasRemainingTokens(org: Organization): Promise<boolean> {
    const limit = await this.monthlyLimit(org)
    if (limit === null) return true
    return (await this.getUsage(org.id)) < limit
  }

  /**
   * Émarge les tokens payés par la clé de l'app : compteur du quota et
   * ventilation par feature (#1346), dans une seule instruction pour que les
   * deux totaux ne puissent pas diverger.
   */
  async recordUsage(org: Organization, tokensUsed: number, feature: AiFeature): Promise<void> {
    if (tokensUsed <= 0) return

    const month = this.currentMonthKey()
    const limit = await this.monthlyLimit(org)

    const result = await db.rawQuery<{ rows: [{ tokens_used: string }] }>(
      `WITH by_feature AS (
         INSERT INTO ai_feature_token_usages
           (organization_id, month, feature, tokens_used, created_at, updated_at)
         VALUES (?, ?, ?, ?, NOW(), NOW())
         ON CONFLICT (organization_id, month, feature)
         DO UPDATE SET tokens_used = ai_feature_token_usages.tokens_used + EXCLUDED.tokens_used,
                      updated_at = NOW()
       )
       INSERT INTO ai_token_usages (organization_id, month, tokens_used, created_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW())
       ON CONFLICT (organization_id, month)
       DO UPDATE SET tokens_used = ai_token_usages.tokens_used + EXCLUDED.tokens_used,
                    updated_at = NOW()
       RETURNING tokens_used`,
      [org.id, month, feature, tokensUsed, org.id, month, tokensUsed]
    )

    if (limit !== null) {
      const newUsed = Number(result.rows[0].tokens_used)
      const oldUsed = newUsed - tokensUsed
      const oldPercent = (oldUsed / limit) * 100
      const newPercent = (newUsed / limit) * 100

      if (oldPercent < 80 && newPercent >= 80) {
        AiTokenThresholdCrossed.dispatch(org, 80)
      }
      if (oldPercent < 100 && newPercent >= 100) {
        AiTokenThresholdCrossed.dispatch(org, 100)
      }
    }
  }

  /**
   * Émarge des tokens payés par la clé BYOK de l'organisation (#1132).
   *
   * Colonne à part : le quota (`reserveTokens`, `getUsage`) et les seuils de
   * notification ne lisent que `tokens_used`, donc l'usage du copilote sur la
   * clé de l'org ne prive pas les autres fonctions IA du quota de l'app.
   */
  async recordByokUsage(org: Organization, tokensUsed: number, feature: AiFeature): Promise<void> {
    if (tokensUsed <= 0) return

    const month = this.currentMonthKey()
    await db.rawQuery(
      `WITH by_feature AS (
         INSERT INTO ai_feature_token_usages
           (organization_id, month, feature, byok_tokens_used, created_at, updated_at)
         VALUES (?, ?, ?, ?, NOW(), NOW())
         ON CONFLICT (organization_id, month, feature)
         DO UPDATE SET byok_tokens_used = ai_feature_token_usages.byok_tokens_used + EXCLUDED.byok_tokens_used,
                      updated_at = NOW()
       )
       INSERT INTO ai_token_usages (organization_id, month, byok_tokens_used, created_at, updated_at)
       VALUES (?, ?, ?, NOW(), NOW())
       ON CONFLICT (organization_id, month)
       DO UPDATE SET byok_tokens_used = ai_token_usages.byok_tokens_used + EXCLUDED.byok_tokens_used,
                    updated_at = NOW()`,
      [org.id, month, feature, tokensUsed, org.id, month, tokensUsed]
    )
  }

  /**
   * Supprime les mois **antérieurs** à `oldestKeptMonth` (`yyyy-MM`, comparé
   * comme une chaîne). Les mois gardés servent l'historique du back-office
   * (#1126) ; le quota, lui, ne lit que le mois courant. La ventilation par
   * feature (#1346) suit la même rétention. Rend le nombre de lignes de
   * `ai_token_usages` supprimées.
   */
  async purgeBefore(oldestKeptMonth: string): Promise<number> {
    await AiFeatureTokenUsage.query().where('month', '<', oldestKeptMonth).delete()
    const deleted = await AiTokenUsage.query().where('month', '<', oldestKeptMonth).delete()
    return Number(deleted[0] ?? 0)
  }
}

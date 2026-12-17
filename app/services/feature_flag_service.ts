import FeatureFlag from '#models/feature_flag'
import FeatureFlagOverride from '#models/feature_flag_override'
import Organization from '#models/organization'
import PlatformAdminActionService from '#services/platform_admin_action_service'
import {
  FeatureFlagOrganizationNotFoundError,
  FeatureFlagOverrideNotFoundError,
  FeatureUnavailableError,
  UnknownFeatureFlagError,
} from '#exceptions/feature_flag_errors'
import {
  FEATURE_FLAGS,
  FEATURE_FLAG_ORGANIZATION_SEARCH_LIMIT,
} from '#shared/constants/feature_flags'
import {
  FEATURE_FLAG_KEYS,
  isFeatureFlagKey,
  type FeatureFlagKey,
  type FeatureFlagOrganizationOption,
} from '#shared/types/feature_flag'
import type { PlatformAdminActor } from '#shared/types/admin'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'

/** État d'un flag tel que stocké : ce que les écrans d'admin affichent. */
export interface FeatureFlagState {
  key: FeatureFlagKey
  defaultEnabled: boolean
  globalEnabled: boolean | null
  overrides: FeatureFlagOverride[]
}

/** Ligne brute de `activeKeys` : l'origine (`scope`) dit si c'est un état global ou une exception. */
interface StoredFlagRow {
  flag: string
  enabled: boolean
  scope: 'global' | 'organization'
}

/**
 * Feature flags (#1104). Résolution : exception d'organisation > état global >
 * défaut déclaré dans le code.
 *
 * **Aucun cache de process** : le web et les deux workers sont des processus
 * distincts sans Redis entre eux. Chaque lecture interroge la base, c'est ce
 * qui rend une coupure d'urgence immédiate partout. Les changements sont
 * tracés par `updated_by`, le logger et le journal des actions admin (#1127),
 * écrit dans la même transaction — pas par `audit_logs`, que les clients voient
 * dans leur journal.
 */
@inject()
export default class FeatureFlagService {
  constructor(private platformAdminActionService: PlatformAdminActionService) {}

  /** Résout un flag pour une organisation (`null` : utilisateur sans organisation). */
  async isEnabled(flag: FeatureFlagKey, organizationId: number | null): Promise<boolean> {
    if (organizationId !== null) {
      const override = await FeatureFlagOverride.query()
        .select('enabled')
        .where('flag', flag)
        .where('organizationId', organizationId)
        .first()
      if (override) return override.enabled
    }

    const global = await FeatureFlag.query().select('enabled').where('flag', flag).first()
    return global?.enabled ?? FEATURE_FLAGS[flag].defaultEnabled
  }

  /** Lève `FeatureUnavailableError` si le flag est coupé pour cette organisation. */
  async assertEnabled(flag: FeatureFlagKey, organizationId: number | null): Promise<void> {
    if (!(await this.isEnabled(flag, organizationId))) throw new FeatureUnavailableError(flag)
  }

  /**
   * Clés **actives** pour une organisation, en **une** requête (`UNION ALL`
   * de l'état global et des exceptions de l'organisation) quel que soit le
   * nombre de flags : c'est la prop partagée, lue à chaque page — le budget de
   * requêtes de la fiche bateau le compte. Les clés inconnues du code sont
   * ignorées.
   */
  async activeKeys(organizationId: number | null): Promise<FeatureFlagKey[]> {
    const globals = db.from('feature_flags').select('flag', 'enabled', db.raw("'global' as scope"))
    const rows: StoredFlagRow[] =
      organizationId === null
        ? await globals
        : await globals.unionAll(
            db
              .from('feature_flag_overrides')
              .select('flag', 'enabled', db.raw("'organization' as scope"))
              .where('organization_id', organizationId)
          )

    const globalByKey = new Map<string, boolean>()
    const overrideByKey = new Map<string, boolean>()
    for (const row of rows) {
      ;(row.scope === 'organization' ? overrideByKey : globalByKey).set(row.flag, row.enabled)
    }

    return FEATURE_FLAG_KEYS.filter(
      (key) => overrideByKey.get(key) ?? globalByKey.get(key) ?? FEATURE_FLAGS[key].defaultEnabled
    )
  }

  /** État stocké de tous les flags déclarés, exceptions comprises. */
  async listStates(): Promise<FeatureFlagState[]> {
    const [globals, overrides] = await Promise.all([
      FeatureFlag.query(),
      FeatureFlagOverride.query().select('flag', 'enabled'),
    ])
    return FEATURE_FLAG_KEYS.map((key) => this.#stateOf(key, globals, overrides))
  }

  /** État d'un flag, avec ses exceptions (organisation et auteur préchargés). */
  async getState(rawFlag: string): Promise<FeatureFlagState> {
    const key = this.#assertKnown(rawFlag)
    const [globals, overrides] = await Promise.all([
      FeatureFlag.query().where('flag', key),
      FeatureFlagOverride.query()
        .where('flag', key)
        .preload('organization', (q) => q.select('id', 'name'))
        .preload('updater', (q) => q.select('id', 'email'))
        .orderBy('updatedAt', 'desc'),
    ])
    return this.#stateOf(key, globals, overrides)
  }

  /** Tranche l'état global d'un flag. */
  async setGlobal(rawFlag: string, enabled: boolean, actor: PlatformAdminActor): Promise<void> {
    const key = this.#assertKnown(rawFlag)
    await db.transaction(async (trx) => {
      const previous = await FeatureFlag.query({ client: trx })
        .select('enabled')
        .where('flag', key)
        .forUpdate()
        .first()
      await FeatureFlag.updateOrCreate(
        { flag: key },
        { enabled, updatedBy: actor.userId },
        { client: trx }
      )
      await this.platformAdminActionService.record(
        actor,
        {
          action: 'featureFlagGlobalSet',
          targetType: 'featureFlag',
          targetId: key,
          organizationId: null,
          metadata: { before: previous?.enabled ?? null, after: enabled },
        },
        trx
      )
    })
    logger.info(
      { flag: key, enabled, scope: 'global', userId: actor.userId },
      'FeatureFlagService: global state changed'
    )
  }

  /** Pose (ou remplace) l'exception d'une organisation. */
  async setOverride(
    rawFlag: string,
    organizationId: number,
    enabled: boolean,
    actor: PlatformAdminActor
  ): Promise<void> {
    const key = this.#assertKnown(rawFlag)
    const organization = await Organization.query().select('id').where('id', organizationId).first()
    if (!organization) throw new FeatureFlagOrganizationNotFoundError()

    await db.transaction(async (trx) => {
      const previous = await FeatureFlagOverride.query({ client: trx })
        .select('enabled')
        .where('flag', key)
        .where('organizationId', organizationId)
        .forUpdate()
        .first()
      await FeatureFlagOverride.updateOrCreate(
        { flag: key, organizationId },
        { enabled, updatedBy: actor.userId },
        { client: trx }
      )
      await this.platformAdminActionService.record(
        actor,
        {
          action: 'featureFlagOverrideSet',
          targetType: 'featureFlag',
          targetId: key,
          organizationId,
          metadata: { before: previous?.enabled ?? null, after: enabled },
        },
        trx
      )
    })
    logger.info(
      { flag: key, enabled, scope: 'organization', organizationId, userId: actor.userId },
      'FeatureFlagService: override set'
    )
  }

  /** Retire l'exception d'une organisation : le flag retombe sur l'état global. */
  async removeOverride(
    rawFlag: string,
    organizationId: number,
    actor: PlatformAdminActor
  ): Promise<void> {
    const key = this.#assertKnown(rawFlag)
    await db.transaction(async (trx) => {
      const override = await FeatureFlagOverride.query({ client: trx })
        .where('flag', key)
        .where('organizationId', organizationId)
        .forUpdate()
        .first()
      if (!override) throw new FeatureFlagOverrideNotFoundError()

      await override.delete()
      await this.platformAdminActionService.record(
        actor,
        {
          action: 'featureFlagOverrideRemoved',
          targetType: 'featureFlag',
          targetId: key,
          organizationId,
          metadata: { before: override.enabled, after: null },
        },
        trx
      )
    })
    logger.info(
      { flag: key, scope: 'organization', organizationId, userId: actor.userId },
      'FeatureFlagService: override removed'
    )
  }

  /** Recherche d'organisation par nom (ou slug) pour poser une exception. */
  async searchOrganizations(term: string): Promise<FeatureFlagOrganizationOption[]> {
    const needle = term.trim()
    if (needle === '') return []
    // `%` et `_` du terme sont littéraux : on ne laisse pas l'admin injecter un motif.
    const pattern = `%${needle.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
    const rows = await Organization.query()
      .select('id', 'name')
      .where((q) => q.whereILike('name', pattern).orWhereILike('slug', pattern))
      .orderBy('name', 'asc')
      .limit(FEATURE_FLAG_ORGANIZATION_SEARCH_LIMIT)
    return rows.map((row) => ({ id: row.id, name: row.name }))
  }

  #assertKnown(rawFlag: string): FeatureFlagKey {
    if (!isFeatureFlagKey(rawFlag)) throw new UnknownFeatureFlagError()
    return rawFlag
  }

  #stateOf(
    key: FeatureFlagKey,
    globals: FeatureFlag[],
    overrides: FeatureFlagOverride[]
  ): FeatureFlagState {
    return {
      key,
      defaultEnabled: FEATURE_FLAGS[key].defaultEnabled,
      globalEnabled: globals.find((row) => row.flag === key)?.enabled ?? null,
      overrides: overrides.filter((row) => row.flag === key),
    }
  }
}

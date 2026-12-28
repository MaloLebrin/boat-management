import FeatureFlagService from '#services/feature_flag_service'
import TagService from '#services/tag_service'
import type { TaggableEntity, TagsByEntity, TagSummary } from '#shared/types/tag'
import { inject } from '@adonisjs/core'

/**
 * Tags d'un objet de la flotte, vus par un écran (#1255) : `TagService` derrière
 * le flag `tags`. Coupé, rien n'est lu (ni pastilles, ni catalogue) et la saisie
 * reçue est ignorée.
 */
@inject()
export default class ObjectTagService {
  constructor(
    private tagService: TagService,
    private featureFlagService: FeatureFlagService
  ) {}

  isEnabled(organizationId: number): Promise<boolean> {
    return this.featureFlagService.isEnabled('tags', organizationId)
  }

  /** Le catalogue pour un champ de saisie ou un filtre. */
  async options(organizationId: number): Promise<TagSummary[]> {
    return (await this.isEnabled(organizationId)) ? this.tagService.options(organizationId) : []
  }

  /** Les pastilles de toute une liste d'objets ; un objet sans tag n'a pas d'entrée. */
  async tagsFor(
    organizationId: number,
    entity: TaggableEntity,
    ids: readonly number[]
  ): Promise<Map<number, TagSummary[]>> {
    if (ids.length === 0 || !(await this.isEnabled(organizationId))) return new Map()
    return this.tagService.tagsFor(entity, ids)
  }

  /**
   * Les pastilles d'un écran qui mêle plusieurs entités (#1329) : une seule
   * lecture du flag, puis une requête par entité présente.
   */
  async tagsForAll(
    organizationId: number,
    idsByEntity: Partial<Record<TaggableEntity, readonly number[]>>
  ): Promise<TagsByEntity> {
    const wanted = (Object.entries(idsByEntity) as [TaggableEntity, readonly number[]][]).filter(
      ([, ids]) => ids.length > 0
    )
    if (wanted.length === 0 || !(await this.isEnabled(organizationId))) return {}
    const loaded = await Promise.all(
      wanted.map(async ([entity, ids]) => [entity, await this.tagService.tagsFor(entity, ids)])
    )
    return Object.fromEntries(loaded)
  }

  /**
   * Saisie d'un champ de tags, prête pour le service de l'objet : `undefined`
   * laisse les tags inchangés, une liste vide les retire. Un `<Form>` envoie
   * une chaîne vide pour « aucun tag », que le body parser rend `null`.
   */
  async accept(
    organizationId: number,
    names: string[] | null | undefined
  ): Promise<string[] | undefined> {
    if (names === undefined || !(await this.isEnabled(organizationId))) return undefined
    return names ?? []
  }
}

import FeatureFlagService from '#services/feature_flag_service'
import TagService from '#services/tag_service'
import type { TaggableEntity, TagSummary } from '#shared/types/tag'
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

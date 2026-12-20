import { DomainError } from '#exceptions/domain_error'
import { SETTINGS_TAGS_PATH } from '#shared/constants/tags'

/**
 * Erreurs métier des tags (#1157). Toutes étendent `DomainError` : le service
 * les lève, le handler global flashe et redirige.
 */

/** Tag absent, ou d'une autre organisation. */
export class TagNotFoundError extends DomainError {
  name = 'TagNotFoundError'
  readonly kind = 'not_found'
  readonly flashKey = 'flash.tags.notFound'
  readonly redirectTo = SETTINGS_TAGS_PATH
}

/** Un tag de l'organisation porte déjà ce nom, à la casse et aux accents près. */
export class TagNameTakenError extends DomainError {
  name = 'TagNameTakenError'
  readonly kind = 'conflict'
  readonly flashKey = 'flash.tags.nameTaken'
  readonly flashParams: Record<string, string>

  constructor(tagName: string) {
    super(`Tag name already taken: ${tagName}`)
    this.flashParams = { name: tagName }
  }
}

/** L'organisation a atteint `TAGS_PER_ORGANIZATION_LIMIT`. */
export class TagLimitReachedError extends DomainError {
  name = 'TagLimitReachedError'
  readonly kind = 'validation'
  readonly flashKey = 'flash.tags.limitReached'
  readonly flashParams: Record<string, string>

  constructor(limit: number) {
    super(`Tag limit reached: ${limit}`)
    this.flashParams = { limit: String(limit) }
  }
}

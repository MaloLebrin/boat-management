import vine from '@vinejs/vine'
import { API_TOKEN_EXPIRATIONS, API_TOKEN_SCOPES } from '#shared/types/public_api'

/** Création d'un jeton de l'API publique (`POST /settings/api/tokens`, #873). */
export const createApiTokenValidator = vine.create(
  vine.object({
    name: vine.string().trim().minLength(1).maxLength(100),
    scopes: vine.array(vine.enum(API_TOKEN_SCOPES)).minLength(1).distinct(),
    expiresIn: vine.enum(API_TOKEN_EXPIRATIONS),
  })
)

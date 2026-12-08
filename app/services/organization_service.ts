import Organization from '#models/organization'
import { inject } from '@adonisjs/core'
import crypto from 'node:crypto'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type User from '#models/user'
import type {
  CreateOrganizationForSignupInput,
  UpdateOrganizationAiSettingsInput,
  UpdateOrganizationDetailsInput,
} from '#shared/types/organization'

function slugify(value: string) {
  const base = value
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return base || 'org'
}

@inject()
export default class OrganizationService {
  async createForSignup(params: CreateOrganizationForSignupInput, trx?: TransactionClientContract) {
    const name = params.name.trim() || 'Organization'
    const attributes = {
      name,
      type: params.type ?? null,
      fleetSize: params.fleetSize ?? null,
    }

    const baseSlug = slugify(name)

    for (let attempt = 0; attempt < 5; attempt++) {
      const suffix = attempt === 0 ? '' : `-${crypto.randomBytes(3).toString('hex')}`
      const slug = `${baseSlug}${suffix}`

      const existing = await Organization.query({ client: trx }).where('slug', slug).first()
      if (!existing) {
        return await Organization.create({ ...attributes, slug }, { client: trx })
      }
    }

    return await Organization.create(
      {
        ...attributes,
        slug: `${baseSlug}-${crypto.randomBytes(8).toString('hex')}`,
      },
      { client: trx }
    )
  }

  /**
   * Gets an organization by ID or throws.
   */
  async findOrFail(id: number): Promise<Organization> {
    return await Organization.findOrFail(id)
  }

  /**
   * Charge l'organisation courante de l'utilisateur et la renvoie (#1066) :
   * les controllers ne font plus `user.load('organization')` eux-mêmes.
   * `user.organization` reste renseigné, pour le code qui le lit ensuite.
   */
  async loadForUser(user: User): Promise<Organization> {
    await user.load('organization')
    return user.organization
  }

  /** Renommage et devise de travail (#627) — la devise absente ne bouge pas. */
  async updateDetails(org: Organization, input: UpdateOrganizationDetailsInput): Promise<void> {
    org.name = input.name
    // #627 — la devise ne s'applique qu'aux nouveaux documents : une facture
    // émise garde la sienne (snapshot), un tarif existant aussi.
    if (input.currency) org.currency = input.currency
    await org.save()
  }

  /**
   * Prompt système et modèle du copilote. L'appartenance du modèle au
   * fournisseur actif est vérifiée par l'appelant, avant l'écriture.
   */
  async updateAiSettings(
    org: Organization,
    input: UpdateOrganizationAiSettingsInput
  ): Promise<void> {
    org.aiSystemPrompt = input.aiSystemPrompt
    org.aiModelOverride = input.aiModelOverride
    await org.save()
  }
}

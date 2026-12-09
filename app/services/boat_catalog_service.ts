import BoatBrand from '#models/boat_brand'
import BoatModel from '#models/boat_model'
import { escapeLike } from '#shared/helpers/query'
import { normalizeCatalogText } from '#shared/helpers/boat_catalog'
import type {
  BoatBrandOption,
  BoatModelOption,
  ListBrandsOptions,
  ListModelsOptions,
} from '#shared/types/boat_catalog'
import { inject } from '@adonisjs/core'

const DEFAULT_BRAND_LIMIT = 600
const DEFAULT_MODEL_LIMIT = 500

/**
 * Catalogue de marques et modèles de bateau (#571).
 *
 * La catégorie **priorise** les marques, elle ne les filtre jamais : un
 * chantier absent de la catégorie choisie doit rester proposé, et une saisie
 * hors catalogue reste acceptée telle quelle par le formulaire.
 */
@inject()
export default class BoatCatalogService {
  /**
   * Marques du catalogue, celles de `category` d'abord puis l'ordre
   * alphabétique. `q` restreint sur le nom ou le slug.
   */
  async listBrands(options: ListBrandsOptions = {}): Promise<BoatBrandOption[]> {
    const query = BoatBrand.query()
      .select(['id', 'slug', 'name', 'country', 'categories'])
      .where('isActive', true)
      .orderBy('name', 'asc')
      .limit(options.limit ?? DEFAULT_BRAND_LIMIT)

    if (options.q) {
      const needle = `%${escapeLike(options.q)}%`
      query.where((sub) => {
        sub.whereILike('name', needle).orWhereILike('slug', needle)
      })
    }

    const brands = await query
    const rows = brands.map((brand) => this.toBrandOption(brand))

    if (!options.category) return rows

    const category = options.category
    // Tri applicatif plutôt qu'un `ORDER BY` sur le jsonb : le corpus tient en
    // quelques centaines de lignes et la requête reste lisible.
    return rows.sort((a, b) => {
      const aInCategory = a.categories.includes(category) ? 0 : 1
      const bInCategory = b.categories.includes(category) ? 0 : 1
      if (aInCategory !== bInCategory) return aInCategory - bInCategory
      return a.name.localeCompare(b.name)
    })
  }

  /** Modèles d'une marque, ordre alphabétique. */
  async listModels(options: ListModelsOptions): Promise<BoatModelOption[]> {
    const query = BoatModel.query()
      .select([
        'id',
        'slug',
        'name',
        'category',
        'productionStartYear',
        'productionEndYear',
        'boatBrandId',
      ])
      .where('boatBrandId', options.brandId)
      .orderBy('name', 'asc')
      .limit(options.limit ?? DEFAULT_MODEL_LIMIT)

    if (options.q) {
      const needle = `%${escapeLike(options.q)}%`
      query.whereILike('name', needle)
    }

    const models = await query
    return models.map((model) => ({
      id: model.id,
      slug: model.slug,
      name: model.name,
      category: model.category,
      productionStartYear: model.productionStartYear,
      productionEndYear: model.productionEndYear,
    }))
  }

  /**
   * Rapproche une saisie libre (`BENETEAU`, `bénéteau`, `Chantiers Bénéteau`)
   * d'une marque du catalogue via son slug puis ses alias. Renvoie `null`
   * quand elle n'en fait pas partie — la valeur reste alors stockée telle
   * quelle, c'est l'invariant du lot.
   */
  async resolveBrand(freeText: string | null | undefined): Promise<BoatBrand | null> {
    if (!freeText) return null
    if (!normalizeCatalogText(freeText)) return null
    const match = await this.createBrandMatcher()
    return match(freeText)
  }

  /**
   * Même rapprochement que `resolveBrand`, mais pour **plusieurs** saisies :
   * le catalogue est lu une fois, chaque appel du matcher est ensuite
   * synchrone. C'est ce qu'utilise l'import de flotte (#872), qui ne doit pas
   * relire les marques à chaque ligne d'un fichier de 2 000 lignes.
   */
  async createBrandMatcher(): Promise<(freeText: string | null | undefined) => BoatBrand | null> {
    const brands = await BoatBrand.query().select([
      'id',
      'slug',
      'name',
      'country',
      'categories',
      'aliases',
    ])

    // Chaque jeton du catalogue est normalisé **une** fois : la première
    // marque (dans l'ordre de lecture) qui le porte le garde, comme le faisait
    // le parcours marque par marque. Une ligne du fichier n'est plus qu'une
    // normalisation et une recherche.
    const byToken = new Map<string, BoatBrand>()
    for (const brand of brands) {
      for (const token of [brand.slug, brand.name, ...(brand.aliases ?? [])]) {
        const normalized = normalizeCatalogText(token)
        if (normalized && !byToken.has(normalized)) byToken.set(normalized, brand)
      }
    }

    return (freeText) => {
      if (!freeText) return null
      const needle = normalizeCatalogText(freeText)
      if (!needle) return null
      return byToken.get(needle) ?? null
    }
  }

  private toBrandOption(brand: BoatBrand): BoatBrandOption {
    return {
      id: brand.id,
      slug: brand.slug,
      name: brand.name,
      country: brand.country,
      categories: brand.categories ?? [],
    }
  }
}

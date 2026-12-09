import { inject } from '@adonisjs/core'
import { ADDON_PRICES, MODULE_PRICES, PLAN_LIMITS, PLAN_PRICES } from '#shared/types/plan'
import type { BooleanQuotaKey, PlanTier } from '#shared/types/plan'
import type {
  AboutPageProps,
  HelpPageProps,
  LegalEntity,
  LegalEntry,
  MarketingContentDirective,
  MarketingContentDocument,
  MarketingContentNode,
  MarketingContentValue,
  MarketingI18n,
  MarketingRenderOptions,
  MarketingRenderScope,
  MarketingTranslate,
  ResolvedMarketingContent,
} from '#shared/types/marketing'
import MarketingPricingTableService from '#services/marketing_pricing_table_service'
import legalEntity from '#config/legal'
import { CONTACT_FLEET_SIZES, CONTACT_SUBJECTS } from '#shared/types/contact'
import { PUBLIC_DIAGNOSIS_LIFETIME_LIMIT } from '#shared/types/public_diagnosis'
import { MARKETING_SLUGS, marketingPath, toAppLocale } from '#shared/helpers/locale_path'
import type { MarketingPage } from '#shared/helpers/locale_path'
import home from '../../resources/content/marketing/home.json' with { type: 'json' }
import pricing from '../../resources/content/marketing/pricing.json' with { type: 'json' }
import about from '../../resources/content/marketing/about.json' with { type: 'json' }
import guide from '../../resources/content/marketing/guide.json' with { type: 'json' }
import privacy from '../../resources/content/marketing/privacy.json' with { type: 'json' }
import terms from '../../resources/content/marketing/terms.json' with { type: 'json' }
import legalNotice from '../../resources/content/marketing/legalNotice.json' with { type: 'json' }
import salesTerms from '../../resources/content/marketing/salesTerms.json' with { type: 'json' }
import help from '../../resources/content/marketing/help.json' with { type: 'json' }
import contact from '../../resources/content/marketing/contact.json' with { type: 'json' }

/** Ancre du formulaire de contact, ciblée par les cartes et CTA « Écris-nous » (#450). */
const CONTACT_FORM_ANCHOR = 'contact-form'
/** Route POST unique du formulaire de contact, quelle que soit la locale de l'URL. */
const CONTACT_FORM_ACTION = '/contact'
/**
 * Route POST de la démo autonome (session en libre accès, sans inscription).
 * On ne « réserve » pas de démo : tous les CTA démo lancent cette session,
 * le formulaire de contact restant la voie pour parler à l'équipe.
 */
const DEMO_LOGIN_PATH = '/demo'
const SUPPORT_EMAIL = 'support@fleetai.app'
const PRESS_EMAIL = 'press@fleetai.app'

/**
 * Textes fixes adressables par `$ref` ; `paths.<page>` et `contactFormHref`
 * dépendent de la locale et sont résolus à part.
 */
const STATIC_REFS: Record<string, string> = {
  demoLoginPath: DEMO_LOGIN_PATH,
  contactFormAnchor: CONTACT_FORM_ANCHOR,
  contactFormAction: CONTACT_FORM_ACTION,
  supportMailto: `mailto:${SUPPORT_EMAIL}`,
  pressMailto: `mailto:${PRESS_EMAIL}`,
}

/** Barèmes adressables par `$price` (`planPrices.pro.monthly`). */
const PRICES: Record<string, unknown> = {
  planPrices: PLAN_PRICES,
  modulePrices: MODULE_PRICES,
  addonPrices: ADDON_PRICES,
}

/** Listes adressables par `$list`. */
const LISTS: Record<string, () => string[]> = {
  contactFleetSizes: () => [...CONTACT_FLEET_SIZES],
}

function isDirective(node: MarketingContentDirective): boolean {
  return Object.keys(node)[0]?.startsWith('$') ?? false
}

function asString(value: MarketingContentNode | undefined, what: string): string {
  if (typeof value !== 'string') throw new Error(`Marketing content: ${what} must be a string`)
  return value
}

function asPlan(value: string): PlanTier {
  if (Object.hasOwn(PLAN_LIMITS, value)) return value as PlanTier
  throw new Error(`Marketing content: unknown plan "${value}"`)
}

function asFlag(value: string): BooleanQuotaKey {
  const limits: Record<string, unknown> = { ...PLAN_LIMITS.starter }
  if (Object.hasOwn(limits, value) && typeof limits[value] === 'boolean') {
    return value as BooleanQuotaKey
  }
  throw new Error(`Marketing content: unknown capability flag "${value}"`)
}

/** Lit `a.b.c` dans `root`, propriétés propres uniquement. */
function readPath(root: Record<string, unknown>, path: string): unknown {
  let value: unknown = root
  for (const segment of path.split('.')) {
    value =
      value !== null && typeof value === 'object' && Object.hasOwn(value, segment)
        ? (value as Record<string, unknown>)[segment]
        : undefined
  }
  return value
}

/**
 * Copie des pages marketing statiques (vague 2.1, #1067) : le contenu vit en
 * données dans `resources/content/marketing/<page>.json` (clés i18n et
 * directives, voir `MarketingContentNode`) ; ce service ne fait que le lire et
 * rendre exactement les props attendues par `inertia/pages/marketing/*`.
 * Le type de retour de chaque page est déduit de son JSON
 * (`ResolvedMarketingContent`) ; le rendu est figé par
 * `tests/functional/marketing/__fixtures__`.
 */
@inject()
export default class MarketingContentService {
  constructor(private pricingTable: MarketingPricingTableService) {}

  homePage(i18n: MarketingI18n) {
    return this.#render(home, i18n)
  }

  pricingPage(i18n: MarketingI18n) {
    // Les montants et quotas du barème sont disponibles dans **toute** chaîne de
    // la page (`"with": ["pricing"]`) ; une clé qui n'en cite aucun les ignore.
    return this.#render(pricing, i18n, { pricingLocale: i18n.locale })
  }

  aboutPage(i18n: MarketingI18n): AboutPageProps['t'] {
    return this.#render(about, i18n)
  }

  /**
   * Le titre SEO porte l'année en cours (`"with": ["year"]`) : recopiée en
   * dur, elle affichait encore « 2025 » en août 2026 (#476).
   */
  guidePage(i18n: MarketingI18n) {
    return this.#render(guide, i18n)
  }

  privacyPage(i18n: MarketingI18n) {
    return this.#render(privacy, i18n)
  }

  /** CGU (#455) : même gabarit que la politique de confidentialité. */
  termsPage(i18n: MarketingI18n) {
    return this.#render(terms, i18n)
  }

  /**
   * Mentions légales (#466) : libellés i18n, valeurs de `config/legal.ts` —
   * une valeur absente est rendue « à compléter » plutôt que masquée.
   */
  legalNoticePage(i18n: MarketingI18n) {
    return this.#render(legalNotice, i18n)
  }

  /** CGV (#466) : prix, paiement, reconduction, rétractation, médiation. */
  salesTermsPage(i18n: MarketingI18n) {
    return this.#render(salesTerms, i18n)
  }

  /**
   * Page « Aide & support » : la FAQ agrégée réutilise les clés de la FAQ home
   * et de la FAQ tarifs (mêmes montants ICU) — zéro texte dupliqué.
   */
  helpPage(i18n: MarketingI18n): HelpPageProps {
    return this.#render(help, i18n)
  }

  contactPage(i18n: MarketingI18n) {
    return this.#render(contact, i18n)
  }

  #render<TContent extends MarketingContentNode>(
    doc: MarketingContentDocument<TContent>,
    i18n: MarketingI18n,
    options: MarketingRenderOptions = {}
  ): ResolvedMarketingContent<TContent> {
    const sets = doc.with ?? []
    // Calculés une fois par rendu : le barème construit ses `Intl.NumberFormat`.
    const defaults = this.#params(sets, i18n, options)
    const t: MarketingTranslate = (key, params) =>
      sets.length === 0 && params === undefined
        ? i18n.t(`${doc.prefix}${key}`)
        : i18n.t(`${doc.prefix}${key}`, { ...defaults, ...params })
    const scope: MarketingRenderScope = { i18n, options, t }

    // Le résolveur suit les mêmes règles que `ResolvedMarketingContent`.
    return this.#resolve(doc.content, scope) as ResolvedMarketingContent<TContent>
  }

  #resolve(node: MarketingContentNode, scope: MarketingRenderScope): MarketingContentValue {
    if (typeof node === 'string') return scope.t(node)
    if (node === null || typeof node !== 'object') return node
    if (Array.isArray(node)) return node.map((child) => this.#resolve(child, scope))
    if (isDirective(node)) return this.#directive(node, scope)
    const resolved: { [key: string]: MarketingContentValue } = {}
    for (const [key, child] of Object.entries(node)) {
      if (child !== undefined) resolved[key] = this.#resolve(child, scope)
    }
    return resolved
  }

  #directive(node: MarketingContentDirective, scope: MarketingRenderScope): MarketingContentValue {
    const { t, i18n, options } = scope
    const name = Object.keys(node)[0]
    const arg = asString(node[name], name)

    switch (name) {
      case '$lit':
        return arg
      case '$ref':
        return this.#ref(arg, i18n)
      case '$price': {
        const price = readPath(PRICES, arg)
        if (typeof price !== 'number') throw new Error(`Marketing content: unknown price "${arg}"`)
        return price
      }
      case '$list':
        if (!Object.hasOwn(LISTS, arg)) throw new Error(`Marketing content: unknown list "${arg}"`)
        return LISTS[arg]()
      case '$t':
        return t(arg, this.#params(this.#with(node), i18n, options))
      case '$key': {
        const sets = this.#with(node)
        return sets.length === 0 ? i18n.t(arg) : i18n.t(arg, this.#params(sets, i18n, options))
      }
      case '$quota': {
        const [plan, field] = arg.split('.')
        const limits = PLAN_LIMITS[asPlan(plan)]
        if (field !== 'maxBoats' && field !== 'maxMembers' && field !== 'storageGb') {
          throw new Error(`Marketing content: unknown quota "${field}"`)
        }
        return this.pricingTable.quotaCell(
          t,
          limits[field],
          asString(node.bounded, 'bounded'),
          asString(node.unlimited, 'unlimited')
        )
      }
      case '$flagRow':
        return this.pricingTable.flagRow(t, asString(node.label, 'label'), asFlag(arg))
      case '$audit':
        return this.pricingTable.auditCell(t, PLAN_LIMITS[asPlan(arg)].auditLogRetentionDays)
      case '$legal':
        return this.#legalEntry(arg, asString(node.label, 'label'), t)
      case '$tel':
        return `tel:${t(arg).replace(/\s/g, '')}`
      case '$mailto':
        return `mailto:${t(arg)}`
      case '$contactSubjects':
        return CONTACT_SUBJECTS.map((value) => ({ value, label: t(`${arg}${value}`) }))
      default:
        throw new Error(`Marketing content: unknown directive "${name}"`)
    }
  }

  #with(node: MarketingContentDirective): string[] {
    const sets = node.with ?? []
    if (!Array.isArray(sets)) throw new Error('Marketing content: "with" must be a list')
    return sets.map((set) => asString(set, 'with'))
  }

  /** Paramètres ICU des jeux nommés, fusionnés dans l'ordre. */
  #params(
    sets: string[],
    i18n: MarketingI18n,
    options: MarketingRenderOptions
  ): Record<string, string> {
    const params: Record<string, string> = {}
    for (const set of sets) {
      if (set === 'pricing') {
        const locale = options.pricingLocale ?? toAppLocale(i18n.locale, 'en')
        Object.assign(params, this.pricingTable.copyParams(locale))
      } else if (set === 'diagnosis') {
        // Le quota vient de la constante, jamais d'un nombre recopié dans le JSON (#454).
        params.count = String(PUBLIC_DIAGNOSIS_LIFETIME_LIMIT)
      } else if (set === 'year') {
        params.year = String(new Date().getFullYear())
      } else {
        throw new Error(`Marketing content: unknown param set "${set}"`)
      }
    }
    return params
  }

  #ref(path: string, i18n: MarketingI18n): string {
    const locale = toAppLocale(i18n.locale, 'en')
    const [head, ...rest] = path.split('.')

    if (head === 'paths' && rest.length === 1) {
      const page = rest[0]
      if (!Object.hasOwn(MARKETING_SLUGS, page)) {
        throw new Error(`Marketing content: unknown page "${page}"`)
      }
      return marketingPath(page as MarketingPage, locale)
    }
    if (path === 'contactFormHref') {
      return `${marketingPath('contact', locale)}#${CONTACT_FORM_ANCHOR}`
    }
    if (!Object.hasOwn(STATIC_REFS, path)) {
      throw new Error(`Marketing content: unknown ref "${path}"`)
    }
    return STATIC_REFS[path]
  }

  #legalEntry(
    field: string,
    labelKey: string,
    t: MarketingTranslate
  ): { [K in keyof LegalEntry]: string } {
    // L'e-mail de l'éditeur retombe sur la boîte support (#466).
    const entity: LegalEntity = { ...legalEntity, email: legalEntity.email || SUPPORT_EMAIL }
    if (!Object.hasOwn(entity, field)) {
      throw new Error(`Marketing content: unknown legal field "${field}"`)
    }
    const value = entity[field as keyof LegalEntity]
    return { label: t(labelKey), value: value.trim() || t('pending_value') }
  }
}

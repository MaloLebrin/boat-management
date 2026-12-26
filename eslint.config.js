import { configApp } from '@adonisjs/eslint-config'
import prettierConfig from 'eslint-config-prettier'
import pluginVue from 'eslint-plugin-vue'
import {
  COMPOSABLE_FILES,
  COMPOSABLE_MAX_LINES,
  COMPOSABLE_MAX_LINES_EXCEPTIONS,
  MAX_LINES_COUNTING,
  VUE_MAX_LINES,
  VUE_MAX_LINES_EXCEPTIONS,
} from './eslint_max_lines.js'

const MAX_LINES_EXCEPTIONS = Object.entries({
  ...VUE_MAX_LINES_EXCEPTIONS,
  ...COMPOSABLE_MAX_LINES_EXCEPTIONS,
})

/**
 * Pas de bascule `locale === 'fr'` côté backend (#863) — voir le bloc
 * `app/**\/*.ts` plus bas.
 */
const NO_LOCALE_FR_SWITCH = {
  selector:
    "BinaryExpression[operator=/^[!=]==?$/][right.type='Literal'][right.value='fr'], BinaryExpression[operator=/^[!=]==?$/][left.type='Literal'][left.value='fr']",
  message:
    "Pas de `locale === 'fr'` dans app/ : i18n.t() pour un texte, toAppLocale()/isAppLocale() pour normaliser une locale.",
}

/**
 * `text-white` sur un aplat `bg-brand` / `bg-accent` (#1189) : ces deux jetons
 * s'éclaircissent en thème sombre, le blanc y devient illisible. Les deux
 * classes sont cherchées dans une même chaîne, variantes comprises
 * (`hover:bg-brand hover:text-white`) ; `bg-brand-soft` n'est pas un aplat.
 */
const WHITE_ON_BRAND_CLASSES = [
  '(?=[^]*(?:^|[\\s:])bg-(?:brand|accent)(?:-hover)?(?:\\s|$))',
  '(?=[^]*(?:^|[\\s:])text-white(?:\\s|$))',
].join('')

const NO_WHITE_ON_BRAND = {
  selector: [
    `VLiteral[value=/^${WHITE_ON_BRAND_CLASSES}/]`,
    `Literal[value=/^${WHITE_ON_BRAND_CLASSES}/]`,
    `TemplateElement[value.raw=/^${WHITE_ON_BRAND_CLASSES}/]`,
  ].join(', '),
  message:
    'Pas de `text-white` sur `bg-brand`/`bg-accent` (illisible en thème sombre) : utiliser `text-on-brand` / `text-on-accent`.',
}

/**
 * Annuler l'envoi d'un `<Form>` Inertia depuis `@submit` (#1288) : le composant
 * envoie sa visite sans lire `defaultPrevented`, donc `preventDefault()` et
 * `.prevent` n'y bloquent rien — une suppression refusée partait quand même.
 * Seul le code écrit dans le template est vu, pas une fonction du script.
 * `rawName` distingue `<Form>` du `<form>` natif, où ces écritures sont correctes.
 */
const FORM_SUBMIT_LISTENER =
  "VElement[rawName='Form'] > VStartTag > VAttribute[directive=true][key.name.name='on'][key.argument.name='submit']"

const NO_PREVENT_DEFAULT_ON_INERTIA_FORM = {
  selector: [
    `${FORM_SUBMIT_LISTENER} MemberExpression[property.name='preventDefault']`,
    `${FORM_SUBMIT_LISTENER} > VDirectiveKey > VIdentifier.modifiers[name='prevent']`,
  ].join(', '),
  message:
    "`preventDefault()` dans le `@submit` d'un <Form> Inertia ne bloque pas l'envoi : utiliser `:on-before`, qui annule la visite en renvoyant `false`.",
}

const ORM_IN_CONTROLLER_MESSAGE =
  "Pas d'accès ORM dans un controller (#1066) : déplacer la requête dans un service (app/services/)."

/**
 * Accès ORM interdits dans `app/controllers` (#1066). Les méthodes du
 * controller (`this.save()`) et d'un service injecté (`this.xService.save()`)
 * ne sont pas visées : seul l'appel direct sur un modèle ou une instance l'est.
 */
const NO_ORM_IN_CONTROLLERS = [
  {
    // `Boat.query()`, `User.find(id)`, `PendingImport.create({...})`… — un nom
    // en PascalCase : une constante (`FLASH_BY_ERROR.find`) n'est pas un modèle.
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.object.type='Identifier'][callee.object.name=/^[A-Z][a-z]/][callee.property.name=/^(query|find|findOrFail|findBy|findByOrFail|findMany|findManyBy|create|createMany|createQuietly|createManyQuietly|firstOrCreate|firstOrNew|updateOrCreate|updateOrCreateMany|fetchOrCreateMany|fetchOrNewUpMany|truncate)$/]",
    message: ORM_IN_CONTROLLER_MESSAGE,
  },
  {
    // `user.load('organization')`, `boat.related('engines')`, `org.save()`…
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.property.name=/^(load|loadCount|loadAggregate|preload|related|refresh|save|saveQuietly|useTransaction)$/]:not([callee.object.type='ThisExpression']):not([callee.object.type='MemberExpression'][callee.object.object.type='ThisExpression'])",
    message: ORM_IN_CONTROLLER_MESSAGE,
  },
  {
    // `pending.delete()` — sans argument, pour laisser `map.delete(key)`.
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.property.name='delete'][arguments.length=0]:not([callee.object.type='ThisExpression']):not([callee.object.type='MemberExpression'][callee.object.object.type='ThisExpression'])",
    message: ORM_IN_CONTROLLER_MESSAGE,
  },
  {
    selector: "ImportDeclaration[source.value='@adonisjs/lucid/services/db']",
    message: ORM_IN_CONTROLLER_MESSAGE,
  },
]

const adonisConfig = configApp()
const tsParser = adonisConfig.find((c) => c.languageOptions?.parser)?.languageOptions?.parser

export default [
  ...adonisConfig,
  ...pluginVue.configs['flat/essential'].map((c) => {
    if (c.languageOptions?.parser?.meta?.name === 'vue-eslint-parser') {
      return {
        ...c,
        languageOptions: {
          ...c.languageOptions,
          parserOptions: { ...c.languageOptions.parserOptions, parser: tsParser },
        },
      }
    }
    return c
  }),
  {
    files: ['**/*.vue'],
    rules: {
      'max-lines': ['error', { max: VUE_MAX_LINES, ...MAX_LINES_COUNTING }],
      'vue/multi-word-component-names': 'off',
    },
  },
  {
    files: COMPOSABLE_FILES,
    rules: {
      'max-lines': ['error', { max: COMPOSABLE_MAX_LINES, ...MAX_LINES_COUNTING }],
    },
  },
  /**
   * Exceptions figées (#1065) : fichiers qui dépassaient déjà quand la règle
   * est devenue bloquante, chacun plafonné à sa taille de ce jour-là. Cliquet —
   * on retire un fichier ou on baisse son plafond, jamais l'inverse ; voir
   * `eslint_max_lines.js`.
   */
  ...MAX_LINES_EXCEPTIONS.map(([file, max]) => ({
    files: [file],
    rules: { 'max-lines': ['error', { max, ...MAX_LINES_COUNTING }] },
  })),
  {
    files: ['inertia/**/*.vue'],
    rules: {
      'vue/no-restricted-syntax': ['error', NO_WHITE_ON_BRAND, NO_PREVENT_DEFAULT_ON_INERTIA_FORM],
      /**
       * Navigation interne = `<Link>` (#533). Une ancre `<a href="/...">` brute
       * provoque un rechargement complet : bundle re-téléchargé, état client
       * perdu, layout persistant Inertia remonté pour rien.
       *
       * Exceptions légitimes, à marquer par un `eslint-disable-next-line` qui
       * en donne la raison : téléchargement ou export (une visite Inertia
       * afficherait le binaire comme une page) et ouverture en nouvel onglet
       * (`shouldIntercept()` d'Inertia ignore `target`, un `<Link>` ne sait
       * donc pas ouvrir un onglet).
       */
      'vue/no-restricted-static-attribute': [
        'error',
        {
          key: 'href',
          value: '/^\\//',
          element: 'a',
          message:
            'Navigation interne : utiliser <Link> (@adonisjs/inertia/vue) — une ancre brute recharge toute la page. <a> reste correct pour un lien externe, mailto:/tel:, un téléchargement ou un target="_blank" (ajouter alors un eslint-disable-next-line motivé).',
        },
      ],
      'vue/no-restricted-v-bind': [
        'error',
        {
          argument: 'href',
          element: 'a',
          message:
            'Navigation interne : utiliser <Link> (@adonisjs/inertia/vue) — une ancre brute recharge toute la page. <a> reste correct pour un lien externe, mailto:/tel:, un téléchargement ou un target="_blank" (ajouter alors un eslint-disable-next-line motivé).',
        },
      ],
    },
  },
  {
    files: ['inertia/**/*.ts', 'inertia/**/*.vue'],
    rules: {
      // Classes construites dans un script ; le template relève de
      // `vue/no-restricted-syntax`, qui ne lit que lui.
      'no-restricted-syntax': ['error', NO_WHITE_ON_BRAND],
      '@adonisjs/no-backend-import-in-frontend': [
        'error',
        {
          allowed: [
            '#shared/**',
            '../../shared/**',
            '../../../shared/**',
            '../../../../shared/**',
            '../../../../../shared/**',
            '../../../../../../shared/**',
          ],
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/shared/constants/demo', '#shared/constants/demo'],
              message:
                'shared/constants/demo uses process.env — backend only, never import in inertia/',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['app/**/*.ts'],
    rules: {
      /**
       * Pas de bascule `locale === 'fr'` côté backend (#863) : un texte vu par
       * l'utilisateur passe par `i18n.t()` (clé dans les deux locales), une
       * locale à normaliser par `toAppLocale()` / `isAppLocale()`
       * (`#shared/helpers/locale_path`). Ce motif fermait la porte à une
       * troisième langue et laissait des en-têtes CSV en français pour un
       * utilisateur anglophone.
       *
       * Exception : les fragments de prompt destinés au modèle IA, jamais
       * affichés tels quels — `eslint-disable-next-line` motivé.
       */
      'no-restricted-syntax': ['error', NO_LOCALE_FR_SWITCH],
    },
  },
  {
    files: ['app/controllers/**/*.ts'],
    rules: {
      /**
       * Controllers fins (#1066) : aucun accès ORM direct, la requête vit dans
       * un service (`app/services/`). Une config ESLint plus tardive remplace
       * la règle au lieu de la fusionner : le motif `locale === 'fr'` d'au-dessus
       * est donc repris ici.
       */
      'no-restricted-syntax': ['error', NO_LOCALE_FR_SWITCH, ...NO_ORM_IN_CONTROLLERS],
    },
  },
  prettierConfig,
]

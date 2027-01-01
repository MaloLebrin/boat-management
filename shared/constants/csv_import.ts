import type { BudgetEntryCategory } from '#shared/types/budget'
import type { BoatCsvHeader, ClientCsvHeader, ExpenseCsvHeader } from '#shared/types/csv'

/**
 * Plafond de lignes d'un import (#774).
 *
 * Le parse ne bornait rien : le validateur autorisait 5 Mo, soit plusieurs
 * dizaines de milliers de lignes, toutes parsées puis insérées en une seule
 * transaction. Ce plafond rend le comportement prévisible, et
 * `CSV_IMPORT_MAX_FILE_SIZE_MB` est calé dessus pour qu'une taille acceptée
 * par le validateur soit une taille réellement traitable — un `5mb` qui finit
 * systématiquement en refus est un piège.
 */
export const CSV_IMPORT_MAX_ROWS = 2_000
export const CSV_IMPORT_MAX_FILE_SIZE_MB = 2

/**
 * Au-delà de ce nombre de lignes (strictement), le `confirm` confie l'import
 * au job `ProcessCsvImport` (file `imports`, #934) au lieu de le jouer dans
 * la requête HTTP. Le demandeur est notifié à la fin.
 */
export const CSV_IMPORT_ASYNC_THRESHOLD = 500

/**
 * Une attente `queued` plus vieille que ça peut être annulée (#934) : le
 * worker est probablement arrêté, et sans cette sortie l'écran d'import
 * resterait bloqué.
 */
export const CSV_IMPORT_QUEUED_STALE_HOURS = 1

/**
 * Durée de conservation d'un import en échec (#1365), lignes comprises : la
 * même que celle d'un export. Au-delà, `PurgeFailedImports` le supprime.
 */
export const CSV_IMPORT_FAILED_RETENTION_DAYS = 7

/**
 * Lignes montrées par l'aperçu d'import : le décompte porte sur tout le
 * fichier, le tableau sur ces premières lignes. Affiché par le guide.
 */
export const CSV_IMPORT_PREVIEW_ROWS = 50

/** Taille des lots d'insertion — voir `importMaintenanceRows`. */
export const CSV_IMPORT_INSERT_CHUNK = 200

/** Extensions acceptées par le validateur d'upload : CSV et classeur Excel. */
export const CSV_IMPORT_EXTNAMES = ['csv', 'xlsx'] as const

/**
 * Alias d'en-têtes du type `expenses`, en clés **normalisées** (minuscules,
 * sans accent — voir `normalizeImportToken`) : « Libellé », « Coût » ou
 * « Catégorie » y correspondent sans être listés avec leurs accents. La
 * première colonne du fichier qui correspond à une clé canonique gagne.
 */
export const EXPENSE_HEADER_ALIASES: Record<ExpenseCsvHeader, readonly string[]> = {
  date: ['date'],
  label: ['label', 'libelle', 'intitule', 'titre', 'title', 'designation'],
  amount: ['amount', 'montant', 'prix', 'cost', 'cout', 'total'],
  category: ['category', 'categorie', 'type'],
  description: ['description', 'notes', 'note', 'commentaire', 'comment'],
}

/**
 * Valeurs acceptées dans la colonne catégorie, en clés normalisées. Le slug
 * lui-même est toujours accepté ; les libellés FR/EN usuels aussi.
 */
export const EXPENSE_CATEGORY_ALIASES: Record<string, BudgetEntryCategory> = {
  maintenance: 'maintenance',
  entretien: 'maintenance',
  reparation: 'maintenance',
  fuel: 'fuel',
  carburant: 'fuel',
  gasoil: 'fuel',
  essence: 'fuel',
  documents: 'documents',
  document: 'documents',
  papiers: 'documents',
  assurance: 'documents',
  insurance: 'documents',
  port: 'port',
  escale: 'port',
  mooring: 'port',
  marina: 'port',
  equipment: 'equipment',
  equipement: 'equipment',
  materiel: 'equipment',
  other: 'other',
  autre: 'other',
  autres: 'other',
  divers: 'other',
}

/** Formats de date acceptés pour une dépense, tels qu'affichés dans l'aide. */
export const IMPORT_DATE_FORMATS_HINT = 'YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY'

/**
 * Alias d'en-têtes du type `boats` (#872), en clés normalisées. Couvre les
 * intitulés usuels d'un tableur de flotte en français et en anglais.
 */
export const BOAT_HEADER_ALIASES: Record<BoatCsvHeader, readonly string[]> = {
  name: ['name', 'nom', 'nom du bateau', 'bateau', 'boat', 'boat name', 'navire'],
  manufacturer: ['manufacturer', 'marque', 'brand', 'constructeur', 'chantier', 'builder', 'make'],
  model: ['model', 'modele', 'type de bateau'],
  year_built: ['year_built', 'annee', 'annee de construction', 'year', 'year built', 'millesime'],
  length_m: ['length_m', 'longueur', 'longueur (m)', 'length', 'length (m)', 'loa'],
  registration_number: [
    'registration_number',
    'immatriculation',
    'registration',
    'registration number',
    'immat',
  ],
  hull_identification_number: [
    'hull_identification_number',
    'hin',
    'numero de coque',
    'hull id',
    'cin',
  ],
  home_port: ['home_port', "port d'attache", 'port', 'home port', 'port attache'],
}

/** Alias d'en-têtes du type `clients` (#872), en clés normalisées. */
export const CLIENT_HEADER_ALIASES: Record<ClientCsvHeader, readonly string[]> = {
  first_name: ['first_name', 'prenom', 'first name', 'firstname', 'given name'],
  last_name: ['last_name', 'nom', 'nom de famille', 'last name', 'lastname', 'surname'],
  email: ['email', 'e-mail', 'mail', 'courriel', 'adresse e-mail', 'adresse email'],
  phone: ['phone', 'telephone', 'tel', 'mobile', 'portable', 'phone number'],
  address: ['address', 'adresse', 'adresse postale'],
  notes: ['notes', 'note', 'commentaire', 'commentaires', 'comment', 'comments'],
  gdpr_consent: ['gdpr_consent', 'consentement', 'consentement rgpd', 'rgpd', 'gdpr', 'consent'],
}

/**
 * Valeurs de `gdpr_consent`, en clés normalisées. Le consentement doit être
 * **explicite** : vide vaut « non », toute autre valeur est une erreur de
 * ligne plutôt qu'un consentement supposé.
 */
export const CONSENT_YES_TOKENS: readonly string[] = [
  'oui',
  'yes',
  'y',
  'o',
  'true',
  'vrai',
  '1',
  'x',
]
export const CONSENT_NO_TOKENS: readonly string[] = ['', 'non', 'no', 'n', 'false', 'faux', '0']

/**
 * Bornes des colonnes du type `boats` (#872), reprises de
 * `createBoatValidator` (`app/validators/boat.ts`). Partagées : le parse les
 * applique et le guide d'import (`/settings/import/guide`) les affiche — une
 * seule source, le guide ne peut pas annoncer une autre limite que celle
 * appliquée.
 */
export const BOAT_IMPORT_LIMITS = {
  nameMin: 2,
  nameMax: 120,
  textMax: 120,
  identifierMax: 64,
  yearMin: 1800,
  yearMax: 2200,
  /** `boats.length_m` — au-delà, c'est une erreur d'unité (centimètres, pieds…). */
  lengthMaxM: 500,
} as const

/**
 * Bornes des colonnes du type `clients` (#872), reprises de
 * `createClientValidator` (`app/validators/client.ts`). Même usage que
 * `BOAT_IMPORT_LIMITS`.
 */
export const CLIENT_IMPORT_LIMITS = {
  nameMax: 100,
  emailMax: 255,
  phoneMax: 50,
  addressMax: 1000,
  notesMax: 5000,
} as const

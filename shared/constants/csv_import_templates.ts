import type { AppLocale } from '#shared/helpers/locale_path'
import type { CsvImportType } from '#shared/types/csv'

/**
 * Modèles téléchargeables de `/settings/import` (#872) : un classeur `.xlsx`
 * par type, en-têtes et une ligne d'exemple dans la langue de l'utilisateur.
 *
 * Les en-têtes FR des types tolérants (`expenses`, `boats`, `clients`) sont
 * des alias reconnus par le parse (`*_HEADER_ALIASES`, une fois normalisés) :
 * un modèle rempli puis renvoyé tel quel passe toujours. La maintenance garde
 * ses en-têtes canoniques, qu'elle exige à l'identique.
 */
export interface CsvImportTemplate {
  headers: readonly string[]
  example: readonly (string | number)[]
}

export const CSV_IMPORT_TEMPLATES: Record<CsvImportType, Record<AppLocale, CsvImportTemplate>> = {
  maintenance: {
    fr: {
      headers: ['date', 'title', 'subject', 'notes', 'engine_caption', 'sail_caption', 'cost'],
      example: ['2026-01-15', 'Vidange moteur', 'engine', '', 'Volvo D2-40', '', 350],
    },
    en: {
      headers: ['date', 'title', 'subject', 'notes', 'engine_caption', 'sail_caption', 'cost'],
      example: ['2026-01-15', 'Engine oil change', 'engine', '', 'Volvo D2-40', '', 350],
    },
  },
  expenses: {
    fr: {
      headers: ['Date', 'Libellé', 'Montant', 'Catégorie', 'Description'],
      example: ['15/01/2026', 'Antifouling', '350,00', 'entretien', 'Carénage annuel'],
    },
    en: {
      headers: ['date', 'label', 'amount', 'category', 'description'],
      example: ['2026-01-15', 'Antifouling', '350.00', 'maintenance', 'Annual haul-out'],
    },
  },
  boats: {
    fr: {
      headers: [
        'Nom',
        'Marque',
        'Modèle',
        'Année',
        'Longueur',
        'Immatriculation',
        'HIN',
        "Port d'attache",
      ],
      example: [
        'Albatros',
        'Bénéteau',
        'Oceanis 40.1',
        2019,
        '12,1',
        'SM 123456',
        'FR-BEN12345C919',
        'La Trinité-sur-Mer',
      ],
    },
    en: {
      headers: [
        'name',
        'manufacturer',
        'model',
        'year_built',
        'length_m',
        'registration_number',
        'hull_identification_number',
        'home_port',
      ],
      example: [
        'Albatross',
        'Beneteau',
        'Oceanis 40.1',
        2019,
        '12.1',
        'SM 123456',
        'FR-BEN12345C919',
        'Southampton',
      ],
    },
  },
  clients: {
    fr: {
      headers: ['Prénom', 'Nom', 'E-mail', 'Téléphone', 'Adresse', 'Notes', 'Consentement RGPD'],
      example: [
        'Camille',
        'Martin',
        'camille.martin@example.com',
        '06 12 34 56 78',
        '1 quai du Port, 56470 La Trinité-sur-Mer',
        'Client fidèle',
        'oui',
      ],
    },
    en: {
      headers: ['first_name', 'last_name', 'email', 'phone', 'address', 'notes', 'gdpr_consent'],
      example: [
        'Alex',
        'Smith',
        'alex.smith@example.com',
        '+44 7700 900123',
        '1 Harbour Road, Southampton',
        'Regular customer',
        'yes',
      ],
    },
  },
}

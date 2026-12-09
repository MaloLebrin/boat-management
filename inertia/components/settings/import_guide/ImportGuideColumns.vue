<script setup lang="ts">
import { computed } from 'vue'
import { useT } from '~/composables/use_t'
import {
  BOAT_HEADER_ALIASES,
  BOAT_IMPORT_LIMITS,
  CLIENT_HEADER_ALIASES,
  CLIENT_IMPORT_LIMITS,
} from '#shared/constants/csv_import'
import { CSV_IMPORT_TEMPLATES } from '#shared/constants/csv_import_templates'
import { toAppLocale } from '#shared/helpers/locale_path'
import { CSV_IMPORT_HEADERS, CSV_IMPORT_REQUIRED_HEADERS } from '#shared/types/csv'

/**
 * Tableau des colonnes d'un type de flotte dans le guide d'import (#872).
 * Colonnes, alias et bornes sont lus dans les constantes que le parse
 * applique : le guide ne peut pas annoncer une règle que l'import n'a pas.
 */
const props = defineProps<{ type: 'boats' | 'clients' }>()

const { t, locale } = useT()

const ALIASES: Record<'boats' | 'clients', Record<string, readonly string[]>> = {
  boats: BOAT_HEADER_ALIASES,
  clients: CLIENT_HEADER_ALIASES,
}

/** Paramètres ICU de la règle de chaque colonne, tirés des bornes partagées. */
const RULE_PARAMS: Record<string, Record<string, string>> = {
  'boats.name': {
    min: String(BOAT_IMPORT_LIMITS.nameMin),
    max: String(BOAT_IMPORT_LIMITS.nameMax),
  },
  'boats.manufacturer': { max: String(BOAT_IMPORT_LIMITS.textMax) },
  'boats.model': { max: String(BOAT_IMPORT_LIMITS.textMax) },
  'boats.year_built': {
    min: String(BOAT_IMPORT_LIMITS.yearMin),
    max: String(BOAT_IMPORT_LIMITS.yearMax),
  },
  'boats.length_m': { max: String(BOAT_IMPORT_LIMITS.lengthMaxM) },
  'boats.registration_number': { max: String(BOAT_IMPORT_LIMITS.identifierMax) },
  'boats.hull_identification_number': { max: String(BOAT_IMPORT_LIMITS.identifierMax) },
  'boats.home_port': { max: String(BOAT_IMPORT_LIMITS.textMax) },
  'clients.first_name': { max: String(CLIENT_IMPORT_LIMITS.nameMax) },
  'clients.last_name': { max: String(CLIENT_IMPORT_LIMITS.nameMax) },
  'clients.email': { max: String(CLIENT_IMPORT_LIMITS.emailMax) },
  'clients.phone': { max: String(CLIENT_IMPORT_LIMITS.phoneMax) },
  'clients.address': { max: String(CLIENT_IMPORT_LIMITS.addressMax) },
  'clients.notes': { max: String(CLIENT_IMPORT_LIMITS.notesMax) },
}

const rows = computed(() =>
  CSV_IMPORT_HEADERS[props.type].map((column) => ({
    column,
    required: CSV_IMPORT_REQUIRED_HEADERS[props.type].includes(column),
    aliases: (ALIASES[props.type][column] ?? []).join(', '),
    rule: t(
      `settings.importGuide.${props.type}.rules.${column}`,
      RULE_PARAMS[`${props.type}.${column}`] ?? {}
    ),
  }))
)

/** Exemple du modèle `.xlsx` de la langue courante — le fichier téléchargé. */
const template = computed(() => CSV_IMPORT_TEMPLATES[props.type][toAppLocale(locale.value)])
</script>

<template>
  <div class="space-y-4" :data-testid="`import-guide-columns-${type}`">
    <div class="overflow-x-auto rounded-lg border border-border">
      <table class="w-full text-left text-sm">
        <thead class="bg-surface-muted text-xs text-fg-muted uppercase">
          <tr>
            <th class="px-3 py-2">{{ t('settings.importGuide.columns.column') }}</th>
            <th class="px-3 py-2">{{ t('settings.importGuide.columns.required') }}</th>
            <th class="px-3 py-2">{{ t('settings.importGuide.columns.headers') }}</th>
            <th class="px-3 py-2">{{ t('settings.importGuide.columns.content') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr v-for="row in rows" :key="row.column" :data-testid="`column-${row.column}`">
            <td class="px-3 py-2 font-mono text-xs text-fg">{{ row.column }}</td>
            <td class="px-3 py-2" :class="row.required ? 'font-semibold text-fg' : 'text-fg-muted'">
              {{
                t(
                  row.required
                    ? 'settings.importGuide.columns.yes'
                    : 'settings.importGuide.columns.no'
                )
              }}
            </td>
            <td class="px-3 py-2 text-xs text-fg-muted">{{ row.aliases }}</td>
            <td class="px-3 py-2 text-fg-muted">{{ row.rule }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div>
      <p class="mb-2 text-sm font-semibold text-fg">
        {{ t('settings.importGuide.columns.example') }}
      </p>
      <div class="overflow-x-auto rounded-lg border border-border">
        <table class="w-full text-left text-xs" data-testid="import-guide-example">
          <thead class="bg-surface-muted text-fg">
            <tr>
              <th
                v-for="header in template.headers"
                :key="header"
                class="px-3 py-2 whitespace-nowrap"
              >
                {{ header }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td
                v-for="(cell, index) in template.example"
                :key="index"
                class="px-3 py-2 whitespace-nowrap text-fg-muted"
              >
                {{ cell }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

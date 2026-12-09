<script setup lang="ts">
import { computed } from 'vue'
import { useT } from '~/composables/use_t'
import { BOAT_HEADER_ALIASES, CLIENT_HEADER_ALIASES } from '#shared/constants/csv_import'
import { CSV_IMPORT_TEMPLATES } from '#shared/constants/csv_import_templates'
import { toAppLocale } from '#shared/helpers/locale_path'
import { CSV_IMPORT_HEADERS, CSV_IMPORT_REQUIRED_HEADERS } from '#shared/types/csv'

/**
 * Bloc « format attendu » de l'aide d'import pour les types de flotte (#872).
 * Colonnes et alias rendus depuis les constantes partagées, jamais en dur :
 * l'aide dit exactement ce que le parse accepte.
 */
const props = defineProps<{ type: 'boats' | 'clients' }>()

const { t, locale } = useT()

const ALIASES: Record<'boats' | 'clients', Record<string, readonly string[]>> = {
  boats: BOAT_HEADER_ALIASES,
  clients: CLIENT_HEADER_ALIASES,
}

/**
 * Exemple tiré du modèle `.xlsx` de la langue courante
 * (`CSV_IMPORT_TEMPLATES`) : l'aide montre exactement le fichier téléchargé,
 * en-têtes FR pour un utilisateur FR, EN sinon.
 */
const example = computed(() => {
  const template = CSV_IMPORT_TEMPLATES[props.type][toAppLocale(locale.value)]
  return [template.headers.join(';'), template.example.join(';')].join('\n')
})

const requiredColumns = computed(() => CSV_IMPORT_REQUIRED_HEADERS[props.type].join(', '))
const optionalColumns = computed(() =>
  CSV_IMPORT_HEADERS[props.type]
    .filter((column) => !CSV_IMPORT_REQUIRED_HEADERS[props.type].includes(column))
    .join(', ')
)

/** « name (nom, bateau…) · manufacturer (marque, brand…) · … » */
const headerAliases = computed(() =>
  CSV_IMPORT_HEADERS[props.type]
    .map((key) => {
      const aliases = (ALIASES[props.type][key] ?? []).filter((alias) => alias !== key)
      return aliases.length > 0 ? `${key} (${aliases.join(', ')})` : key
    })
    .join(' · ')
)

const notes = computed(() =>
  props.type === 'boats'
    ? ['boatsCatalog', 'boatsDuplicates', 'boatsQuota']
    : ['clientsDuplicates', 'clientsConsent']
)
</script>

<template>
  <div :data-testid="`help-format-${type}`">
    <p class="mb-2 font-semibold text-fg">
      {{
        t(
          type === 'boats'
            ? 'settings.import.help.formatTitleBoats'
            : 'settings.import.help.formatTitleClients'
        )
      }}
    </p>
    <pre class="overflow-x-auto rounded-lg bg-surface-muted p-3 text-xs text-fg">{{ example }}</pre>
    <p class="mt-2 text-fg-muted">
      <strong class="text-fg">{{ t('settings.import.help.requiredColumns') }}</strong>
      : {{ requiredColumns }}
    </p>
    <p class="text-fg-muted">
      <strong class="text-fg">{{ t('settings.import.help.optionalColumns') }}</strong>
      : {{ optionalColumns }}
    </p>
    <ul class="mt-2 space-y-1 text-fg-muted">
      <li>{{ t('settings.import.help.fleet.headerAliases', { headers: headerAliases }) }}</li>
      <li v-for="note in notes" :key="note">{{ t(`settings.import.help.fleet.${note}`) }}</li>
    </ul>
  </div>
</template>

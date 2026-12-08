<script setup lang="ts">
import { computed } from 'vue'
import { useT } from '~/composables/use_t'
import { BOAT_HEADER_ALIASES, CLIENT_HEADER_ALIASES } from '#shared/constants/csv_import'
import { CSV_IMPORT_HEADERS, CSV_IMPORT_REQUIRED_HEADERS } from '#shared/types/csv'

/**
 * Bloc « format attendu » de l'aide d'import pour les types de flotte (#872).
 * Colonnes et alias rendus depuis les constantes partagées, jamais en dur :
 * l'aide dit exactement ce que le parse accepte.
 */
const props = defineProps<{ type: 'boats' | 'clients' }>()

const { t } = useT()

const ALIASES: Record<'boats' | 'clients', Record<string, readonly string[]>> = {
  boats: BOAT_HEADER_ALIASES,
  clients: CLIENT_HEADER_ALIASES,
}

const EXAMPLES: Record<'boats' | 'clients', string> = {
  boats: `Nom;Marque;Modèle;Année;Longueur;Immatriculation
Albatros;Bénéteau;Oceanis 40.1;2019;12,1;SM 123456`,
  clients: `first_name;last_name;email;phone;gdpr_consent
Camille;Martin;camille.martin@example.com;06 12 34 56 78;oui`,
}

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
    <pre class="overflow-x-auto rounded-lg bg-surface-muted p-3 text-xs text-fg">{{
      EXAMPLES[type]
    }}</pre>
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

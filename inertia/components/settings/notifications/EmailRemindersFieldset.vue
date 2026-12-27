<script setup lang="ts">
import BaseCheckbox from '~/components/base/BaseCheckbox.vue'
import { useT } from '~/composables/use_t'

/**
 * Rappels par e-mail : échéances (#1317) et conseils (#1318) se coupent
 * séparément. Les échéances ne partent qu'aux admins, leur case n'est proposée
 * qu'à eux.
 */
defineProps<{ deadlinesAvailable: boolean }>()
const deadlines = defineModel<boolean>('deadlines', { required: true })
const lifecycle = defineModel<boolean>('lifecycle', { required: true })

const { t } = useT()
</script>

<template>
  <fieldset class="space-y-3 border-t border-border pt-4" data-testid="email-reminder-preferences">
    <legend class="text-sm font-semibold text-fg">
      {{ t('settings.notifications.reminders.title') }}
    </legend>
    <BaseCheckbox
      v-if="deadlinesAvailable"
      id="reminder-deadlines"
      v-model="deadlines"
      name="deadlineReminders"
      :hint="t('settings.notifications.reminders.deadlinesHint')"
    >
      {{ t('settings.notifications.reminders.deadlines') }}
    </BaseCheckbox>
    <BaseCheckbox
      id="lifecycle-emails"
      v-model="lifecycle"
      name="lifecycleEmails"
      :hint="t('settings.notifications.lifecycle.hint')"
    >
      {{ t('settings.notifications.lifecycle.label') }}
    </BaseCheckbox>
  </fieldset>
</template>

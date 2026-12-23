<script setup lang="ts">
import { computed } from 'vue'
import TagInput from '~/components/tags/TagInput.vue'
import { useFeatureFlags } from '~/composables/use_feature_flags'
import { useTagOptions } from '~/composables/use_tag_options'

/**
 * Champ de tags d'un formulaire `<Form>` (#1255) : `TagInput` et les champs
 * cachés qui portent sa valeur. Sans tag, un `tags` vide part quand même, sinon
 * le serveur ne verrait pas qu'on les a tous retirés. Flag `tags` coupé : rien
 * n'est affiché ni envoyé, les tags de l'objet ne changent pas.
 */
const props = defineProps<{
  id: string
  errors: Record<string, string | string[] | undefined>
}>()
const model = defineModel<string[]>({ required: true })

const { isEnabled } = useFeatureFlags()
const options = useTagOptions()

// Une erreur peut viser la liste (`tags`) ou un tag précis (`tags.3`).
const error = computed(() => {
  const key = Object.keys(props.errors).find((name) => name === 'tags' || name.startsWith('tags.'))
  const message = key === undefined ? undefined : props.errors[key]
  return Array.isArray(message) ? message[0] : message
})
</script>

<template>
  <div v-if="isEnabled('tags')">
    <TagInput :id="id" v-model="model" :options="options" :error="error" />
    <input v-if="model.length === 0" type="hidden" name="tags" value="" />
    <input v-for="name in model" :key="name" type="hidden" name="tags[]" :value="name" />
  </div>
</template>

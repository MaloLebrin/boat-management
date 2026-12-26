<script setup lang="ts">
import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  onUpdated,
  provide,
  ref,
  shallowReactive,
  useId,
  useTemplateRef,
  type ComputedRef,
} from 'vue'
import {
  describedByIds,
  FIELD_ARIA_KEY,
  FieldAside,
  focusFieldGroup,
  resolveFieldTarget,
} from '~/utils/field_aria'

const props = defineProps<{
  label?: string
  hint?: string
  error?: string
  htmlFor?: string
  /**
   * Ce que contient le slot, quand on le sait d'avance : un contrôle qui porte
   * `controlId`, ou un groupe nommé par `labelId`. Un autre contrôle posé à côté
   * (bouton d'unité, champ dans une case à cocher…) ne reprend alors pas cet id.
   */
  control?: 'single' | 'group'
}>()

/** Champ englobant, s'il y en a un : son aide / son erreur décrivent aussi ce contrôle. */
const parentField = inject(FIELD_ARIA_KEY, null)

/**
 * Ids de l'aide et de l'erreur (#959) : dérivés de l'id du contrôle quand il
 * est connu, sinon de `useId()` — stable entre le rendu serveur et
 * l'hydratation. Un champ imbriqué qui vise le même contrôle que son parent
 * (`<BaseField html-for="x"><BaseInput id="x" /></BaseField>`) retombe sur
 * `useId()` : deux blocs ne doivent pas partager un id.
 */
const uid = useId()
const baseId = computed(() =>
  props.htmlFor && props.htmlFor !== parentField?.baseId.value ? props.htmlFor : uid
)
const ownLabelId = computed(() => `${baseId.value}-label`)
const labelId = computed(() => (props.label ? ownLabelId.value : parentField?.labelId.value))
const hintId = computed(() => `${baseId.value}-hint`)
const errorId = computed(() => `${baseId.value}-error`)

const invalid = computed(() => Boolean(props.error) || Boolean(parentField?.invalid.value))
const describedBy = computed(() => {
  let own: string | undefined
  if (props.error) own = errorId.value
  else if (props.hint) own = hintId.value
  return describedByIds(own, parentField?.describedBy.value)
})

/**
 * Cible du libellé sans `htmlFor` (#1279). Au premier rendu, serveur compris,
 * c'est `controlId`, que porte le contrôle `Base*` du champ. Le contenu réel du
 * slot n'est connu qu'une fois monté : la cible est alors le premier champ
 * imbriqué, sinon le contrôle natif trouvé dans le slot.
 */
const nestedTargets = shallowReactive<ComputedRef<string | undefined>[]>([])
const content = useTemplateRef<HTMLElement>('content')
const mounted = ref(false)
const nativeTarget = ref<string>()
const needsGroup = ref(false)

const labelFor: ComputedRef<string | undefined> = computed(() => {
  if (props.htmlFor) return props.htmlFor
  if (props.control === 'group') return undefined
  if (props.control === 'single' || !mounted.value) return controlId.value
  return nestedTargets.length > 0 ? nestedTargets[0].value : nativeTarget.value
})

function register(target: ComputedRef<string | undefined>): ComputedRef<boolean> {
  nestedTargets.push(target)
  onBeforeUnmount(() => {
    nestedTargets.splice(nestedTargets.indexOf(target), 1)
  })
  return computed(() => !props.htmlFor && !props.control && nestedTargets[0] === target)
}

const inheritsControlId = parentField?.register(labelFor)
const controlId: ComputedRef<string> = computed(() => {
  if (props.htmlFor) return props.htmlFor
  return parentField && inheritsControlId?.value ? parentField.controlId.value : `${uid}-control`
})

function syncTarget() {
  if (!content.value || props.htmlFor || props.control || nestedTargets.length > 0) {
    needsGroup.value = false
    return
  }
  const target = resolveFieldTarget(content.value, `${uid}-native`)
  nativeTarget.value = target.controlId
  needsGroup.value = target.needsGroup
}

onMounted(() => {
  syncTarget()
  mounted.value = true
})
onUpdated(syncTarget)

function onLabelClick() {
  if (!labelFor.value && content.value) focusFieldGroup(content.value)
}

provide(FIELD_ARIA_KEY, { baseId, labelId, controlId, describedBy, invalid, register })
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div v-if="label || $slots['label-right']" class="flex items-baseline justify-between">
      <label
        v-if="label"
        :id="ownLabelId"
        :for="labelFor"
        class="text-sm font-semibold text-fg"
        @click="onLabelClick"
      >
        {{ label }}
      </label>
      <FieldAside><slot name="label-right" /></FieldAside>
    </div>
    <div
      ref="content"
      class="flex flex-col gap-1"
      :role="needsGroup ? 'group' : undefined"
      :aria-labelledby="needsGroup ? labelId : undefined"
    >
      <slot
        :control-id="controlId"
        :described-by="describedBy"
        :invalid="invalid"
        :label-id="labelId"
      />
      <p v-if="hint && !error" :id="hintId" class="text-xs text-fg-subtle">
        {{ hint }}
      </p>
      <p v-if="error" :id="errorId" class="text-xs font-medium text-danger" role="alert">
        {{ error }}
      </p>
    </div>
  </div>
</template>

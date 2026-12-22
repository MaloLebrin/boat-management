<script setup lang="ts">
import { computed } from 'vue'
import CsrfField from '~/components/auth/CsrfField.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import ContactFormSidebar from './ContactFormSidebar.vue'
import ContactPillGroup from './ContactPillGroup.vue'
import { useContactForm } from '~/composables/use_contact_form'
import { useSharedProps } from '~/composables/use_shared_props'
import { marketingPath, toAppLocale } from '#shared/helpers/locale_path'
import type { ContactFormInput, ContactSubjectOption } from '#shared/types/contact'

interface SidebarContact {
  icon: string
  label: string
  sub: string
  href: string
}

const props = defineProps<{
  anchorId: string
  action: string
  eyebrow: string
  title: string
  subjectLabel: string
  subjects: ContactSubjectOption[]
  fleetSizes: string[]
  firstNameLabel: string
  firstNamePlaceholder: string
  lastNameLabel: string
  lastNamePlaceholder: string
  emailLabel: string
  emailPlaceholder: string
  orgLabel: string
  orgPlaceholder: string
  fleetSizeLabel: string
  messageLabel: string
  messagePlaceholder: string
  privacyText: string
  privacyLinkLabel: string
  submitLabel: string
  sendingLabel: string
  successTitle: string
  successBody: string
  successNewLabel: string
  errorGeneric: string
  responseTime: string
  otherMeansTitle: string
  sidebarContacts: SidebarContact[]
  ctaTitle: string
  ctaSubtitle: string
  ctaButton: string
  sent: boolean
  previousInput: ContactFormInput | null
}>()

const shared = useSharedProps()
const privacyHref = computed(() => marketingPath('privacy', toAppLocale(shared.value.locale)))

const { form, hasErrors, isSent, submit, writeAnother } = useContactForm(props)

const fleetSizeOptions = computed(() =>
  props.fleetSizes.map((size) => ({ value: size, label: size }))
)

const inputClass =
  'w-full rounded-xl border bg-cream px-4 py-3 text-sm text-fg outline-none transition-colors focus:border-brand'
const labelClass = 'mb-1.5 block text-xs font-semibold uppercase tracking-widest text-fg-subtle'

function borderClass(error?: string) {
  return error ? 'border-danger' : 'border-bone'
}
</script>

<template>
  <!-- Pas de `.reveal` ici : il masque la section tant que Vue n'a pas pris la main (#1246). -->
  <section :id="anchorId" class="scroll-mt-24 bg-paper px-6 py-20 lg:px-8">
    <div class="mx-auto max-w-7xl">
      <div class="grid gap-12 lg:grid-cols-[1.4fr_1fr]">
        <!-- Form card -->
        <div class="rounded-2xl border border-bone bg-surface-elevated p-8 shadow-sm">
          <p class="font-mono text-xs font-semibold uppercase tracking-widest text-fg-subtle">
            {{ eyebrow }}
          </p>
          <h2 class="mt-2 font-display text-3xl leading-tight text-fg lg:text-4xl">{{ title }}</h2>

          <div v-if="isSent" class="mt-8 rounded-xl border border-mint-200 bg-mint-50 p-6">
            <p class="font-display text-2xl text-mint-700">{{ successTitle }}</p>
            <p class="mt-2 text-sm leading-relaxed text-mint-700">{{ successBody }}</p>
            <BaseButton variant="secondary" class="mt-5" @click="writeAnother">
              {{ successNewLabel }}
            </BaseButton>
          </div>

          <!-- `method`, `action` et `name` servent à l'envoi natif, avant l'hydratation
               (#1246) ; l'ancre ramène à la confirmation ou aux erreurs. -->
          <form
            v-else
            method="post"
            :action="`${action}#${anchorId}`"
            class="mt-8 space-y-5"
            @submit.prevent="submit"
          >
            <CsrfField />
            <input type="hidden" name="locale" :value="form.locale" />
            <!-- Subject pills -->
            <div>
              <p
                id="contact-subject-label"
                class="mb-3 text-xs font-semibold uppercase tracking-widest text-fg-subtle"
              >
                {{ subjectLabel }}
              </p>
              <ContactPillGroup
                v-model="form.subject"
                name="subject"
                labelledby="contact-subject-label"
                :options="subjects"
              />
              <p v-if="form.errors.subject" class="mt-2 text-xs text-danger">
                {{ form.errors.subject }}
              </p>
            </div>

            <!-- Name row -->
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label :class="labelClass" for="contact-first-name">{{ firstNameLabel }}</label>
                <input
                  id="contact-first-name"
                  v-model="form.firstName"
                  name="firstName"
                  type="text"
                  autocomplete="given-name"
                  :placeholder="firstNamePlaceholder"
                  :class="[inputClass, borderClass(form.errors.firstName)]"
                />
                <p v-if="form.errors.firstName" class="mt-1 text-xs text-danger">
                  {{ form.errors.firstName }}
                </p>
              </div>
              <div>
                <label :class="labelClass" for="contact-last-name">{{ lastNameLabel }}</label>
                <input
                  id="contact-last-name"
                  v-model="form.lastName"
                  name="lastName"
                  type="text"
                  autocomplete="family-name"
                  :placeholder="lastNamePlaceholder"
                  :class="[inputClass, borderClass(form.errors.lastName)]"
                />
                <p v-if="form.errors.lastName" class="mt-1 text-xs text-danger">
                  {{ form.errors.lastName }}
                </p>
              </div>
            </div>

            <!-- Email -->
            <div>
              <label :class="labelClass" for="contact-email">{{ emailLabel }}</label>
              <input
                id="contact-email"
                v-model="form.email"
                name="email"
                type="email"
                autocomplete="email"
                :placeholder="emailPlaceholder"
                :class="[inputClass, borderClass(form.errors.email)]"
              />
              <p v-if="form.errors.email" class="mt-1 text-xs text-danger">
                {{ form.errors.email }}
              </p>
            </div>

            <!-- Org + Fleet size -->
            <div class="grid grid-cols-[1.5fr_1fr] gap-4">
              <div>
                <label :class="labelClass" for="contact-org">{{ orgLabel }}</label>
                <input
                  id="contact-org"
                  v-model="form.organization"
                  name="organization"
                  type="text"
                  autocomplete="organization"
                  :placeholder="orgPlaceholder"
                  :class="[inputClass, borderClass(form.errors.organization)]"
                />
              </div>
              <div>
                <p id="contact-fleet-size-label" :class="labelClass">{{ fleetSizeLabel }}</p>
                <ContactPillGroup
                  v-model="form.fleetSize"
                  name="fleetSize"
                  labelledby="contact-fleet-size-label"
                  layout="row"
                  :options="fleetSizeOptions"
                />
              </div>
            </div>

            <!-- Message -->
            <div>
              <label :class="labelClass" for="contact-message">{{ messageLabel }}</label>
              <textarea
                id="contact-message"
                v-model="form.message"
                name="message"
                :placeholder="messagePlaceholder"
                rows="5"
                :class="['resize-y', inputClass, borderClass(form.errors.message)]"
              />
              <p v-if="form.errors.message" class="mt-1 text-xs text-danger">
                {{ form.errors.message }}
              </p>
            </div>

            <!-- Privacy -->
            <div>
              <label class="flex items-start gap-3 text-xs leading-relaxed text-fg-subtle">
                <input
                  v-model="form.consent"
                  name="consent"
                  type="checkbox"
                  class="mt-0.5 accent-navy-900"
                />
                <span>
                  {{ privacyText }}
                  <!-- eslint-disable vue/no-restricted-v-bind -- nouvel onglet : préserve le formulaire, <Link> ignore target -->
                  <a :href="privacyHref" target="_blank" rel="noopener" class="text-fg underline">{{
                    privacyLinkLabel
                  }}</a
                  >.
                  <!-- eslint-enable vue/no-restricted-v-bind -->
                </span>
              </label>
              <p v-if="form.errors.consent" class="mt-1 text-xs text-danger">
                {{ form.errors.consent }}
              </p>
            </div>

            <p v-if="hasErrors" class="text-sm text-danger">{{ errorGeneric }}</p>

            <BaseButton type="submit" class="w-full justify-center" :disabled="form.processing">
              {{ form.processing ? sendingLabel : submitLabel }}
            </BaseButton>
            <p class="text-center text-xs text-fg-subtle">{{ responseTime }}</p>
          </form>
        </div>

        <ContactFormSidebar
          :other-means-title="otherMeansTitle"
          :sidebar-contacts="sidebarContacts"
          :cta-title="ctaTitle"
          :cta-subtitle="ctaSubtitle"
          :cta-button="ctaButton"
        />
      </div>
    </div>
  </section>
</template>

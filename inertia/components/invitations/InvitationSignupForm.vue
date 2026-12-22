<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import { computed, ref } from 'vue'
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '#shared/constants/auth'
import CsrfField from '~/components/auth/CsrfField.vue'
import PasswordStrength from '~/components/auth/PasswordStrength.vue'
import SignupTermsCheckbox from '~/components/auth/signup/SignupTermsCheckbox.vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseFormErrorSummary from '~/components/base/BaseFormErrorSummary.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import { useT } from '~/composables/use_t'

/**
 * Inscription depuis une invitation (#1112). L'adresse est affichée en
 * lecture seule et n'est pas envoyée : le serveur prend celle de
 * l'invitation. Les champs reflètent `registerFromInvitationValidator`.
 */
const props = defineProps<{ email: string; token: string }>()

const { t } = useT()

/** Champs qui affichent leur propre erreur ; le reste va dans le résumé. */
const RENDERED_FIELDS = ['firstName', 'lastName', 'password', 'acceptTerms'] as const

const showPassword = ref(false)
const passwordValue = ref('')
const passwordType = computed(() => (showPassword.value ? 'text' : 'password'))
const passwordLengthVars = { min: PASSWORD_MIN_LENGTH, max: PASSWORD_MAX_LENGTH }
</script>

<template>
  <Form
    :action="{ url: '/invitations/register', method: 'post' }"
    #default="{ processing, errors }"
  >
    <CsrfField />
    <div class="flex flex-col gap-3.5">
      <p class="text-sm text-fg-muted">{{ t('invitations.accept.signup.intro') }}</p>

      <BaseFormErrorSummary
        :errors="errors"
        :handled-keys="RENDERED_FIELDS"
        :title="t('invitations.accept.signup.errorSummaryTitle')"
      />

      <input type="hidden" name="token" :value="props.token" />

      <BaseInput
        id="invitationEmail"
        type="email"
        :label="t('invitations.accept.signup.emailLabel')"
        :hint="t('invitations.accept.signup.emailHint')"
        :model-value="props.email"
        readonly
      />

      <div class="grid grid-cols-2 gap-2.5">
        <BaseInput
          id="firstName"
          name="firstName"
          :label="t('invitations.accept.signup.firstNameLabel')"
          autocomplete="given-name"
          required
          :errors="errors"
        />
        <BaseInput
          id="lastName"
          name="lastName"
          :label="t('invitations.accept.signup.lastNameLabel')"
          autocomplete="family-name"
          required
          :errors="errors"
        />
      </div>

      <div>
        <BaseInput
          id="password"
          name="password"
          :type="passwordType"
          autocomplete="new-password"
          :label="t('invitations.accept.signup.passwordLabel')"
          :hint="t('invitations.accept.signup.passwordHint', passwordLengthVars)"
          :minlength="PASSWORD_MIN_LENGTH"
          :maxlength="PASSWORD_MAX_LENGTH"
          required
          :errors="errors"
          :model-value="passwordValue"
          @update:model-value="passwordValue = $event"
        >
          <template #trailing>
            <BaseButton
              type="button"
              variant="ghost"
              size="sm"
              @click="showPassword = !showPassword"
            >
              {{
                showPassword
                  ? t('invitations.accept.signup.hidePassword')
                  : t('invitations.accept.signup.showPassword')
              }}
            </BaseButton>
          </template>
        </BaseInput>
        <PasswordStrength :value="passwordValue" />
      </div>

      <SignupTermsCheckbox :errors="errors" />

      <BaseButton type="submit" variant="primary" class="w-full" :disabled="processing">
        {{ t('invitations.accept.signup.submit') }}
      </BaseButton>
    </div>
  </Form>
</template>

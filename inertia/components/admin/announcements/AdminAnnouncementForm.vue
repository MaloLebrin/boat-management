<script setup lang="ts">
import { useForm } from '@inertiajs/vue3'
import { computed } from 'vue'
import BaseButton from '~/components/base/BaseButton.vue'
import BaseCard from '~/components/base/BaseCard.vue'
import BaseFormErrorSummary from '~/components/base/BaseFormErrorSummary.vue'
import BaseInput from '~/components/base/BaseInput.vue'
import BaseSelect from '~/components/base/BaseSelect.vue'
import BaseTextarea from '~/components/base/BaseTextarea.vue'
import { useT } from '~/composables/use_t'
import { ADMIN_ANNOUNCEMENTS_PATH } from '#shared/constants/admin'
import { ANNOUNCEMENT_MESSAGE_MAX_LENGTH } from '#shared/constants/announcement'
import { ADMIN_ANNOUNCEMENT_FIELDS, type AdminAnnouncementRow } from '#shared/types/admin'
import { ANNOUNCEMENT_AUDIENCES, ANNOUNCEMENT_KINDS } from '#shared/types/announcement'

/** Création ou modification d'une annonce plateforme (#1364). Dates à l'heure de Paris. */
const props = defineProps<{ announcement?: AdminAnnouncementRow }>()

const { t } = useT()

const form = useForm({
  kind: String(props.announcement?.kind ?? 'maintenance'),
  audience: String(props.announcement?.audience ?? 'all'),
  messageFr: props.announcement?.messageFr ?? '',
  messageEn: props.announcement?.messageEn ?? '',
  startsAt: props.announcement?.startsAt ?? '',
  endsAt: props.announcement?.endsAt ?? '',
})

const kindOptions = computed(() =>
  ANNOUNCEMENT_KINDS.map((value) => ({ value, label: t(`admin.announcements.kinds.${value}`) }))
)
const audienceOptions = computed(() =>
  ANNOUNCEMENT_AUDIENCES.map((value) => ({
    value,
    label: t(`admin.announcements.audiences.${value}`),
  }))
)
const messageHint = computed(() =>
  t('admin.announcements.form.messageHint', { max: String(ANNOUNCEMENT_MESSAGE_MAX_LENGTH) })
)

function submit() {
  if (props.announcement) form.put(`${ADMIN_ANNOUNCEMENTS_PATH}/${props.announcement.id}`)
  else form.post(ADMIN_ANNOUNCEMENTS_PATH)
}
</script>

<template>
  <BaseCard class="max-w-2xl">
    <form
      class="flex flex-col gap-4"
      data-testid="admin-announcement-form"
      @submit.prevent="submit"
    >
      <BaseFormErrorSummary
        :errors="form.errors"
        :handled-keys="ADMIN_ANNOUNCEMENT_FIELDS"
        :title="t('admin.announcements.form.errorSummary')"
      />
      <div class="grid gap-3 sm:grid-cols-2">
        <BaseSelect
          id="kind"
          v-model="form.kind"
          name="kind"
          :label="t('admin.announcements.form.kind')"
          :hint="t('admin.announcements.form.kindHint')"
          :options="kindOptions"
          required
          :errors="form.errors"
        />
        <BaseSelect
          id="audience"
          v-model="form.audience"
          name="audience"
          :label="t('admin.announcements.form.audience')"
          :hint="t('admin.announcements.form.audienceHint')"
          :options="audienceOptions"
          required
          :errors="form.errors"
        />
      </div>
      <BaseTextarea
        id="messageFr"
        v-model="form.messageFr"
        name="messageFr"
        :rows="3"
        :label="t('admin.announcements.form.messageFr')"
        :hint="messageHint"
        :maxlength="ANNOUNCEMENT_MESSAGE_MAX_LENGTH"
        required
        :errors="form.errors"
      />
      <BaseTextarea
        id="messageEn"
        v-model="form.messageEn"
        name="messageEn"
        :rows="3"
        :label="t('admin.announcements.form.messageEn')"
        :hint="messageHint"
        :maxlength="ANNOUNCEMENT_MESSAGE_MAX_LENGTH"
        required
        :errors="form.errors"
      />
      <div class="grid gap-3 sm:grid-cols-2">
        <BaseInput
          id="startsAt"
          v-model="form.startsAt"
          name="startsAt"
          type="datetime-local"
          :label="t('admin.announcements.form.startsAt')"
          :hint="t('admin.announcements.form.timeZoneHint')"
          required
          :errors="form.errors"
        />
        <BaseInput
          id="endsAt"
          v-model="form.endsAt"
          name="endsAt"
          type="datetime-local"
          :label="t('admin.announcements.form.endsAt')"
          :hint="t('admin.announcements.form.timeZoneHint')"
          required
          :errors="form.errors"
        />
      </div>
      <p v-if="announcement" class="text-sm text-fg-muted">
        {{ t('admin.announcements.form.editNotice') }}
      </p>
      <div class="flex justify-end">
        <BaseButton
          type="submit"
          :disabled="form.processing"
          data-testid="admin-announcement-submit"
        >
          {{
            announcement ? t('admin.announcements.form.save') : t('admin.announcements.form.create')
          }}
        </BaseButton>
      </div>
    </form>
  </BaseCard>
</template>

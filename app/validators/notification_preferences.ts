import vine from '@vinejs/vine'

const channels = vine.object({
  inApp: vine.boolean(),
  push: vine.boolean(),
  email: vine.boolean(),
})

/** Matrice familles × canaux de `/settings/notifications` (#888). */
export const updateNotificationPreferencesValidator = vine.create({
  families: vine.object({
    fleet: channels.clone(),
    rental: channels.clone(),
    billing: channels.clone(),
    team: channels.clone(),
    ai: channels.clone(),
  }),
  quietHours: vine.boolean(),
  emailDigest: vine.boolean(),
  timezone: vine.string().trim().minLength(1).maxLength(64),
  // Rapports de flotte par e-mail (#871), envoyés seulement s'ils sont proposés.
  weeklyDigest: vine.boolean().optional(),
  monthlyReport: vine.boolean().optional(),
  // Conseils et relances (#1318) : absents, le réglage reste.
  lifecycleEmails: vine.boolean().optional(),
  // Rappels d'échéance (#1317), même règle.
  deadlineReminders: vine.boolean().optional(),
})

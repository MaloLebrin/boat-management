import SendReminderEmails from '#jobs/send_reminder_emails'
import PurgeAuditLogs from '#jobs/purge_audit_logs'
import PurgeProcessedStripeEvents from '#jobs/purge_processed_stripe_events'
import PurgeExpiredTokens from '#jobs/purge_expired_tokens'
import PurgePublicFormData from '#jobs/purge_public_form_data'
import PurgeExpiredExports from '#jobs/purge_expired_exports'
import PurgeFailedImports from '#jobs/purge_failed_imports'
import ResetAiTokenUsage from '#jobs/reset_ai_token_usage'
import ResetDemoData from '#jobs/reset_demo_data'
import GenerateMooringContractInvoices from '#jobs/generate_mooring_contract_invoices'
import MarkOverdueInvoices from '#jobs/mark_overdue_invoices'
import SendInvoiceReminders from '#jobs/send_invoice_reminders'
import SendFreePeriodReminders from '#jobs/send_free_period_reminders'
import ScanFleetNotifications from '#jobs/scan_fleet_notifications'
import GenerateAiSuggestions from '#jobs/generate_ai_suggestions'
import ReconcileMedia from '#jobs/reconcile_media'
import SyncExternalCalendars from '#jobs/sync_external_calendars'
import PurgeInstrumentPairings from '#jobs/purge_instrument_pairings'
import PurgeFailedQueueJobs from '#jobs/purge_failed_queue_jobs'
import PurgeTelemetrySamples from '#jobs/purge_telemetry_samples'
import PurgeTrashedBoats from '#jobs/purge_trashed_boats'
import PurgeDeletedAccounts from '#jobs/purge_deleted_accounts'
import PurgeDeletedOrganizations from '#jobs/purge_deleted_organizations'
import SendNotificationDigests from '#jobs/send_notification_digests'
import SendWeeklyFleetDigests from '#jobs/send_weekly_fleet_digests'
import SendMonthlyFleetReports from '#jobs/send_monthly_fleet_reports'

await SendReminderEmails.schedule({})
  .cron('0 8 * * *')
  .timezone('Europe/Paris')
  .id('daily-reminder-emails')
  .run()

await PurgeAuditLogs.schedule({})
  .cron('0 3 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-audit-logs')
  .run()

// À 02:00, avant la purge des journaux d'audit : deux suppressions de masse
// qui ne se marchent pas dessus, sur une table sans jointure.
await PurgeProcessedStripeEvents.schedule({})
  .cron('0 2 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-processed-stripe-events')
  .run()

// Les deux purges de rétention (#775) passent avant celles de 02:00 et 03:00 :
// quatre suppressions de masse qui ne se marchent pas dessus, chacune sur ses
// propres tables. Minuit et minuit trente, plutôt que 01:00, pour ne pas
// croiser le `ResetAiTokenUsage` mensuel.
await PurgeExpiredTokens.schedule({})
  .cron('0 0 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-expired-tokens')
  .run()

await PurgePublicFormData.schedule({})
  .cron('30 0 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-public-form-data')
  .run()

// À 01:30 : les exports générés en arrière-plan (#879) ne survivent pas à
// leur expiration — le fichier est en base et peut porter des données clients.
await PurgeExpiredExports.schedule({})
  .cron('30 1 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-expired-exports')
  .run()

// À 01:45 : un import CSV en échec (#1365) garde les lignes du fichier sept
// jours, le temps que le support puisse le relancer.
await PurgeFailedImports.schedule({})
  .cron('45 1 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-failed-imports')
  .run()

// À 01:15 : les relevés d'instruments (#992) sont la table la plus volumineuse ;
// avant les exports de 01:30, sans croiser le reset mensuel de 01:00.
await PurgeTelemetrySamples.schedule({})
  .cron('15 1 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-telemetry-samples')
  .run()

// Appairages de boîtier Signal K (#1032) : un code expiré ne sert plus à rien,
// et chaque ligne porte un libellé d'appareil saisi par un tiers non authentifié.
await PurgeInstrumentPairings.schedule({})
  .cron('20 1 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-instrument-pairings')
  .run()

// À 01:25, entre les appairages (01:20) et les exports (01:30) : les jobs en
// échec ne survivent pas à leur rétention (#1159), même dans une file où plus
// rien n'échoue — la queue ne les élague qu'au prochain échec.
await PurgeFailedQueueJobs.schedule({})
  .cron('25 1 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-failed-queue-jobs')
  .run()

await ResetAiTokenUsage.schedule({})
  .cron('0 1 1 * *')
  .timezone('Europe/Paris')
  .id('monthly-reset-ai-token-usage')
  .run()

await ResetDemoData.schedule({})
  .cron('0 4 * * *')
  .timezone('Europe/Paris')
  .id('daily-reset-demo-data')
  .run()

// À 05:45, avant le passage en retard de 06:00 : les brouillons des contrats
// d'amarrage échus sont prêts à l'ouverture de la capitainerie (#891).
await GenerateMooringContractInvoices.schedule({})
  .cron('45 5 * * *')
  .timezone('Europe/Paris')
  .id('daily-generate-mooring-contract-invoices')
  .run()

await MarkOverdueInvoices.schedule({})
  .cron('0 6 * * *')
  .timezone('Europe/Paris')
  .id('daily-mark-overdue-invoices')
  .run()

// À 06:30, après le passage en retard de 06:00 : les relances partent sur des
// statuts à jour, avant l'ouverture des bureaux (#878).
await SendInvoiceReminders.schedule({})
  .cron('30 6 * * *')
  .timezone('Europe/Paris')
  .id('daily-send-invoice-reminders')
  .run()

// À 09:15, en heures de bureau : le rappel de fin de période offerte (#1144)
// part une seule fois par période, à la personne qui ajoutera la carte.
await SendFreePeriodReminders.schedule({})
  .cron('15 9 * * *')
  .timezone('Europe/Paris')
  .id('daily-send-free-period-reminders')
  .run()

await ScanFleetNotifications.schedule({})
  .cron('0 7 * * *')
  .timezone('Europe/Paris')
  .id('daily-scan-fleet-notifications')
  .run()

// À 05:00, avant le scan de notifications de 07:00 : les notifications
// « nouvelles suggestions IA » partent avec la fournée du matin.
await GenerateAiSuggestions.schedule({})
  .cron('0 5 * * *')
  .timezone('Europe/Paris')
  .id('daily-generate-ai-suggestions')
  .run()

// Le dimanche à 03:30, après la purge des journaux d'audit de 03:00 et avant
// la remise à zéro de la démo de 04:00 : médias orphelins et compteurs de
// stockage réconciliés une fois par semaine (#859).
await ReconcileMedia.schedule({})
  .cron('30 3 * * 0')
  .timezone('Europe/Paris')
  .id('weekly-reconcile-media')
  .run()

// Toutes les 30 minutes : les calendriers externes importés (#880) bloquent
// les dates d'une location prise sur une autre plateforme.
await SyncExternalCalendars.schedule({})
  .cron('*/30 * * * *')
  .timezone('Europe/Paris')
  .id('sync-external-calendars')
  .run()

// À 04:15, après la remise à zéro de la démo de 04:00 : la purge physique des
// bateaux en corbeille depuis 30 jours (#858) ne croise pas ce reset.
await PurgeTrashedBoats.schedule({})
  .cron('15 4 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-trashed-boats')
  .run()

// Suppressions en libre-service (#886), après la corbeille des bateaux : les
// comptes au terme de leur rétractation à 04:30, les organisations au terme
// de leur période de grâce à 04:45 (Stripe, Cloudinary, puis données).
await PurgeDeletedAccounts.schedule({})
  .cron('30 4 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-deleted-accounts')
  .run()

await PurgeDeletedOrganizations.schedule({})
  .cron('45 4 * * *')
  .timezone('Europe/Paris')
  .id('daily-purge-deleted-organizations')
  .run()

// Résumé quotidien des e-mails de notification (#888) : horaire, chaque
// passage sert les utilisateurs pour qui il est 8h dans leur propre fuseau.
await SendNotificationDigests.schedule({}).cron('5 * * * *').id('hourly-notification-digests').run()

// Rapports de flotte par e-mail (#871). Le lundi à 07:30, après le scan de
// notifications de 07:00 : la synthèse de la semaine. Le 1er du mois à 08:30,
// après les relances de 08:00 : le rapport du mois écoulé, PDF joint.
await SendWeeklyFleetDigests.schedule({})
  .cron('30 7 * * 1')
  .timezone('Europe/Paris')
  .id('weekly-fleet-digests')
  .run()

await SendMonthlyFleetReports.schedule({})
  .cron('30 8 1 * *')
  .timezone('Europe/Paris')
  .id('monthly-fleet-reports')
  .run()

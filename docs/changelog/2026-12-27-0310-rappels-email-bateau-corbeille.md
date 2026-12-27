# 2026-12-27 — Rappels par e-mail : un bateau dans la corbeille ne les bloque plus (#1321)

- **Cause.** Un bateau dans la corbeille garde ses tâches ouvertes et ses documents, mais n'est plus chargé avec eux. `ReminderEmailService` lisait alors le nom d'un bateau absent : le job `SendReminderEmails` échouait, et les rappels suivants ne partaient plus, pour toutes les organisations.
- **Correctif.** Les tâches en retard, la maintenance moteur, les inspections et les documents qui expirent écartent les bateaux dans la corbeille dès la requête. Un bateau restauré retrouve ses rappels.
- **Tests.** `tests/integration/services/reminder_email_trash.spec.ts` : pour chaque rappel, un bateau dans la corbeille ne déclenche rien et l'autre organisation est prévenue.

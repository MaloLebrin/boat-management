# 2026-12-31 — Rappel de la veille aux équipiers : calculé à l'heure de Paris (#1355)

Le rappel `crew.assignment_reminder` et les horaires écrits dans les notifications aux équipiers dépendaient du fuseau du serveur. La production tourne en `TZ=Europe/Paris` : le défaut n'y était pas visible, et la correction n'y change rien.

- **Cause.** `CrewPlanningService.sendDayBeforeReminders` calculait « demain » dans le fuseau de l'instant reçu. Sur un serveur en UTC, un départ entre 00:00 et 02:00 à Paris l'été (01:00 l'hiver) était rappelé l'avant-veille, puis plus du tout la veille. Le résultat dépendait aussi du moment où le job tournait : `OrganizationJobFanOutService.referenceTime` rend un instant dans le fuseau du serveur le jour même, mais à Paris pour un job rejoué un autre jour.
- **Correctif.** « Demain » est un jour de Paris, comme pour `reservation.starts_tomorrow`. Les horaires de départ et de retour de `crew.assigned` et `crew.assignment_reminder` sont formatés à l'heure de Paris (`DEFAULT_NOTIFICATION_TIMEZONE`).
- **Tests.** `crew_reminder_paris_day.spec.ts` : départ juste après minuit à Paris, été et hiver, instant en UTC ou à Paris, bornes du jour, job rejoué après minuit, horaires en français et en anglais. Deux tests existants prennent désormais le lendemain de Paris : sinon ils échoueraient en fin de soirée UTC.

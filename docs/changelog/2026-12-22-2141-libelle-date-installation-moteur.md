# 2026-12-22 — Date d'installation d'un moteur : libellés anglais corrigés (#1247)

En anglais, la date saisie comme « Manufacturing date » dans le formulaire moteur s'affichait ensuite « Installed in 2026 » sur la fiche.

- **Cause.** Sur un moteur, `manufacturedAt` désigne l'installation à bord. Le français le disait partout ; deux libellés anglais parlaient encore de fabrication.
- **Correctif.** `boats.engines.fields.manufacturedAt` devient « Installation date » et `boats.engines.mfg` devient « Installed on ». Le français, la colonne et les clés ne changent pas.
- **Hors périmètre.** La date d'une voile ou d'un gréement reste une date de fabrication, dans les deux langues.
- **Tests.** `tests/inertia/engine_installation_date_i18n.spec.ts`.

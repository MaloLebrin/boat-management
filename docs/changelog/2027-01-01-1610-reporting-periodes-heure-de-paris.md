# 2027-01-01 — Reporting : sorties et locations comptées à l'heure de Paris (#1371)

Une sortie ou une location commençant juste après minuit à Paris le premier jour d'une période était rattachée à la période précédente, pour une heure l'hiver et deux l'été. Une location de 1 000 € du 1er au 3 janvier comptait ainsi 20,83 € en décembre.

- **Cause.** `FleetReportingService` comparait des horodatages (`starts_at`, `ends_at`, `departed_at`) à des jours que PostgreSQL lit à minuit UTC, et le prorata des locations découpait les mois à minuit UTC.
- **Correctif.** Les bornes SQL et le prorata partent des mêmes instants, minuit à Paris (`periodStart`, `periodEndExclusive`, `shared/helpers/reporting.ts`). Le rapport `/reports`, son export CSV, le widget « Marge du mois », le rapport mensuel par e-mail et l'outil du copilote en profitent, puisqu'ils lisent ce service.
- **Changement d'heure.** Les jours loués sont des jours civils : de 10 h à 10 h le lendemain compte un jour, et mars comme octobre font 31 jours. Le prix se répartit selon ces jours.
- **Inchangé.** `invoices.paid_at` et les dates de coûts sont des dates simples : elles ne dépendent d'aucun fuseau.
- **Tests.** Dates fixes : passage d'année, hiver, été, changements d'heure de mars et d'octobre. Les locations du jeu de référence vont désormais de minuit à minuit à Paris.

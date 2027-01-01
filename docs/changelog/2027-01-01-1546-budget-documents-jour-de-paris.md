# 2027-01-01 — Budget : un document sans date d'émission est compté au jour de Paris (#1369)

Un document sans date d'émission est compté à sa date de création. Créé entre minuit et 1 h (2 h l'été) à Paris le premier jour d'un mois ou d'une année, il tombait dans la période précédente.

- **Cause.** `created_at` est un horodatage et la session PostgreSQL est en UTC : `EXTRACT` et `to_char` y lisaient le mois et l'année en UTC, alors que l'application travaille à l'heure de Paris (#1356).
- **Correctif.** La date comptable d'un document est `issued_at`, sinon le jour de `created_at` à Paris (`DOCUMENT_COST_DATE_SQL`, `app/utils/paris_day.ts`). Elle sert à la page budget, aux dépenses du tableau de bord (`BudgetService`) et au reporting financier de flotte (`FleetReportingService`), qui avait le même défaut. `issued_at` est une date simple : elle n'est pas décalée.
- **Vérifié.** Les autres colonnes lues par `EXTRACT` ou `to_char` dans `app/` sont de type `date` : elles ne dépendent d'aucun fuseau.
- **Tests.** Dates fixes : passage d'année, passage de mois l'été, document émis un 1er janvier, dans les deux services.

# 2026-12-30 — Tests : dates relatives figées au chargement du fichier (#1354)

`scan_trash.spec.ts` a fait échouer la CI de `main` à 00:06, heure de Paris. Aucun changement de comportement de l'app : seuls des tests sont modifiés.

- **Cause.** Japa charge tous les fichiers d'une suite avant de lancer le premier test. « Demain », calculé dans une constante de module avant minuit, désignait déjà aujourd'hui quand le test s'exécutait. Le service était correct.
- **Correctif.** `scan_trash.spec.ts` calcule « demain » dans le test et passe le même instant au service. Le test du rappel J-1 des équipiers y raisonne aussi au jour de Paris, quel que soit le fuseau du processus.
- **Même défaut ailleurs.** Trois autres specs échouaient avec une horloge simulée et sont corrigées de la même façon : `ai_fleet_context_service.spec.ts` (minuit, processus à l'heure de Paris), `admin/ai_usage.spec.ts` (changement de mois) et `boats/csv_export_contract.spec.ts` (Nouvel An).
- **Collision avec la date du jour.** `pdf_render_snapshot.spec.ts` échouait toute la journée du 31/12/2026 : il remplace la date du jour par `<today>` dans le rendu, et le filtre « Au 2026-12-31 » de ses données tombait ce jour-là. L'horloge est désormais figée pendant la génération, sur une date absente des données ; les fixtures ne changent pas.
- **Vérifiées, inchangées.** `dashboard_attention_service.spec.ts` et `fleet_digest_service.spec.ts` figent aussi une date, mais la transmettent au service : elles passent minuit sans échouer.
- **Tests.** Les six specs, processus en UTC puis en `Europe/Paris`, à 12:00 UTC, à 23:30 UTC et avec un passage de minuit entre le chargement et l'exécution (jour ordinaire et Nouvel An).

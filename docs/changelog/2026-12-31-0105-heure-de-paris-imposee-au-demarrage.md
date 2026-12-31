# 2026-12-31 — Heure de Paris imposée au démarrage (#1356)

L'application raisonne à l'heure de Paris, mais rien ne le garantissait : tout dépendait de la variable `TZ` du serveur. En `UTC` (valeur de `.env.example`), « aujourd'hui » restait la veille entre minuit et 1 h l'hiver, 2 h l'été, et les heures des PDF étaient décalées d'autant.

- **Correctif.** `start/time_zone.ts` pose `process.env.TZ` à `Europe/Paris` (`APP_TIME_ZONE`, `shared/constants/time_zone.ts`). C'est le premier import de `bin/server.ts`, `bin/console.ts` et `bin/test.ts` : serveur web, planificateur, workers et commandes `ace` sont couverts par une seule ligne chacun, sans toucher aux appels à `DateTime.now()`.
- **Portée.** `Date`, `Intl`, Luxon et le pilote `pg`. Un `TZ` écrit dans `.env` est ignoré. L'image `node:24-alpine` n'a pas besoin de `tzdata`.
- **Saisies date + heure corrigées.** Sur un serveur à Paris, réservations, sorties (départ, arrivée, journal de bord), incidents et états des lieux étaient enregistrés 1 h trop tôt l'hiver, 2 h l'été : `start/validator.ts` livre un `DateTime` dans le fuseau du process, que `toUtcFromLocalInput` (#452) ne ramenait pas à l'heure murale, si bien que le décalage du serveur s'ajoutait à celui du navigateur. Le défaut existait déjà avec `TZ=Europe/Paris` et restait invisible en CI, en UTC. Le helper ne dépend plus du fuseau du process.
- **Données existantes.** Aucune n'est modifiée. Les saisies date + heure déjà enregistrées avec un décalage le gardent, seules les nouvelles sont justes. Les colonnes sont des `timestamptz` ou des `date` : aucune ne change de sens.
- **Production.** Déjà en `TZ=Europe/Paris` : la correction des saisies est le seul effet visible.
- **Inchangé.** Les calculs explicitement en UTC (`toUTC()`, `{ zone: 'utc' }`), les flux iCal, et le rendu serveur des instants, toujours en UTC jusqu'à la fin de l'hydratation.
- **Tests.** Process lancé avec `TZ=UTC`, été et hiver, juste après minuit à Paris, avec un `.env` en `TZ=UTC`, et commande `ace` réelle. Cinq specs reposaient sur un process en UTC : `promo_code_service`, `subscription_transformer`, `paris_day`, `subscription_discount_sync` et `reset_password`.
- **Documentation.** `.env.example`, `docs/dev/hosting.md`, `docs/dev/setup.md`, `docs/dev/testing.md`, `docs/domain/reservations-and-pricing.md`.

# Domaine — Instruments de bord via Signal K (#986, socle #988)

## Objectif fonctionnel

Acquérir sans saisie les données des instruments d'un bateau (moteur, position, énergie, réservoirs, environnement, alarmes) depuis un serveur **Signal K** à bord. La PWA lit le serveur sur le Wi-Fi du bord, sous-échantillonne, puis envoie des **lots** à FleetAi. Ce document décrit le **socle backend** (PR 1). La bibliothèque client (PR 2), l'onglet (PR 3), la synchronisation métier (PR 4), les graphiques (PR 5), les alertes (PR 6, #993) et le plugin qui pousse (PR 7) viennent ensuite. Décisions D1–D9 : `docs/architecture/instruments-epic-986.md`.

## Plan

`canConnectInstruments` : Starter non, Pro et Entreprise oui (capacité de tier pure, comme l'inventaire #892). Les routes passent par `requireModulePlan({ feature: 'instruments' })` : un Starter est renvoyé vers `/settings/billing` avec `flash.quota.instrumentsExceeded`.

## Routes (`start/routes/instruments.ts`, auth + plan)

| Méthode | Pattern                                            | Nom                                   | Policy (`InstrumentSourcePolicy`) |
| ------- | -------------------------------------------------- | ------------------------------------- | --------------------------------- |
| PUT     | `/boats/:boatId/instrument-source`                 | `boats.instrumentSource.upsert`       | `manage` (`instruments.manage`)   |
| DELETE  | `/boats/:boatId/instrument-source`                 | `boats.instrumentSource.destroy`      | `manage`                          |
| POST    | `/boats/:boatId/telemetry`                         | `boats.telemetry.store`               | `ingest` (`boats.edit`)           |
| POST    | `/boats/:boatId/instrument-source/ingest-token`    | `boats.instrumentIngestToken.store`   | `manage` (#994)                   |
| DELETE  | `/boats/:boatId/instrument-source/ingest-token`    | `boats.instrumentIngestToken.destroy` | `manage` (#994)                   |
| POST    | `/api/instruments/ingest`                          | `api.instruments.ingest`              | jeton Bearer de la source (#994)  |
| POST    | `/boats/:boatId/instrument-source/pairing`         | `boats.instrumentPairing.store`       | `manage` (#1032)                  |
| PATCH   | `/boats/:boatId/instrument-devices/:deviceId/tags` | `boats.instrumentDevices.updateTags`  | `boats.edit`, flag `tags` (#1329) |
| POST    | `/api/instruments/pairing`                         | `api.instruments.pairing.store`       | aucune, limiteur par IP (#1032)   |
| POST    | `/api/instruments/pairing/poll`                    | `api.instruments.pairing.poll`        | `deviceCode`, limiteur par IP     |

`view` (`boats.view`) couvre la lecture. `instruments.manage` est une capacité **admin seulement** : un member lit les jauges et pousse la télémétrie, mais ne branche pas de serveur.

- **Source** : `baseUrl` est validée par `normalizeInstrumentBaseUrl` (`https?://hôte[:port]`, rien d'autre) et normalisée en origine. `token` absent conserve le jeton, `null` ou vide l'efface. Succès : flash `success` et retour.
- **Télémétrie** : succès **sans flash** (un lot toutes les cinq minutes ne doit pas toaster) et `redirect().back()`. Refus métier : `flash('error')` et retour. Le lot est accepté ou refusé **en entier**.

## Ingestion (`TelemetryIngestService.ingest(source, batch, { origin })`)

Entrée unique, agnostique du transport (D1) : le contrôleur Inertia de la PWA l'appelle avec `origin: 'pwa'`, le futur contrôleur `/api` du plugin avec `'plugin'`. Les effets métier sont des listeners de l'event `TelemetryIngested` (`app/events/`).

1. `prepare` : la source est celle du lot et est activée ; ≤ 500 échantillons (`TELEMETRY_MAX_BATCH_SIZE`) ; chemin dans la liste blanche ; `recordedAt` lisible et pas plus de 5 minutes dans le futur (D9) ; `value` fini et dans la plage de `numeric(14,4)` pour un chemin numérique, `valueJson` pour un chemin structuré.
2. Insertion par tranches de 100 : `INSERT … ON CONFLICT (source_id, path, recorded_at) DO NOTHING RETURNING id`. Le nombre de lignes rendues donne `accepted`, la différence `ignored` (D4).
3. `touchLastSeen` (date posée, `lastError` effacé), journal, puis event.

Erreurs (`app/exceptions/instrument_errors.ts`) : `InstrumentSourceNotFoundError`, `InstrumentSourceDisabledError`, `InvalidInstrumentBaseUrlError`, `TelemetryBatchTooLargeError`, `TelemetryPathNotAllowedError`, `TelemetryRecordedAtInvalidError`, `TelemetryValueOutOfRangeError`, `TelemetryValueKindMismatchError`.

### Contrat du lot (`TelemetryBatchPayload`, aussi celui du plugin — #994)

```json
{
  "sourceId": 12,
  "batchId": "6b0f6f6e-…",
  "samples": [
    { "path": "propulsion.port.revolutions", "recordedAt": "2026-10-19T09:55:00Z", "value": 41.67 },
    {
      "path": "navigation.position",
      "recordedAt": "2026-10-19T09:55:00Z",
      "valueJson": { "latitude": 43.29, "longitude": 5.37 }
    }
  ]
}
```

Valeurs en **SI** (D8) : `revolutions` en Hz, `runTime` en secondes, niveaux et charge en ratio, vitesses en m/s, températures en K, angles en rad, pressions en Pa. `recordedAt` est l'horloge du **client** (D9).

## Chemins acceptés

Liste blanche fermée `INSTRUMENT_PATH_CATALOG` (`shared/constants/instruments.ts`) : `propulsion.<id>.*`, `navigation.*`, `electrical.batteries.<id>.*`, `tanks.<type>.<id>.*`, `environment.*`, `notifications.<chemin>` (valeur structurée). `isAllowedTelemetryPath()` en est le prédicat, partagé avec le client.

Catalogue étendu en #1006 (spécification Signal K 1.7, clés `vessels.<id>`), toujours pour le bateau lui-même (`vessels.self`) :

| Famille       | Chemins ajoutés                                                                                                                                                                                                                                        | Affichage       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- |
| Moteur        | `propulsion.<id>.oilTemperature`, `exhaustTemperature`, `coolantPressure`, `boostPressure`, `engineLoad`, `alternatorVoltage`                                                                                                                          | °C, bar, %, V   |
| Navigation    | `navigation.log`, `navigation.trip.log`                                                                                                                                                                                                                | NM              |
| Énergie       | `batteries.<id>.capacity.timeRemaining`, `.stateOfHealth` ; `solar.<id>.panelVoltage\|panelCurrent\|current` ; `chargers.<id>.voltage\|current` ; `inverters.<id>.dc.voltage\|dc.current\|ac.realPower`                                                | h, %, V, A, W   |
| Réservoirs    | `tanks.<type>.<id>.currentVolume`                                                                                                                                                                                                                      | L               |
| Environnement | `wind.speedOverGround`, `wind.angleTrueGround`, `wind.directionMagnetic`, `outside.relativeHumidity`, `inside.temperature`, `inside.relativeHumidity`, `inside.<zone>.temperature\|relativeHumidity` (`engineRoom`, `refrigerator`…), `tide.heightNow` | kn, °, %, °C, m |

Le vent réel (`wind.speedTrue`, `angleTrueWater`) et apparent (`speedApparent`, `angleApparent`) étaient déjà au catalogue. Nouvelles unités d'affichage : `NM` (mètres ÷ 1852) et `W`. La catégorie « Batteries » de l'onglet devient « Énergie ». **Pas encore pris en charge** (hors flux `vessels.self`, voir l'issue de suivi) : les prévisions météo (API Weather de Signal K v2, via un plugin fournisseur) et l'AIS (autres contextes `vessels.urn:mrn:imo:mmsi:*`).

## Fiche bateau et CSP

`BoatsController.show()` charge la source **dans la réponse initiale** (la CSP doit déjà être ouverte à l'arrivée de la page) quand le plan l'autorise, puis `applyInstrumentCsp` relit l'en-tête posé par Shield et ajoute `https://hôte:port wss://hôte:port` à `connect-src` (plus `http://` et `ws://` hors production). Sans en-tête (test) ou sans source activée, rien ne change. La valeur est sûre parce que `baseUrl` est une origine validée.

La prop différée `instruments` (groupe `instruments`, jamais `null`, #478) porte `{ source, latest, recent, can }` :

- `source` : la ligne et son jeton **en clair seulement pour qui peut ingérer** (`boats.edit`, D3), sinon `token: null` ; jamais dans le HTML initial ;
- `latest` : dernière valeur de chaque chemin (`DISTINCT ON (path)`) ;
- `recent` : points numériques des 60 dernières minutes par chemin ;
- `can` : `{ manage, ingest }`.

Sans le flag de plan, la prop résout `{ source: null, latest: [], recent: {}, can }`.

## File hors-ligne

L'action `INGEST_TELEMETRY_ACTION` (`ingest-telemetry`) est enfilée par `use_telemetry_sync` (PR 2, #989) en mode **silencieux** (`silent: true`, voir [`offline-queue.md`](offline-queue.md)). Le contrôleur d'ingestion pose `rejectedType = ingest-telemetry` avec le flash `error` sur tout refus métier : l'action part dans `failed` au lieu d'être supprimée comme un succès.

## Client (PR 2, #989) — `inertia/lib/signalk/` et composables

Bibliothèque pure, sans Vue : `WebSocket` et `fetch` sont injectés.

| Fichier                | Rôle                                                                                                                                                                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `types.ts`             | `SignalKDelta`, `SignalKUpdate`, `SubscriptionSpec`, états `idle \| connecting \| open \| reconnecting \| closed \| error`, clés d'erreur `unreachable \| unauthorized \| tls \| protocol`                                                                                                             |
| `client.ts`            | `createSignalKClient` : découverte `GET /signalk`, sonde `GET …/vessels/self`, `WebSocket(…/stream?subscribe=none&token=…)` puis abonnement, heartbeat 20 s, repli plafonné à 30 s                                                                                                                     |
| `probe.ts`             | `isMixedContent`, `needsFullReloadForCsp`, `inventoryFromVessel` (pur) et `probeSignalKServer({ baseUrl, token, pageProtocol, fetch, preflight? })` : adresse → découverte → `vessels/self` → inventaire (moteurs, batteries, réservoirs, position). `preflight` valide l'adresse sans requête (#1019) |
| `units.ts`             | SI → affichage : m/s→nœuds, K→°C, rad→°, ratio→%, Pa→bar, s→h, **Hz→tr/min**, `toDisplayUnit(unité du catalogue, valeur)`                                                                                                                                                                              |
| `path_catalog.ts`      | cadence par chemin (`intervalS`, `last \| mean \| max`) et abonnements générés depuis le catalogue partagé (jokers `propulsion.*.runTime`)                                                                                                                                                             |
| `sample_normalizer.ts` | delta → échantillons du catalogue ; écarte `null`, non-finis, chemins inconnus et autres navires ; réduit position et alarmes                                                                                                                                                                          |
| `aggregator.ts`        | une valeur par chemin et par fenêtre, datée au début de la fenêtre (**horloge du client**, D9) ; hors-ligne fenêtres de 5 min ; `coarsen` fond les plus anciens lots en demi-heures                                                                                                                    |
| `instrument_store.ts`  | fenêtre en cours + lots gardés, dans IndexedDB `fleetide-instruments` (survit à un rechargement)                                                                                                                                                                                                       |

Points tirés des mesures du spike (#985) :

- un serveur `--securityenabled` sans compte répond 401 en REST mais **ouvre le WebSocket sans émettre de delta** : le client sonde le REST avant le flux et s'arrête sur `unauthorized` ;
- **contenu mixte (#1019)** : avec l'option `pageProtocol: 'https:'` et une adresse `http:` hors `localhost`/`127.0.0.1`, le client passe en `error`/`mixed_content` sans émettre aucune requête ni reconnexion ; `discoverSignalK` et `probeVesselsSelf` sont partagées avec la sonde `probe.ts` ;
- la découverte renvoie des URL `http://`/`ws://` : le client en garde le chemin mais reprend l'origine configurée (sinon contenu mixte en HTTPS) ;
- `policy: fixed` avec une période par chemin ramène le débit du serveur à celui conservé (12 deltas/s en `instant`) ; les alarmes restent `instant`.

Composables :

- `InstrumentProbeErrorKey` (`shared/types/instruments.ts`) : `invalid_url | mixed_content | unreachable | unauthorized | tls | protocol` ; `SignalKErrorKey` en dérive sans `invalid_url`.
- `use_instrument_stream` : valeurs les plus récentes par chemin, état de connexion, `staleSince` (`staleAfterS`, 120 s par défaut), Screen Wake Lock, **coupure du flux page masquée** et reprise au retour. Aucun effet côté serveur.
- `use_telemetry_sync` : agrège puis envoie. **En ligne** : `router.post` avec `only: ['instruments']` (la redirection ne rend que la prop différée). **Hors-ligne ou échec transitoire** : `enqueue` silencieux, un lot par demi-heure hors-ligne. À 96 lots de télémétrie en attente, les nouveaux lots sont fondus et gardés en mémoire/IndexedDB plutôt qu'empilés. Un refus ou une erreur de validation n'est pas renvoyé : le même lot donnerait le même refus.

## Onglet « Instruments » (PR 3, #990)

Visible en Pro et Entreprise (`effectiveQuotas.canConnectInstruments`), groupe `navigation`, après Position. Il lit la prop différée `instruments` (groupe `instruments`, skeleton tant qu'elle manque) et s'organise ainsi :

- **Admin** (`instruments.manage`) : formulaire de la source (adresse, jeton en écriture seule, contexte, activation) et retrait confirmé.
- **Membre** (`boats.edit`) : reçoit le jeton, ouvre le flux et envoie les lots tant que l'écran est ouvert.
- **Lecteur** (sans `boats.edit`) : dernières valeurs connues seulement, sans flux ni jeton.
- **Hors flux** : les jauges restent alimentées par `latest` (« dernière valeur connue, date »), avec un badge « périmé » au-delà de deux minutes ; en direct, le flux remplace la valeur du serveur.

L'acquisition ne tourne que l'onglet ouvert : le flux est coupé quand la page passe en arrière-plan. « Préparer la traversée » pré-charge `?tab=instruments` quand le plan l'ouvre, ce qui permet de rouvrir l'onglet hors-ligne avec les dernières valeurs et le jeton en cache.

**Réserve — go/no-go iOS.** La matrice contenu mixte mesurée sur téléphone (document d'épopée, « Encore ouvert ») n'était pas consignée à l'ouverture de cette PR. L'onglet reste utile quel que soit le résultat (dernières valeurs, historique, configuration), mais le flux depuis un iPhone dépend de cette mesure : un serveur à certificat de confiance (nom DNS) est le seul chemin sans manipulation sur l'appareil.

### Assistant « Connecter mon bateau » (#1023)

`setup/InstrumentSetupWizard.vue` (dossier `inertia/components/boats/show/tabs/instruments/setup/`) remplace `InstrumentEmptyState` pour qui a `can.manage` ; le lecteur garde l'état vide. Une source déjà connectée à l'ouverture de l'onglet masque l'assistant (bouton « Rouvrir »).

- **Progression dérivée** (`use_instrument_setup.ts`) : matériel (choix ou source existante) → chemin (choix, ou déduit : jeton de plugin → `plugin`, source seule → `app`) → connexion (`lastSeenAt` ≤ 10 min, ou flux ouvert avec une source) → moteurs reliés (tous ont un `instrumentKey`, ou aucun moteur) → terminé. Stockage : `localStorage` `fleetai:instrument-setup:<boatId>` = `{ hardware, path, dismissed, pendingTest }`, lu au montage seulement, sous `try/catch`.
- **Chemin plugin** : `PUT instrument-source` (adresse par défaut `http://signalk.local:3000` si vide — la colonne `base_url` est NOT NULL), `POST …/ingest-token`, commande `signalkPluginInstallCommand(origin, jeton)`. L'attente du premier lot relance `router.reload({ only: ['instruments'] })` toutes les 10 s, 10 min au plus ; succès quand `source.lastSeenAt` dépasse l'instant d'ouverture.
- **Chemin application** : pré-vol `probeSignalKServer({ preflight: true })` (adresse invalide / contenu mixte, sans réseau), `PUT`, puis sonde complète. Une nouvelle origine impose un rechargement complet (CSP par document, D10) : le drapeau `pendingTest` relance la sonde au retour.
- **Moteurs** : `PATCH /boats/:boatId/engines/:engineId/instrument-key` (`{ instrumentKey }`, `null` détache) ; identifiants proposés = `propulsion.<id>` des dernières valeurs + inventaire de la sonde.
- **Lien public** : `inertia/lib/signalk/install_page.ts` (`installSignalKPath`) (sur `MARKETING_SLUGS.installSignalK`, #1022).
- Le formulaire de source et la carte du plugin sont sous un `<details>` « Paramètres avancés ».

## Synchronisation métier (PR 4, #991)

`TelemetryIngested` est écouté par `OnTelemetryIngested` (`app/listeners/`), enregistré dans `start/events.ts`. Un lot entièrement rejoué (`accepted === 0`) est ignoré ; une panne de synchro est journalisée et **jamais propagée** à l'ingestion (les échantillons sont déjà écrits). Le listener lit la **dernière valeur en base** de chaque chemin utile (`TelemetryReadService.latestForPaths`) : un lot reçu en retard ne peut pas ramener le bateau en arrière.

### Heures moteur (`EngineHoursSyncService`, D6)

`boat_engines.instrument_key` (unique par bateau, saisi dans le formulaire moteur — un segment `[A-Za-z0-9_-]`, 40 caractères max) désigne le `<id>` de `propulsion.<id>.runTime`. `instrument_run_time_s` est la **base** du dernier `runTime` synchronisé. Décision (`decideRunTimeSync`) :

| Situation                    | Effet                                                                                              |
| ---------------------------- | -------------------------------------------------------------------------------------------------- |
| pas de base                  | pose la base, `hours` inchangé (le compteur absolu du calculateur n'est jamais copié dans `hours`) |
| `runTime` < base             | reset du calculateur : re-base, `hours` inchangé, warning journalisé                               |
| ≥ 1 h entière depuis la base | `hours += floor((runTime − base)/3600)`, base avancée de `n × 3600` (le reliquat attend)           |
| sinon                        | rien                                                                                               |

L'écriture passe par `BoatEngineService.incrementHoursFromInstruments` (monotone, sans utilisateur) dans une transaction avec verrou de ligne : deux lots simultanés ne comptent pas deux fois la même heure. Changer l'`instrument_key` d'un moteur efface sa base ; une clé déjà prise sur le bateau est refusée (`BoatEngineInstrumentKeyTakenError`, flash `flash.engine.instrumentKeyTaken`). `runTime` négatif ou non fini : ignoré.

**Liaison sans le formulaire complet (#1020).** `PATCH /boats/:boatId/engines/:engineId/instrument-key` (corps `{ instrumentKey: string | null }`, même regex et même plafond que le formulaire) relie ou détache un moteur — `null` ou chaîne vide détache. Droit `boats.edit` ; `BoatEngineService.setInstrumentKey` partage avec `update` la vérification d'unicité et la remise à zéro de la base `instrument_run_time_s` (uniquement si la clé change). Réponse : redirection vers le referer avec flash `flash.engine.instrumentKeySaved`, ou `flash.engine.instrumentKeyTaken` si la clé est déjà prise. Sert à l'assistant d'installation (#1023), qui reçoit `engines` dans `BoatShowTabInstruments`.

### Position et journal (`PositionSyncService`)

Sur `navigation.position` (valeur `{ latitude, longitude }` validée : finie, |lat| ≤ 90, |lon| ≤ 180), avec SOG (m/s → nœuds) et COG (rad → °) les plus récents :

- `BoatPositionService.storeInstrumentPosition` : fix plus ancien que la ligne `kind='position'` ouverte → ignoré ; ligne ouverte, **rafraîchie il y a moins de 5 min** et **à moins de 100 m** (`haversineDistanceMeters`) → **mise à jour en place** ; sinon `closeOpenOfKind('position')` puis insertion `source: 'gps'` (`startedAt` = horloge du client). Réglages dans `shared/constants/instrument_sync.ts`.
- Sortie `in_progress` (et fix postérieur au départ) : un `navigation_log_entries` **toutes les 10 min** au plus, `source: 'instruments'`, avec cog/sog, `twd_deg` (`environment.wind.directionTrue`), `twa_deg` (`environment.wind.angleTrueWater`) et `weather_snapshot` (`depthM`, `waterTemperatureC`, `windSpeedKn` quand connus).

### Interface

- Formulaire moteur : champ « Identifiant instruments » (`instrumentKey`).
- Clôture de trajet : `NavigationLogCloseForm` préremplit `engineHoursEnd` avec les heures du moteur tenu par les instruments (moteur unique, ou celui choisi) ; un moteur à saisie manuelle n'écrase pas ce qui est tapé.
- Journal : badge « Instruments » sur les points automatiques.

## Historique et rétention (PR 5, #992)

- `TelemetryReadService.series(boat, paths, range, now?)` : moyenne par seau `date_bin` (origine fixe `2000-01-01 UTC`, les bornes ne glissent pas d'une requête à l'autre). Plages (`TELEMETRY_SERIES_RANGES`) : `1h` → seaux d'1 min, `24h` → 15 min, `7d` → 1 h. Seul `value` (numérique) est agrégé ; le seau en cours est inclus.
- Prop **optionnelle** `instrumentSeries` de `boats.show` (`inertia.optional`) : absente de la visite, servie par `router.reload({ only: ['instrumentSeries'], data: { range, paths } })`. `parseSeriesQuery` (`shared/helpers/instruments.ts`) ignore plage inconnue, chemins hors catalogue ou non numériques ; 6 chemins maximum. Sans le flag de plan ou sans demande valide : `{ range: '24h', series: {} }`, jamais `null`.
- Interface : `InstrumentHistoryPanel.vue` (sélecteur de plage, cases par mesure, une courbe par mesure — pas d'axe double) + `InstrumentLineChart.vue` (chart.js, couleurs lues dans les tokens par `useChartPalette`, suit le thème). Valeurs converties en unité d'affichage côté client.
- Rétention : `TelemetryRetentionService.purgeExpired()` appelé par le job `PurgeTelemetrySamples` (cron `15 1 * * *`). Durées par plan dans `TELEMETRY_SAMPLE_RETENTION_DAYS` (`shared/constants/data_retention.ts`) : starter 30 j (bateau rétrogradé), pro 90 j, entreprise 365 j — à revoir avec le coût de stockage réel.

## Alertes et anomalies (PR 6, #993)

- **Règles intégrées** (`BUILTIN_ALERT_RULES`, `shared/constants/instrument_alerts.ts`, toujours actives, seuils en SI) : état de charge batterie < 20 % (retour à 25 %), température liquide de refroidissement moteur > 95 °C (retour à 90 °C), profondeur sous quille < 1,5 m (retour à 2 m), niveau de réservoir carburant < 15 % (retour à 20 %), tension batterie < 11,8 V (retour à 12,1 V), pression d'huile moteur < 1 bar (retour à 1,3 bar), régime moteur > 3 500 tr/min (retour à 3 300), et toute alarme Signal K `notifications.*` à l'état `alarm` ou `emergency` (levée au retour à un autre état).
- **Règles de l'admin** (`boat_instrument_alert_rules`, droit `instruments.manage`) : un chemin numérique concret, un opérateur `lt`/`gt`, un seuil, une marge de retour (hystérésis) et une gravité `warning`/`critical`. Le formulaire saisit seuil et marge dans l'**unité d'affichage** du chemin (°C, %, nœuds…) ; `InstrumentAlertRuleService` les convertit en SI (`displayToSi`, `hysteresisToSi` — la marge est un écart, sans le décalage du kelvin). Unique `(boat_id, path, operator)`, 20 règles par bateau (`INSTRUMENT_ALERT_MAX_RULES_PER_BOAT`). Modifier ou désactiver une règle ferme ses alertes ouvertes ; la supprimer supprime ses alertes.
- **Évaluation** : fonction pure `evaluateAlerts` (`shared/helpers/instrument_alerts.ts`), appliquée à l'identique côté serveur et côté client. Une alerte est **ouverte** quand la valeur franchit le seuil, **maintenue** (dernière valeur rafraîchie) tant qu'elle n'est pas revenue au-delà de `seuil ± marge`, puis **levée** (`cleared_at`, la ligne reste en historique). Une seule alerte ouverte par `(bateau, règle, chemin)` — index unique partiel `WHERE cleared_at IS NULL` ; deux évaluations simultanées n'en ouvrent qu'une.
- **Serveur** : le listener `OnTelemetryIngested` appelle `InstrumentAlertService.evaluate(source, paths)` (après les heures moteur et la position, dans son propre `try/catch`). Il lit la dernière valeur de chaque chemin du lot, les règles actives et les alertes ouvertes, applique les transitions et notifie. Un lot rejoué (`accepted === 0`) n'évalue rien.
- **Client** (retour immédiat à bord, hors ligne) : `use_instrument_stream` accepte `alertRules` (règles intégrées + règles actives, `alertRuleSpecs`) et évalue chaque delta ; `localAlerts` contient les alertes détectées à bord. L'onglet les fusionne avec `openAlerts` du serveur (`mergeInstrumentAlerts`, le serveur fait foi) et marque les alertes locales « Détectée à bord ».
- **Notifications** : `instrument.alert_opened` (`warning` pour une règle `warning`, `error` pour `critical`) et `instrument.alert_cleared` (`success`), famille `fleet`, toute l'équipe (`staffOf`, sans le rôle propriétaire), `actionUrl` `/boats/:id?tab=instruments`. L'ouverture est **poussable** (`PUSHABLE_NOTIFICATION_TYPES`), la levée reste in-app. Les préférences de la famille « Flotte » s'appliquent.
- **Interface** : `InstrumentAlertsList.vue` (alertes ouvertes), `InstrumentAlertRulesEditor.vue` (admin, sous la liste), pastille du nombre d'alertes sur l'onglet Instruments (`instrumentAlertCount` de `useBoatShowTabs`), ligne « Instrument » dans « À traiter » du tableau de bord (`DashboardAttentionService.fetchInstrumentAlerts`, `counts.instrumentAlerts`, gravité `critical` → danger).
- **Routes** : `POST /boats/:boatId/instrument-alert-rules`, `PUT …/:ruleId`, `DELETE …/:ruleId` (redirections Inertia, plan Pro/Entreprise). Lecture : `rules` et `openAlerts` dans la prop différée `instruments`. Audit : `boat.instrument_alert_rule_update` / `_delete`.
- Limites connues : la fusion client ne lève pas une alerte du serveur que le flux voit revenir à la normale (le serveur la lève au prochain lot) ; la pastille de groupe « Navigation » affiche la première pastille disponible (incidents avant instruments).

## Plugin Signal K — `POST /api/instruments/ingest` (PR 7, #994)

Repli universel sans navigateur (D1) : un plugin installé sur le serveur Signal K du bord pousse lui-même les lots. Le plugin vit **hors de ce dépôt** : [MaloLebrin/signalk-fleetai](https://github.com/MaloLebrin/signalk-fleetai) (paquet npm `signalk-fleetai`, **version minimale `0.1.0`**, #1024) ; son brief côté FleetAi et le lot type qu'il envoie sont dans `docs/architecture/signalk-fleetai-plugin-brief.md` et `tests/fixtures/signalk_plugin_batch.json` (test de contrat dans `telemetry_ingest.spec.ts`). Ce qui suit est son contrat.

- **Jeton par bateau.** Un admin le génère depuis la carte « Plugin Signal K » de l'onglet (`POST /boats/:boatId/instrument-source/ingest-token`). Il est tiré au hasard (32 octets, préfixe `fai_ing_`), **affiché une seule fois** (flash `instrumentIngestToken`, partagé dans `page.props.flash`) ; la base ne garde que son **sha256** (`boat_instrument_sources.ingest_token_hash`, unique, `serializeAs: null`) et la date d'émission. Régénérer remplace — donc révoque — l'ancien ; `DELETE` le révoque. Une source sans jeton refuse tout appel plugin.
- **Requête.** `POST {APP_URL}/api/instruments/ingest`, `Authorization: Bearer fai_ing_…`, `Content-Type: application/json`, corps = `TelemetryBatchPayload` ci-dessus (≤ 500 échantillons, `recordedAt` ISO 8601, valeurs en SI, mêmes chemins du catalogue). **`sourceId` est facultatif** (le jeton désigne la source) ; s'il est fourni il doit être celui de la source (sinon 422 `source_mismatch`).
- **Réponses (toujours JSON, jamais de redirection).** `200 { accepted, ignored }` — un lot rejoué est un succès (`ignored`, D4) ; `401 { error: 'unauthorized' }` (jeton absent, inconnu, mal formé ou révoqué — même réponse, `WWW-Authenticate: Bearer`) ; `403 { error: 'plan_not_allowed' }` (organisation rétrogradée sous Pro) ; `404 source_not_found` ; `409 { error: 'source_disabled' }` ; `422` `validation_failed` (forme, > 500 échantillons), `path_not_allowed` (+ `path`), `recorded_at_invalid` (illisible ou futur au-delà de 5 min), `value_invalid`, `source_mismatch` ; `429 { error: 'rate_limited', retryAfter }` avec `Retry-After`. Un lot est accepté ou refusé **en entier**.
- **Pile.** `start/routes/api.ts` → limiteur par IP (120/min, borne la devinette de jeton) → `InstrumentIngestTokenMiddleware` (Bearer → hash → `ctx.instrumentSource`, plan vérifié par `QuotaService.canConnectInstruments`) → limiteur par source (30/min) → `InstrumentIngestController.store` → `TelemetryIngestService.ingest(source, batch, { origin: 'plugin' })`, donc les mêmes effets (`TelemetryIngested` : heures moteur, position, alertes). Middleware nommé `instrumentIngestToken` dans `start/kernel.ts`.
- **Hors session.** Aucune session ni CSRF : `/api/instruments/ingest` est dans `config/shield.ts` `exceptRoutes`, et `/api/**` répond toujours en JSON (`app/exceptions/handler.ts`). Le Service Worker exclut déjà `/api/`.
- **Installation (#1021).** Le script `resources/install/signalk-plugin.sh` est servi par `GET /install/signalk-plugin.sh` (`start/routes/install.ts` → `InstallScriptsController.signalkPlugin` → `InstallScriptService`) : public, `Content-Type: text/x-shellscript`, `Cache-Control: public, max-age=3600`. Le marqueur `__FLEETAI_INGEST_ENDPOINT__` est remplacé par `${origine de la requête}/api/instruments/ingest` (aucun domaine en dur). Pas dans `public/` : le middleware statique passerait avant la route avec un mauvais type MIME. `/install/` est exclu du Service Worker (denylist de navigation) et de `robots.txt`. La commande se construit avec `signalkPluginInstallCommand(origin, token)` (`shared/helpers/instruments.ts`).
  - **Paquet npm** : `signalk-fleetai` (`SIGNALK_PLUGIN_PACKAGE`), installé par `npm install --omit=dev --no-fund --no-audit signalk-fleetai@latest` dans le dossier de configuration Signal K.
  - **Fichier de configuration** (`SIGNALK_PLUGIN_CONFIG_FILE`, relatif au dossier de configuration) : `plugin-config-data/signalk-fleetai.json` = `{ "enabled": true, "configuration": { "endpoint", "token", "periodSeconds": 60 } }`. Écrit en 0600 ; un fichier existant est **fusionné** (réglages conservés, `endpoint` et `token` remplacés).
  - **Variables du script** : `FLEETAI_TOKEN` (obligatoire, préfixe `fai_ing_`), `FLEETAI_ENDPOINT` (défaut : l'instance servante), `SIGNALK_NODE_CONFIG_DIR` (défaut `~/.signalk`), `FLEETAI_ALLOW_ROOT=1`, `FLEETAI_DRY_RUN=1` (ni npm ni systemd). Le script n'installe pas Signal K (code 2 s'il manque) et n'affiche jamais le jeton.
  - **Gardes** : `tests/unit/hygiene/signalk_plugin_vocabulary.spec.ts` (script ↔ constantes, aucun autre nom de paquet dans les textes), `tests/unit/install/signalk_plugin_script.spec.ts` (`bash -n` + exécution en dry-run), `shellcheck` dans le job lint de la CI.
- Audit : `boat.instrument_ingest_token_issue` / `_revoke`. Aucune clé de chiffrement : un sha256 suffit pour un jeton à haute entropie, et la valeur en clair n'est jamais relisible.

## Appairage par code du boîtier (#1032, D11)

Supprime le jeton à copier : un boîtier Signal K (image Raspberry Pi, niveau 1 ; kit, niveau 2) obtient un code court que l'admin saisit dans FleetAi. Flux « device » façon RFC 8628. Cette PR livre l'API ; le plugin, l'image, l'assistant et la page publique suivent (issue #1032, parties B à D).

**Table `instrument_pairings`.** `device_code_hash` et `user_code_hash` (uniques), `device_label` (80), `hardware_kind` (40), `plugin_version` (40) — facultatifs, déclarés par le boîtier —, `boat_id` / `organization_id` / `claimed_by_user_id` (**nuls à la création** : le boîtier existe avant d'être rattaché, ce qui permet le rattachement par QR code au niveau 2), `expires_at`, `approved_at`, `consumed_at`.

**Étapes.**

1. `POST /api/instruments/pairing` (sans authentification, ni session ni CSRF) — corps JSON facultatif `{ deviceLabel?, hardwareKind?, pluginVersion? }` ; `201 { deviceCode, userCode, expiresIn: 600, interval: 5 }`. `userCode` = `ABCD-EFGH`, 8 symboles d'un alphabet de 31 caractères **sans ambiguïté** (ni `0/O` ni `1/I/L`), soit ≈ 8,5·10¹¹ valeurs. `deviceCode` = `fai_pair_` + 32 octets aléatoires (base64url). Les deux n'existent en clair que dans cette réponse (`Cache-Control: no-store`).
2. L'admin saisit le `userCode` : `POST /boats/:boatId/instrument-source/pairing { userCode }` — route Inertia, `InstrumentSourcePolicy.manage` (admin), plans Pro/Entreprise (`requireModulePlan`). Casse, tirets et espaces sont ignorés. Le bateau est rattaché, la source créée si besoin (adresse `http://signalk.local:3000`, comme l'assistant), `approved_at` posé, l'expiration repoussée de 5 min au besoin (délai pour que le boîtier vienne chercher son jeton). Redirection avec flash `success` ou `error`. Audit : `boat.instrument_pairing_attach` (libellé, type de matériel, version du plugin — jamais de code).
3. `POST /api/instruments/pairing/poll { deviceCode }` — `200 { status: 'pending', interval }` | `{ status: 'expired' }` | `{ status: 'approved', token }`. `expired` couvre aussi un `deviceCode` inconnu ou déjà livré : le boîtier recommence. Un appairage livré ne livre plus jamais rien.

**Livraison du jeton, une seule fois, sans le stocker.** Le jeton `fai_ing_…` n'est pas créé au rattachement mais **à la première interrogation qui le suit** : `poll` verrouille la ligne (`SELECT … FOR UPDATE`), appelle `InstrumentIngestTokenService.issueForBoat` (qui ne persiste que le sha256 dans `boat_instrument_sources`), pose `consumed_at` puis renvoie le clair. Il n'existe donc nulle part en base, même chiffré, et deux interrogations simultanées ne livrent qu'un jeton. Conséquences : si la source du bateau a été supprimée entre-temps, le boîtier reçoit `expired` ; rattacher un bateau qui avait déjà un jeton **remplace** (révoque) l'ancien au moment de la livraison, comme une régénération.

**Sécurité.**

- Seules des **empreintes** sont stockées : `sha256` pour le `deviceCode` (256 bits d'entropie), **HMAC-SHA256 clé `APP_KEY`** pour le `userCode` (≈ 40 bits : un sha256 nu se retrouverait par force brute si la table fuitait). Les empreintes ne sont jamais sérialisées.
- **Même erreur observable** pour un code inconnu, mal formé ou expiré (flash `pairingCodeInvalid`). « Déjà utilisé » est distinct, mais ne se déclenche que pour qui détient un code valide.
- **Limites de débit** : création 10 / 10 min / IP, interrogation 120 / min / IP (`start/limiter.ts`) ; saisie du code **5 échecs / 15 min / utilisateur** (`INSTRUMENT_PAIRING_ATTEMPT_LIMIT`, `limiter.penalize` : seuls les échecs comptent, un succès remet à zéro, plafond atteint plus aucun code n'est vérifié — flash `pairingRateLimited`).
- Champs facultatifs bornés et sans caractères de contrôle (VineJS) ; affichés échappés. Aucun `logger` ne reçoit de code ni de jeton (garde dans `tests/unit/services/instrument_pairing_service.spec.ts`).
- **Purge** : `PurgeInstrumentPairings`, tous les jours à 01:20 (`start/scheduler.ts`), supprime les appairages expirés, livrés ou non.

**Fichiers.** `app/services/instrument_pairing_service.ts`, `app/controllers/instrument_pairing_api_controller.ts` (JSON) et `instrument_pairings_controller.ts` (Inertia), `app/models/instrument_pairing.ts`, `app/jobs/purge_instrument_pairings.ts`, `app/exceptions/instrument_pairing_errors.ts`, validateurs `*InstrumentPairingValidator`, `shared/constants/instruments.ts` (`INSTRUMENT_PAIRING_*`), `shared/helpers/instruments.ts` (`normalizeInstrumentPairingUserCode`, `formatInstrumentPairingUserCode`, réutilisables par l'assistant), `database/factories/instrument_pairing_factory.ts`. Tests : `tests/functional/instruments/instrument_pairing.spec.ts`, `tests/unit/services/instrument_pairing_service.spec.ts`.

## Inventaire des appareils du bus (#1036)

Première brique de la découverte automatique (épopée #1044) : savoir **quels appareils** la boîte a trouvés sur le bus (moteur Volvo Penta EVC, BMV-712 Victron, jauge de cuve Maretron…), pas seulement des chemins bruts. Le rattachement automatique aux moteurs/batteries/cuves (#1037), le rapport (#1038) et la détection matérielle (#1039) viennent après.

**Table `boat_instrument_devices`.** `source_id` (FK `boat_instrument_sources`, `CASCADE`), `device_id` (empreinte stable posée par le plugin, **unique par source**), `label`, `manufacturer`, `model`, `serial_number`, `function`, `bus` (`n2k` | `nmea0183` | `other`), `address`, `paths` (jsonb), `first_seen_at`, `last_seen_at`, `gone_at` (nul tant que l'appareil est annoncé). Modèle `BoatInstrumentDevice` : `serial_number` est `serializeAs: null` et n'est **jamais** renvoyé au navigateur (le transformer `toInstrumentDevice` ne le porte pas).

**`POST /api/instruments/inventory`.** Même pile que l'ingestion : limiteur par IP → `InstrumentIngestTokenMiddleware` (jeton `fai_ing_…`, plan Pro/Entreprise) → limiteur par source (le budget de 30/min est **partagé** avec `/ingest`) → `InstrumentInventoryController.store`. Hors session et CSRF (`config/shield.ts`). Corps : `{ devices: [{ deviceId, label, manufacturer?, model?, serialNumber?, function?, bus, address?, paths[] }] }` (≤ 64 appareils, ≤ 100 chemins chacun, textes sans caractères de contrôle). `201 { created, updated, gone }` ; `401`/`403` du middleware ; `409 source_disabled` (source désactivée, comme `/ingest`) ; `404 source_not_found` ; `422 validation_failed` ou `duplicate_device` (deux fois le même `deviceId` dans le lot) ; `429`. Le lot est écrit ou refusé en entier (transaction).

**Sémantique « état complet ».** Le plugin envoie tout ce qu'il connaît : `InstrumentInventoryService.sync` crée ou met à jour chaque appareil du lot (`last_seen_at` = maintenant, `gone_at` effacé s'il revient), **fusionne** ses `paths` avec ceux déjà connus (union triée, bornée) et marque `gone_at` (une seule fois) tout appareil connu mais **absent** du lot **et non vu depuis 10 minutes** (`INSTRUMENT_INVENTORY_GONE_GRACE_MINUTES`) : un lot vide ou partiel (Signal K qui redémarre) n'efface donc rien dans ce délai. La transaction verrouille d'abord la ligne de la source : deux lots simultanés (rejeu du plugin) sont sérialisés, sans violation d'unicité même au tout premier lot. Les chemins hors catalogue sont écartés sans refuser le lot. Champ facultatif **absent** = valeur connue conservée ; **`null` explicite** = valeur effacée (le plugin qui passe en mode « masquer » efface ainsi un numéro de série déjà stocké). Un lot de routine (rien n'a changé) ne fait qu'un `UPDATE last_seen_at` groupé ; seuls les appareils modifiés sont enregistrés un par un, les nouveaux en un `createMany`. Les `paths` sont **cumulatifs** par contrat ; à la borne de 100, les chemins du lot courant passent avant les anciens. Le plugin et le serveur appliquent tous deux le seuil de 10 min.

**Confidentialité.** `deviceId` est un haché ; `serialNumber` n'est jamais en clair si l'option « masquer » du plugin est posée. Il est conservé uniquement pour départager deux appareils identiques lors du rattachement (#1037) et n'est jamais sérialisé. Ni le contrôleur, ni le service, ni le modèle ne journalisent : garde `tests/unit/hygiene/instrument_inventory_no_logging.spec.ts`.

**Onglet Instruments.** Prop différée `inventory` (`InstrumentInventoryProps`, jamais `null`), groupe `instruments`, rechargeable seule par `router.reload({ only: ['inventory'] })`. `InstrumentInventoryCard.vue` : appareils par rubrique (`shared/helpers/instrument_inventory.ts` : moteurs, batteries, cuves, GPS, AIS, météo, autre — déduite des chemins d'abord, de la fonction annoncée ensuite), « vu il y a … », chemins dans un `<details>` replié, et un état vide « Aucun appareil annoncé » qui liste les causes (bus non alimenté, passerelle non détectée, NMEA 0183). Clés `instruments.inventory.*` (EN + FR, vouvoiement).

**Fichiers.** `app/services/instrument_inventory_service.ts`, `app/controllers/instrument_inventory_controller.ts`, `app/models/boat_instrument_device.ts`, `ingestInventoryApiValidator` (`app/validators/instruments.ts`), `app/transformers/instrument_transformer.ts`, `shared/types/instruments.ts` (`InstrumentDevice`, `InstrumentInventoryPayload`…), `shared/constants/instruments.ts` (`INSTRUMENT_INVENTORY_*`). Tests : `tests/functional/instruments/inventory_ingest.spec.ts`, `tests/unit/services/instrument_inventory_service.spec.ts`, `tests/inertia/instrument_inventory_card.spec.ts`, fixture `tests/fixtures/signalk_plugin_inventory.json`.

## Batteries, réservoirs et rattachement automatique (#1037)

Suite de l'inventaire (#1036) : FleetAi sait désormais **représenter** une batterie et une cuve, et proposer de relier ce que la boîte a trouvé.

**Clés Signal K.** Moteur et batterie : `<id>` (`propulsion.<id>.…`, `electrical.batteries.<id>.…`) ; cuve : `<type>.<id>` (`tanks.<type>.<id>.…`, ex. `fuel.0`, comme `InstrumentProbeInventory.tankIds`). `instrument_key` est **unique par bateau** sur `boat_batteries` et `boat_tanks`, comme sur `boat_engines` (#991).

**Propositions (`instrument_mapping_service.ts`, pur).** `proposeInstrumentMapping({ devices, engines, batteries, tanks, translate })` lit les chemins des appareils **présents** (`goneAt` nul), extrait les clés (`propulsion.<id>`, `electrical.batteries.<id>`, `tanks.<type>.<id>` avec `type` ∈ `TANK_TYPES`) et renvoie une `InstrumentMappingProposal` par clé non encore portée. Une batterie ou cuve existante **sans clé** et de même nom (insensible à la casse et aux accents) est reliée (`existingId`), sinon la ligne est une création nommée « rôle (modèle de l'appareil) ». Un moteur n'est jamais créé ; il n'est apparié que dans le cas « un moteur sans clé, une clé sans moteur » (les moteurs n'ont pas de nom). Les noms viennent de `instruments.mapping.names.*` via le `translate` injecté (`i18n.t`). Exposé par la prop différée `mappingProposals` (groupe `instruments`, jamais `null`).

**Application (`instrument_mapping_apply_service.ts`).** `POST /boats/:id/instrument-mapping/apply` (`boats.instrumentMapping.apply`, `BoatPolicy.edit`) reçoit les lignes cochées (`kind`, `instrumentKey`, `name`, `existingId`, `tankType`), les applique **dans une transaction** et redirige avec un flash. Une ligne inapplicable lève `InstrumentMappingConflictError` : clé déjà prise, équipement d'un autre bateau ou déjà relié, moteur sans cible, type de cuve inconnu ou incohérent avec la clé, doublon dans le lot. Rien n'est écrit dans ce cas. Relier un moteur remet `instrument_run_time_s` à `null` (autre calculateur, D6).

**Seuils liés (`instrument_entity_alert_service.ts`).** `boat_batteries.low_voltage_v` et `boat_tanks.low_level_pct` pilotent **une** règle `boat_instrument_alert_rules` (`battery_id` / `tank_id`, `ON DELETE CASCADE`, opérateur `lt`, sévérité `warning`, marges 0,3 V / 5 points). Elle suit la clé (changement de chemin), est supprimée si le seuil ou la clé disparaît, et n'est pas créée si une règle manuelle occupe déjà le même chemin ou si la limite de règles du bateau est atteinte. Les règles intégrées (`builtin:battery_voltage_low`, `builtin:fuel_low`) continuent de s'appliquer en parallèle.

**Fichiers.** `app/models/boat_battery.ts`, `boat_tank.ts` ; `app/services/boat_battery_service.ts`, `boat_tank_service.ts`, `instrument_mapping_service.ts`, `instrument_mapping_apply_service.ts`, `instrument_entity_alert_service.ts` ; `app/controllers/boat_batteries_controller.ts`, `boat_tanks_controller.ts`, `instrument_mapping_controller.ts` ; `app/validators/boat_instrument_equipment.ts` ; `app/transformers/boat_battery_transformer.ts` ; `shared/constants/tanks.ts`.

## Cibles AIS (#1009)

Les autres navires que le serveur Signal K reçoit par AIS (contextes `vessels.urn:mrn:imo:mmsi:<mmsi>`) s'affichent dans l'onglet, **sont historisés** avec une rétention courte, et réutilisent le tuyau de la télémétrie sans le modifier. Un bateau reste une seule source ; l'AIS n'a ni table de sources ni jeton propres.

- **Tuyau inchangé.** Une cible voyage comme un échantillon de chemin synthétique `ais.<mmsi>` (neuf chiffres) dont `valueJson` porte `{ name, latitude, longitude, sogMs, cogRad, shipType, shipTypeName, cpaM, tcpaS }` (SI, `shared/types/ais.ts`). Agrégateur, `coarsen`, `chunkSamples`, file hors ligne (`ingest-telemetry`), route PWA et route plugin sont ceux des mesures : un plugin Signal K peut donc pousser des cibles dans le même lot. `ais.*` n'est **pas** dans `INSTRUMENT_PATH_CATALOG` (pas de jauge, pas de règle d'alerte).
- **Serveur.** `TelemetryIngestService.partition()` isole les `ais.<mmsi>` ; `prepareAis` applique les contrôles de date des mesures (illisible ou futur > 5 min) et `AisTargetService.prepare` exige une position valide (sinon `TelemetryValueKindMismatchError`, comme tout lot invalide : le lot est refusé **en entier**). Insertion par tranches de 100 dans `boat_ais_sightings`, `ON CONFLICT (source_id, mmsi, recorded_at) DO NOTHING` ; les cibles comptent dans `accepted`/`ignored`. Elles ne figurent pas dans `paths` de `TelemetryIngested` : heures moteur, position et alertes ne les voient pas. Le plafond de 500 échantillons vaut pour le lot entier.
- **Client.** `createSignalKClient({ aisSubscriptions })` envoie, après l'abonnement du bateau, un second `subscribe` sur le contexte `vessels.*` (position, SOG, COG, `closestApproach`, `design.aisShipType`, `name`, `fixed` toutes les 5 s). `ais_tracker.ts` retient par MMSI l'état le plus récent de chaque champ (un `null` Signal K ne remplace rien), oublie une cible muette depuis 10 min et plafonne à 500 cibles suivies. `use_ais_targets` n'interroge le suivi que toutes les **5 s** : l'écran affiche les 50 cibles les plus proches (`AIS_MAX_TARGETS`) et chaque cible **nouvellement vue** produit un échantillon, que l'agrégateur réduit à un relevé par fenêtre de 5 min (`ruleForPath`). Une cible muette n'est pas réenregistrée.
- **CPA/TCPA.** Lus dans `navigation.closestApproach` (`distance` m, `timeTo` s) quand le serveur les fournit — FleetAi ne les recalcule pas. `aisRisk` : `danger` si CPA ≤ 926 m (0,5 NM) **et** TCPA ≤ 20 min, `watch` si une seule condition tient, `none` sinon ou si le TCPA est négatif (les navires s'éloignent).
- **Lecture.** Prop différée `instruments.aisTargets` : dernier relevé de chaque MMSI vu dans les 30 dernières minutes (50 au plus, `AisTargetService.recentForBoat`), sans distance — l'onglet la calcule depuis la position du bateau. L'écran montre le direct dès que le flux a livré une cible, sinon ces derniers relevés (« derniers relevés enregistrés »). Liste triée par distance (NM, nds, cap, CPA/TCPA, badge de risque) ou carte Leaflet (flèche orientée sur le cap, couleur selon le risque).
- **Données de tiers et RGPD.** MMSI, nom et position de navires croisés : rétention `AIS_SIGHTING_RETENTION_DAYS` (Starter 1 j — bateau rétrogradé —, Pro 7 j, Entreprise 30 j), purgée avec les mesures par `PurgeTelemetrySamples` (`TelemetryRetentionService`). Lisibles par l'équipe du bateau seulement (prop de la fiche, mêmes droits que les mesures), jamais exposées publiquement ni dans les exports. Mentionné dans la politique de confidentialité (`s6_b6`).
- **Table `boat_ais_sightings`** (migration `1893000000000`) : `boat_id`, `source_id` (cascade), `mmsi` (9), `recorded_at` (horloge du client, D9), `name`, `latitude`, `longitude`, `sog_ms`, `cog_rad`, `ship_type`, `ship_type_name`, `cpa_m`, `tcpa_s`, `created_at` ; unique `(source_id, mmsi, recorded_at)`, index `(boat_id, recorded_at)`.
- **Limites.** Aucune alerte de collision (le badge n'est qu'un indicateur de lecture) ; pas de trace d'une cible sur plusieurs relevés à l'écran (la table la permet) ; l'AIS dépend de ce que reçoit le serveur Signal K du bord.

## Prévisions météo du bord (#1010)

L'onglet Instruments affiche les prévisions du serveur Signal K du bord. Elles ne sont **pas** des chemins `vessels.self` : elles viennent de l'API Weather v2, servie par un plugin fournisseur installé sur le serveur (Open-Meteo, Meteoblue…).

- **Lecture directe depuis la PWA**, sur le Wi-Fi du bord (aucun passage par le plugin d'ingestion, aucune route ni table côté FleetAi). `inertia/lib/signalk/weather.ts` appelle `GET {baseUrl}/signalk/v2/api/weather/_providers` (fournisseur par défaut, sinon le premier), puis `GET …/forecasts/point?lat&lon&count=72[&provider=id]` avec la dernière position du bateau (flux, sinon dernière valeur du serveur). Le jeton de la source est envoyé en `Authorization: Bearer`. L'origine est déjà dans la CSP `connect-src` (`applyInstrumentCsp`).
- **Parseur tolérant** : forme tirée de la spécification Signal K v2 (`date`, `wind.speedTrue/gust/directionTrue`, `outside.pressure/temperature/precipitationVolume`, `water.waves.significantHeight/period` avec repli sur `water.swell`). Toute valeur absente ou non finie devient `null` ; une mesure sans aucun point n'a pas de courbe. **Réserve : la forme n'a pas été mesurée sur un serveur réel** (le spike #985 ne couvrait pas l'API Weather) — à confirmer sur un Signal K avec un fournisseur, et le paramètre `provider` aussi.
- **Erreurs** (`WeatherErrorKey`) : `no_position`, `unsupported` (404 : API absente), `no_provider`, `unauthorized` (401/403), `unreachable`, `invalid` (réponse sans prévision). Elles s'ajoutent au cache affiché, sans le remplacer.
- **Stockage : affichage seul.** La dernière réponse est gardée dans `localStorage` (`fleetai:signalk-forecast:<boatId>`), lisible hors-ligne. **Périmée 12 h après sa récupération** (`WEATHER_STALE_AFTER_MS`) : bandeau « périmée » avec la date ; les créneaux passés sont masqués. Récupération automatique au montage si le cache a plus de 30 min, ou via « Actualiser ».
- **Contenu** : plage 24 / 48 / 72 h ; résumé (vent et rafales max en nœuds, vagues max, pression min–max en hPa, pluie cumulée en mm) et une courbe par mesure disponible (vent, rafales, vagues, pression, pluie, température), réutilisant `InstrumentLineChart`.
- Fichiers : `shared/types/weather.ts`, `shared/constants/weather.ts`, `inertia/lib/signalk/weather.ts`, `inertia/composables/use_signalk_forecast.ts`, `InstrumentForecastPanel/Summary/Charts.vue`, clés `instruments.forecast.*`.

## Fichiers

```
app/models/boat_instrument_source.ts, boat_telemetry_sample.ts
app/services/instrument_source_service.ts, telemetry_ingest_service.ts, telemetry_read_service.ts
app/controllers/instrument_sources_controller.ts, boat_telemetry_controller.ts
app/policies/instrument_source_policy.ts
app/transformers/instrument_transformer.ts
app/validators/instruments.ts
app/events/telemetry_ingested.ts, app/listeners/on_telemetry_ingested.ts
app/services/engine_hours_sync_service.ts, position_sync_service.ts, telemetry_retention_service.ts
app/services/ais_target_service.ts, app/models/boat_ais_sighting.ts (#1009)
app/jobs/purge_telemetry_samples.ts
app/services/instrument_pairing_service.ts, app/controllers/instrument_pairing(s|_api)_controller.ts, app/models/instrument_pairing.ts, app/jobs/purge_instrument_pairings.ts (#1032)
app/exceptions/instrument_errors.ts
app/services/instrument_mapping_service.ts, instrument_mapping_apply_service.ts, instrument_entity_alert_service.ts (#1037)
app/utils/csp_connect_src.ts
shared/types/instruments.ts, shared/constants/instruments.ts, shared/helpers/instruments.ts
app/controllers/install_scripts_controller.ts, app/services/install_script_service.ts, resources/install/signalk-plugin.sh (#1021)
shared/types/ais.ts, shared/constants/ais.ts, shared/helpers/ais.ts (#1009)
inertia/lib/signalk/* (dont ais_tracker.ts), inertia/composables/use_instrument_stream.ts, use_telemetry_sync.ts, use_ais_targets.ts
```

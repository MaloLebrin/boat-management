# Domaine — Notifications

## Objectif fonctionnel

Informer un utilisateur d'événements le concernant au sein de son organisation (quota atteint, changement de plan, nouveau membre, module désactivé…), avec :

- une **cloche** dans le layout authentifié (badge de non-lus + panneau des 5 dernières),
- une **page complète** paginée (`/notifications`),
- une **livraison temps réel** (Server-Sent Events via `@adonisjs/transmit`) : une notification créée côté serveur apparaît instantanément dans l'onglet ouvert de l'utilisateur, sans rechargement.

Les notifications sont **par utilisateur** (`user_id`) et rattachées à une **organisation** (`organization_id`).

## Vue d'ensemble du flux

```
Événement métier (ex: quota stockage franchi)
        │  emitter.emit(StorageThresholdCrossed)
        ▼
Listener (#listeners/…)  ──►  NotificationService.create(params)
        │                          │
        │                          ├─► INSERT en base (table notifications)
        │                          └─► transmit.broadcast(`notifications/:userId`, { notification })
        ▼                                      │ (SSE)
(certains listeners envoient                   ▼
 aussi un email en parallèle)          Client abonné (use_notifications.ts)
                                               │  storedUnreadCount++ ; storedRecent = [notif, …]
                                               ▼
                                       Cloche (NotificationBell) + panneau réactifs
```

En parallèle du temps réel, à **chaque rendu de page Inertia**, le middleware partage l'état courant (`unreadCount` + 5 dernières) — l'UI est donc correcte même sans SSE (fallback), et se resynchronise à chaque navigation.

## Modèle de données

Références : `app/models/notification.ts`, migrations `database/migrations/1782000000000_create_notifications_table.ts` (+ `…0001` pour l'index `user_id, created_at`).

Table `notifications` :

| Colonne           | Type          | Notes                                                               |
| ----------------- | ------------- | ------------------------------------------------------------------- |
| `id`              | increments    | PK                                                                  |
| `user_id`         | int FK        | → `users.id`, `ON DELETE CASCADE`                                   |
| `organization_id` | int FK        | → `organizations.id`, `ON DELETE CASCADE`                           |
| `type`            | string(100)   | identifiant métier (voir `NotificationType`)                        |
| `severity`        | string(20)    | `info` \| `success` \| `warning` \| `error` (défaut `info`)         |
| `title`           | string(500)   | requis, déjà localisé à la création                                 |
| `body`            | text nullable | corps optionnel, déjà localisé                                      |
| `action_url`      | string(1000)  | lien de destination au clic (ex: `/settings/billing`)               |
| `metadata`        | json nullable | données libres (sérialisées via `prepare`/`consume` dans le modèle) |
| `read_at`         | timestamp     | `null` tant que non lue                                             |
| `created_at`      | timestamp     | `autoCreate`                                                        |

- Getter dérivé `isRead` = `readAt !== null` (pas de colonne dédiée).
- Index : `(user_id, read_at)` (comptage/liste des non-lues) et `(organization_id, created_at)` + `(user_id, created_at)` (tri chronologique).
- Relations `belongsTo` : `user`, `organization`.

> Il n'existe **pas** de `updated_at` : une notification est immuable après création (seul `read_at` évolue).

## Types partagés

Référence : `shared/types/notification.ts` (importé côté backend **et** frontend).

- `NotificationType` — union ouverte (`… | (string & {})`) : liste tous les types connus tout en restant **extensible sans casser le typage**.
- `NotificationSeverity` — `'info' | 'success' | 'warning' | 'error'` ; pilote l'icône et la couleur (`use_notification_helpers.ts`).
- `NotificationForFront` — forme envoyée au front (dates en ISO string, `isRead` inclus).
- `NotificationsSharedProps` — `{ unreadCount, recent }` partagé par le middleware.
- `NotificationsPage` — `{ data, meta }` pour la page paginée.
- `CreateNotificationParams` — contrat d'entrée de `NotificationService.create()`.

## Service

Référence : `app/services/notification_service.ts`.

- `create(params)` — insère la notification puis **broadcast SSE** sur `notifications/:userId`. Le broadcast est encadré d'un `try/catch` : un échec de diffusion est **loggé en warning** et n'empêche jamais la persistance (dégradation gracieuse).
- `getUnreadCount(userId)` — nombre de non-lues.
- `getRecentUnread(userId, limit = 5)` — dernières non-lues (tri `created_at desc`).
- `sharedProps(userId)` — `{ unreadCount, recent }` (les deux requêtes en parallèle) pour le middleware Inertia.
- `listForUser(userId, page, perPage = 20)` — liste paginée (lues **et** non-lues) pour la page.
- `markRead(userId, id)` — marque une notif comme lue (scopée à `userId`, `firstOrFail`), idempotent (ne réécrit pas `readAt` si déjà lue).
- `markAllRead(userId)` — passe toutes les non-lues à lues en un `UPDATE`.
- `destroy(userId, id)` — suppression scopée à `userId`.

Toutes les méthodes de mutation sont **scopées par `userId`** : un utilisateur ne peut jamais lire/modifier/supprimer la notification d'un autre.

## Sources de notifications (events → listeners)

Les notifications sont produites par des **listeners** branchés sur des events métier (`start/events.ts`). Le titre/corps sont **localisés à la création** via `i18nManager` (namespace `notifications.messages.*`, cf. `resources/lang/{en,fr}/notifications.json`).

| Event                           | Listener                             | `type`               | `severity`           | `actionUrl`         |
| ------------------------------- | ------------------------------------ | -------------------- | -------------------- | ------------------- |
| `StorageThresholdCrossed`       | `send_storage_quota_notification`    | `quota.storage`      | `warning` / `error`¹ | `/settings/billing` |
| `AiTokenThresholdCrossed`       | `send_ai_token_quota_notification`   | `quota.ai_tokens`    | `warning` / `error`¹ | `/settings/billing` |
| `OrganizationMemberJoined`      | `on_organization_member_joined`      | `member.joined`      | `info`               | `/settings/members` |
| `OrganizationModuleDeactivated` | `on_organization_module_deactivated` | `module.deactivated` | `warning`            | `/settings/billing` |
| `OrganizationPlanDowngraded`    | `on_organization_plan_downgraded`    | `plan.downgraded`    | `warning`            | `/settings/billing` |

¹ `error` dès que `percent >= 100`, sinon `warning`.

Depuis #888, `reservation.*`, `incident.*` et `invoice.paid` sont émis depuis leurs événements — voir « Préférences par famille et par canal ».

Depuis #1144, `plan.free_period_ending` (`warning`, `/settings/billing`, famille `billing`) est produit par le job quotidien `daily-send-free-period-reminders` (`FreePeriodReminderService`), pas par un listener : sept jours avant la fin d'une période offerte sans moyen de paiement, une fois par période, aux rôles portant `subscription.manage` (`NotificationAudienceService.billingManagersOf`). Titre et corps sont localisés dans la langue du destinataire. L'e-mail dédié (`free_period_ending.edge`) part à qui ne reçoit pas les e-mails de la famille `billing` ; les autres l'ont par le canal e-mail de la notification — un seul e-mail par personne. Détail : `docs/billing-and-quotas.md` §3.4.

Les listeners quota destinent la notification aux **admins** de l'organisation, et envoient en parallèle un email (`EmailQueueService`). Le scan quotidien (`NotificationScanService`, cron 07:00 : `ScanFleetNotifications` distribue un `ScanFleetNotificationsForOrg` par organisation depuis #1068, clé `scan_fleet_notifications:org:<id>:<jour>` — une organisation en échec ne prive pas les autres de leurs alertes) produit aussi les alertes de flotte (`maintenance.*`, `document.*`, `safety_equipment.*`, `reservation.*`) et, depuis #882, `crew_certification.expiring_soon` / `crew_certification.expired` — une notification par **équipier** (et non par bateau), anti-doublon par fenêtre 60/30/7 jours via `metadata.crewAlertKey`, aussi adressée à l'équipier quand son e-mail est celui d'un membre de l'organisation (détail : `docs/domain/crew.md`). Depuis #883, l'affectation d'un équipier à une réservation produit `crew.assigned`, et le scan quotidien `crew.assignment_reminder` la veille du départ (une fois par affectation, `reminder_sent_at`) — tous deux poussables, à l'équipier qui a un compte dans l'organisation. D'autres `NotificationType` sont déjà déclarés dans le type (`maintenance.*`, `document.*`, `safety_equipment.*`, `member.removed`, `plan.upgraded`, `invitation.accepted`) en prévision de futurs producteurs.

**Bateau dans la corbeille (#1325)** : le scan et le rappel de la veille aux équipiers l'écartent dès la requête (`whereBoatAlive`, `app/models/mixins/live_boat.ts`). Sans ce filtre, `preload('boat')` rend `null` et tout le scan de l'organisation échoue : une nouvelle requête du scan doit l'appliquer aussi.

## Préférences par famille et par canal (#888)

Références : `shared/constants/notifications.ts`, `app/services/notification_preference_service.ts`,
`app/services/notification_dispatcher_service.ts`, `app/controllers/notification_preferences_controller.ts`.

`NotificationService.create()` est le **dispatcher unique** : tous les émetteurs (listeners,
scans, services) y passent, et il lit la préférence de l'utilisateur **avant chaque canal**.

- **Familles** : chaque type appartient à une famille par son préfixe (`notificationFamilyOf`) —
  `fleet` (maintenance, bateau, documents, sécurité, incidents), `rental` (réservations),
  `billing` (factures, quotas, plan, modules), `team` (membres, équipage, certifications,
  exports, et tout préfixe inconnu), `ai`.
- **Canaux** : `inApp`, `push`, `email`. Une ligne `notification_preferences` par
  (utilisateur, famille) une fois la matrice enregistrée ; avant, les **défauts du rôle**
  (`DEFAULT_NOTIFICATION_PREFERENCES`) tenu dans l'organisation de la notification : l'admin
  reçoit tout, le membre rien de la facturation, le mécanicien rien de la location ni de la
  facturation, le propriétaire sa flotte et son équipage. L'e-mail n'est **jamais** coché d'office.
  Sans adhésion connue, rien n'est filtré : l'émetteur a choisi son destinataire.
- **In-app coupé** : la ligne `notifications` est quand même écrite (`in_app = false`) — elle sert
  l'anti-doublon des scans (`createIfNotRecent`) — mais n'est ni diffusée en SSE, ni comptée, ni
  listée.
- **Push** : toujours restreint à `PUSHABLE_NOTIFICATION_TYPES`, puis à la préférence. Les
  **heures calmes** (`users.notification_quiet_hours`) retiennent le push de 22h à 7h dans
  `users.notification_timezone` (fuseau du navigateur à l'enregistrement) ; la notification reste
  in-app.
- **E-mail** : `EmailQueueService.sendNotification` (gabarit `emails/notification.edge`), ou mise en
  attente (`notifications.email_digest_pending`) quand le **résumé quotidien** est activé — sauf une
  notification urgente (`severity = 'error'`), qui part tout de suite. Le job horaire
  `SendNotificationDigests` (`5 * * * *`) envoie un seul e-mail (`emails/notification_digest.edge`)
  aux utilisateurs pour qui il est 8h dans leur fuseau, puis vide la file.
- **Pied d'e-mail** (`emails/_notification_footer.edge`) : lien « Gérer mes notifications »
  (`/settings/notifications`) et désinscription en un clic de la famille — jeton
  (utilisateur, famille) signé par le `MessageVerifier` de l'app (`purpose:
'notification_unsubscribe'`, sans expiration ; indépendant du routeur, il se fabrique aussi
  depuis un job de file) vers `GET /notifications/unsubscribe/:token`, page de confirmation sans session ; le `POST`
  sur la même URL coupe l'e-mail de la famille (les antivirus de messagerie suivent les liens : un
  `GET` ne change rien). Les e-mails de service existants (quotas, plan rétrogradé, module
  désactivé) ne sont pas des e-mails de notification et restent hors préférences.

Les réglages se font sur `/settings/notifications` (`PUT /settings/notifications/preferences`,
matrice complète validée par `updateNotificationPreferencesValidator`).

### Événements d'équipe (#888)

| Event                | Émis depuis                                              | `type`                                                                                       | `actionUrl`                        |
| -------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------- |
| `ReservationChanged` | `BoatReservationService.create` / `update` (statut)      | `reservation.created` / `reservation.confirmed` / `.cancelled`                               | `/boats/:id/reservations`          |
| `IncidentChanged`    | `BoatIncidentService.createForBoat` / passage à `closed` | `incident.created` (`error`) / `incident.resolved`                                           | `/boats/:id/incidents/:incidentId` |
| `InvoicePaid`        | `InvoiceService.markAsPaid` (règlement manuel)           | `invoice.paid`                                                                               | `/invoices/:id`                    |
| `TelemetryIngested`  | `InstrumentAlertService.evaluate` (listener, #993)       | `instrument.alert_opened` (`warning`/`error`, push) / `instrument.alert_cleared` (`success`) | `/boats/:id?tab=instruments`       |

Alertes des instruments (#993) : mêmes destinataires, famille `fleet`, l'ouverture est poussable, la levée in-app seulement ; voir `docs/domain/instruments.md`.

Destinataires : toute l'équipe (`admin`, `member`, `mechanic` — `NotificationAudienceService.staffOf`),
**auteur exclu**, triée ensuite par les préférences. Le scan quotidien ajoute
`reservation.starts_tomorrow` : réservations confirmées qui partent le lendemain (jour de Paris),
une notification par bateau aux admins, module Location actif.

## Marque des e-mails (#1285)

Un e-mail porte la marque de **l'organisation au nom de laquelle il part**, ou celle de FleetAi. La
règle de plan (`PLAN_LIMITS[plan].canWhiteLabel`, Entreprise) est dans
`BrandingService.toEmailParams(org)`, qui renvoie `null` quand FleetAi doit s'afficher.

| Marque       | Gabarits (`resources/views/emails/`)                                                                                                                                                                                                                                                                                                                           |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Organisation | `inspection`, `invitation`, `invoice`, `invoice_reminder`, `lifecycle`, `monthly_report`, `notification`, `notification_digest`, `public_booking`, `reminder_crew_certification_expiry`, `reminder_document_expiry`, `reminder_incomplete_boats`, `reminder_incomplete_ports`, `reminder_tasks`, `rental_contract`, `weekly_digest`                            |
| FleetAi      | `ai_token_quota_warning`, `contact_message_ack`, `contact_message_notification`, `deletion_scheduled`, `email_verification`, `free_period_ending`, `invitation_localized`, `module_deactivated`, `new_login`, `nurturing_d3`, `nurturing_d7`, `password_reset`, `plan_downgrade`, `simulator_report`, `storage_quota_warning`, `two_factor_changed`, `welcome` |

- Un gabarit d'organisation passe **explicitement** `branding` à `@component('emails/_layout')` :
  un composant Edge est isolé, il ne voit pas les variables de la page.
- Les e-mails de notification prennent la marque de l'organisation de la notification. Restent à
  FleetAi : les types d'abonnement (`isSubscriptionNotification` : quota, plan, module) et un résumé
  quotidien qui mêle plusieurs organisations.
- Le nom s'écrit par `{{ }}` (échappé), jamais par `{{{ }}}`.
- Un nouveau gabarit se classe dans `tests/unit/hygiene/email_branding.spec.ts`, sinon la suite
  échoue.
- Le bandeau **et les boutons** prennent `primaryColor` ; l'encre posée dessus, claire ou foncée, est
  la plus lisible des deux (`shared/helpers/color_contrast.ts`).
- Non personnalisé : le nom d'expéditeur (`MAIL_FROM_NAME`).

## Charte des e-mails

- **Une seule source de couleurs** : `app/services/email/email_theme.ts`, copie des valeurs de
  `inertia/css/app.css` (une messagerie ne lit pas de variable CSS), exposée aux gabarits sous
  `theme` par `start/view.ts`. Un gabarit n'écrit ni couleur ni bouton :
  `tests/unit/hygiene/email_design.spec.ts` le refuse, et vérifie les contrastes.
- **Fragments** (`resources/views/emails/`) : `_layout` (`branding`, `lang`, `preheader`), `_button`,
  `_callout` (info, success, warning, danger), `_data_table`, `_bilingual`, `_bilingual_notes` et
  `_fleet_sections` (listes de tâches, d'échéances et de réservations, commun à `weekly_digest` et `lifecycle`).
  Un composant Edge est isolé : `branding` se passe à `_layout` **et** à `_button`.
- **Bouton corail** : `coral-700`, pas `coral-500` — le blanc n'y atteint que 3,3:1.
- **Textes** : e-mails bilingues dans `emails.json` (namespace backend-only), lus dans les deux
  langues par `bilingualCopy()` ; e-mails dans la langue du destinataire par `i18n.t()`.
- **Logo** : `public/email-logo.png` (PNG 120 px affiché en 40, Gmail et Outlook n'affichent pas le SVG)
  précède « FleetAi » dans l'en-tête. Son `alt` est vide, le nom étant écrit à côté : il reste lisible
  images bloquées. Une marque blanche garde son logo ou son nom, jamais celui de FleetAi.
- **Aperçus** : `/dev/mails` liste tous les e-mails, `?brand=1` montre la marque blanche.

## Rapports de flotte par e-mail (#871)

Références : `app/services/fleet_digest_service.ts` (données, destinataires, envoi),
`app/services/fleet_digest_mail_service.ts` (rendu), `app/services/fleet_report_pdf_service.ts`,
`shared/types/fleet_digest.ts`, `shared/helpers/fleet_digest.ts`.

Ce ne sont pas des notifications : pas de ligne `notifications`, pas de famille. Deux e-mails de
synthèse, assemblés **une fois par organisation** en objets typés puis rendus dans la langue de
chaque destinataire (`users.locale`). Organisations servies : ni la démo (`marina-demo`), ni celles
dont la suppression est demandée (`deletion_requested_at`). Bateaux en corbeille exclus partout.

| Rapport               | Job (cron, `Europe/Paris`)                          | Contenu                                                                                                                                                                                                                                                                                                                |
| --------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Synthèse hebdomadaire | `SendWeeklyFleetDigests` (`30 7 * * 1`)             | tâches ouvertes en retard / à échéance sous 7 jours, incidents ouverts ou en cours, documents et équipements de sécurité expirés ou qui expirent sous 30 jours, réservations (option ou confirmées) de la semaine (module Location), dépenses de la semaine écoulée par poste, factures en retard (module Facturation) |
| Rapport mensuel       | `SendMonthlyFleetReports` (`30 8 1 * *`), PDF joint | le mois civil écoulé lu par `FleetReportingService` (#887) : dépenses par poste et par bateau, top 3 des postes, dépenses du mois précédent, heures moteur, milles, tâches à échéance dans le mois (dont faites), interventions saisies au carnet, revenus et occupation (module Location)                             |

- **Destinataires** : le rôle doit être éligible — synthèse : `admin`, `member`, `mechanic` ;
  rapport mensuel (financier) : `admin`, et seulement sur un plan qui ouvre `/reports`
  (`canViewReports`). Préférence par utilisateur `users.weekly_digest_email` /
  `users.monthly_report_email` : `null` = défaut du rôle (**admins oui, autres non**).
- **Vue par rôle** (`scopeWeeklyDigest`) : une section n'est gardée que si le rôle a la capacité
  de l'écran — maintenance (`maintenance.view`), incidents (`incidents.view`), échéances et
  réservations (`boats.view`), factures (`invoices.view`), dépenses de flotte (`reports.view`,
  admin, comme la carte « Dépenses » #832). Le mécanicien n'y lit donc que la maintenance.
- **Jamais vide** : une synthèse sans section (après la vue par rôle) ou un mois sans dépense,
  heure moteur, entretien ni location n'est pas envoyé.
- **Une seule fois** : synthèse via `SendEmail`, `correlationId`
  `fleet-digest:weekly:<orgId>:<semaine ISO>` (clé `email:<to>:…`) ; rapport mensuel via son
  job `SendMonthlyFleetReportEmail` (rendu + PDF à l'exécution, à partir du rapport figé dans le
  payload), clé `fleet-report:monthly:<orgId>:<YYYY-MM>:<userId>`. Un redémarrage du scheduler
  ou un cron rejoué ne renvoie rien.
- **Marque blanche** : `BrandingService.toEmailParams` pour l'e-mail, `resolveBranding` pour
  l'en-tête du PDF (plan Entreprise).
- **Désinscription en un clic** : jeton (utilisateur, rapport) signé par le `MessageVerifier`
  (`purpose: 'fleet_digest_unsubscribe'` — un jeton de famille ne désabonne pas d'un rapport, et
  inversement) vers `GET /reports/digest/unsubscribe/:token` (page de confirmation
  `reports/digest_unsubscribe`, sans session), `POST` sur la même URL pour couper le rapport.
- **Réglages** : deux cases dans `/settings/notifications` (prop `preferences.fleetDigests` :
  valeurs effectives + `weeklyAvailable` / `monthlyAvailable`), envoyées avec la matrice
  (`weeklyDigest`, `monthlyReport`, optionnels : un rapport non proposé garde son réglage).
- **Aperçus** : `/dev/mails/fleet-weekly-digest-{fr,en}` et `/dev/mails/fleet-monthly-report-{fr,en}`.
- **i18n** : `reports.digest.*` (e-mails, PDF, page de désinscription), `settings.notifications.reports.*`.

## Conseils et relances (#1318)

Références : `app/services/lifecycle_email_service.ts` (destinataires, étape),
`app/services/email/lifecycle_email_templates.ts` (rendu), `resources/views/emails/lifecycle.edge`,
`shared/constants/email.ts` (`ONBOARDING_WINDOWS`, `INACTIVITY_WINDOWS`).

Appelé chaque jour à 08:00 (Paris) par `SendReminderEmails`. Ni notification, ni famille. Remplace
les anciens rappels « compte sans bateau » et « absence de connexion ».

| Série                         | Étape | Jours   | Condition et bouton                                                                                                                                                 |
| ----------------------------- | ----- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Après l'inscription, `admin`  | `d1`  | 1 à 2   | aucun bateau → « Ajouter mon bateau »                                                                                                                               |
|                               | `d3`  | 3 à 6   | au moins un bateau, aucune tâche → « Planifier une maintenance »                                                                                                    |
|                               | `d7`  | 7 à 13  | aucun bateau → « Ajouter mon bateau » ; sinon un seul membre, plan qui en admet un de plus et aucune invitation en cours → « Inviter mon équipe »                   |
| Après une absence, tous rôles | `d14` | 14 à 29 | tâches en retard, documents et équipements de sécurité expirés ou à 30 jours, réservations en cours ou à 30 jours (module Location) ; message court s'il n'y a rien |
|                               | `d30` | 30 à 59 | idem                                                                                                                                                                |
|                               | `d60` | 60 à 89 | idem, annoncé comme la dernière relance ; silence ensuite                                                                                                           |

- **Jours civils, heure de Paris**, début inclus et fin exclue. L'activité n'étant jamais antérieure
  à l'inscription, les deux séries ne se chevauchent pas : au plus un e-mail par personne et par jour.
- **Dernière activité** : la plus récente de `users.last_login_at`, `user_sessions.last_seen_at` et
  `users.created_at`.
- **Destinataires** : compte ni anonymisé, ni suspendu, ni en cours de suppression (son organisation
  non plus), hors démo, adresse vérifiée, `users.lifecycle_emails` à `true`.
- **Organisation lue** : la courante (`users.organization_id`), celle que le bouton ouvre.
- **Vue par rôle** (`scopeFleetAttention`) : mêmes capacités que la synthèse. Le mécanicien ne lit
  que les tâches, le propriétaire reçoit le message court.
- **Une fois par étape**, par personne et non par adresse ni par organisation :
  `lifecycle:<userId>:onboarding:<étape>` et `lifecycle:<userId>:inactivity:<étape>:<date>`, datée de la
  dernière activité. Un retour suivi d'une nouvelle absence relance donc la série. Ces clés ne sont
  pas purgées.
- **Suivi** : le service journalise le nombre d'envois par étape (`{ sent: { d1, d3, d7 } }`). Ni
  pixel, ni lien de suivi.
- **Désinscription** : jeton signé (`purpose: 'lifecycle_unsubscribe'`) vers
  `/emails/lifecycle/unsubscribe/:token`. Le `GET` affiche une page de confirmation sans rien
  changer, le `POST` coupe les envois. Case « Conseils et relances » dans `/settings/notifications`.
- **Aperçus** : `/dev/mails/lifecycle-*-{fr,en}`.

### En-têtes `List-Unsubscribe`

`SendEmailPayload.listUnsubscribeUrl`, facultatif, ajoute `List-Unsubscribe: <url>` et
`List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058) : la messagerie affiche son propre
bouton et envoie elle-même un `POST`, sans cookie ni jeton CSRF. L'URL doit donc accepter ce `POST`
et sa route figurer dans `csrf.exceptRoutes` (`config/shield.ts`), son jeton signé tient lieu
d'autorisation. Y sont `/emails/lifecycle/unsubscribe/:token`, `/notifications/unsubscribe/:token` et
`/reports/digest/unsubscribe/:token` (#1317).

Tous les envois récurrents remplissent ce champ : notifications, résumé quotidien, rapports de
flotte, rappels, conseils et relances. **Sans désinscription** (e-mails de service) : sécurité, mot de
passe, factures et leurs relances, contrats, réservations, quotas, abonnement.
`tests/unit/hygiene/email_unsubscribe.spec.ts` refuse un gabarit récurrent sans pied.

## Rappels par e-mail (#1317)

Références : `app/services/reminder_email_service.ts` (job `SendReminderEmails`, 08:00),
`app/services/email/reminder_email_templates.ts`, `app/services/email/email_footers.ts`.

Ce ne sont pas des notifications : pas de famille, mais un réglage par personne, actif par défaut.

| Rappels                                                                                   | Colonne `users`           | Lien de désinscription                 |
| ----------------------------------------------------------------------------------------- | ------------------------- | -------------------------------------- |
| tâches en retard, moteur, inspections, documents (30 j et 7 j), certifications d'équipage | `deadline_reminder_email` | `/notifications/unsubscribe/:token`    |
| bateaux incomplets, ports incomplets                                                      | `lifecycle_emails`        | `/emails/lifecycle/unsubscribe/:token` |

- **Destinataires** : `adminsToRemind(orgId, réglage)` écarte les admins désinscrits ; les autres
  admins de l'organisation reçoivent toujours le rappel. Le réglage vaut pour toutes les
  organisations de la personne.
- **Réglages** : case `deadlineReminders` de `/settings/notifications`, facultative dans le `PUT`
  (absente : le réglage reste), proposée à l'admin d'au moins une organisation
  (`preferences.deadlineReminders.available`).
- **Cible du lien** (`EmailUnsubscribeTarget`) : une famille, `deadlines` ou `allEmails`. Les jetons
  d'avant #1317 (`{ userId, family }`) restent valables.
- **Résumé quotidien** : sa cible est `allEmails`. Elle coupe l'e-mail de toutes les familles et vide
  ce qui attendait le prochain résumé ; couper le seul résumé ferait repartir un e-mail par
  notification.

## Exposition au frontend (shared props)

Référence : `app/middleware/inertia_middleware.ts` (`share()`).

À chaque rendu Inertia, si un utilisateur est authentifié, le middleware ajoute la prop partagée :

```ts
// prop partagée `notifications`, via NotificationService.sharedProps(user.id)
const notifications = { unreadCount, recent }
```

(sinon `{ unreadCount: 0, recent: [] }`). C'est la **source de vérité au chargement** ; le composable `use_notifications.ts` la synchronise dans son état réactif à chaque navigation.

## Temps réel (SSE / Transmit)

Références : `config/transmit.ts`, `start/transmit.ts`, `inertia/composables/use_notifications.ts`.

- **Serveur** : `transmit.registerRoutes()` expose les endpoints SSE ; le canal `notifications/:userId` est **autorisé uniquement** si `ctx.auth.user?.id === Number(userId)` (`transmit.authorize`). `pingInterval: 30s`, `transport: null` (broadcast direct, mono-instance — voir « Points d'attention »).
  - `GET /__transmit/events` répond **400** si `uid` est absent, vide ou n'est pas une chaîne (garde `requireUid`, #1245). La route reste ouverte aux anonymes : le contrôle d'accès se fait à l'abonnement.
  - `POST /__transmit/subscribe` répond **400** si `channel` est absent, vide ou n'est pas une chaîne (garde `requireChannel`, #1198), comme pour un canal refusé. `POST /__transmit/unsubscribe` n'autorise aucun canal : un corps mal formé y est sans effet et répond 204.
- **Client** (`use_notifications.ts`) : état **singleton au niveau module** (`storedUnreadCount`, `storedRecent`) qui survit aux navigations Inertia. Au `onMounted`, si un `user.id` est présent et pas déjà abonné, création d'un abonnement `Transmit` sur `notifications/${user.id}`. À chaque message reçu : `unreadCount++` et insertion en tête de `recent` (tronqué à 5).
  - Le CSRF est ajouté manuellement aux requêtes d'abonnement (`beforeSubscribe`/`beforeUnsubscribe`) — c'est **l'exception documentée** au « pas de CSRF manuel » de `CLAUDE.md`, car Transmit n'est pas une visite Inertia.
  - Changement d'utilisateur (logout/login sans reload) → `resetSubscription()` puis remise à zéro de l'état.

## Web Push (#497)

Références : `app/services/web_push_service.ts`, `app/services/push_subscription_service.ts`,
`app/jobs/send_push_notification.ts`, `config/push.ts`, `shared/constants/push.ts`,
`start/routes/push.ts`.

Les notifications sortent de l'onglet ouvert : `NotificationService.create()` — le point de
convergence de tous les émetteurs — dispatche un job `SendPushNotification` **dans son propre
`try/catch`** (même contrat que le broadcast SSE : un échec de push ne fait jamais échouer la
création), filtré par `PUSHABLE_NOTIFICATION_TYPES` (`shared/constants/push.ts`) — les événements
terrain (maintenance, documents, équipements de sécurité) sont poussés, la vie du compte
(membres, plan, quotas) reste in-app.

- **Abonnements** : `push_subscriptions` (endpoint en `text`, unicité sur `endpoint_hash` SHA-256,
  clés `p256dh`/`auth`, `failure_count`, `last_used_at`). `subscribe` est un **upsert** sur le hash
  (le navigateur renvoie le même endpoint à chaque appel) ; un endpoint qui change d'utilisateur
  bascule vers le nouveau.
- **Job** (`send_push_notification.ts`, queue `push`, 3 retries) : payload **dénormalisé**
  (`userId`, `title`, `body`, `actionUrl`, `type`) — reste correct si la notification d'origine a
  été supprimée. Garde `if (!pushConfig.enabled) return` en tête : avec `QUEUE_DRIVER=sync`
  (tests), chaque création de notification exécuterait le job en ligne.
- **Envoi** (`web_push_service.ts`, enveloppe `web-push`) : 404/410 → **purge immédiate** de
  l'abonnement (endpoint révoqué à l'insu du serveur, ex. PWA retirée de l'écran d'accueil) ;
  429/5xx → l'erreur remonte pour le retry du job, jamais de purge. `failure_count` trace les
  échecs consécutifs, remis à zéro au succès.
- **Configuration** : clés VAPID (`VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_SUBJECT`).
  Obligatoires en production : le démarrage échoue sans la paire (#865, #1072,
  `docs/dev/hosting.md`). Optionnelles hors production pour que test, CI et local démarrent :
  sans elles le push est désactivé et `GET /up` renvoie `checks.vapid: "missing"` sans
  passer la probe en 503. La clé publique est exposée en
  **shared prop Inertia** (`vapidPublicKey`) plutôt qu'en `VITE_*` : une rotation ne demande
  pas de rebuild du front. Générer une paire : `npx web-push generate-vapid-keys`.
- **Routes** (`start/routes/push.ts`, auth + `pushThrottle`, réponses en redirection) :
  `POST /push/subscriptions` (upsert), `DELETE /push/subscriptions` (par endpoint, depuis le
  navigateur), `DELETE /push/subscriptions/:id` (depuis l'écran de gestion #498, scopé à
  l'utilisateur).

Côté front (#498) : opt-in contextuel (`PushOptInCard.vue`, jamais de prompt à froid), entonnoir
d'installation iOS (`IosInstallHint.vue`), gestionnaires `push`/`notificationclick` dans
`inertia/sw.ts` (payload parsé par la fonction pure `inertia/lib/push_payload.ts`), et écran de
gestion `/settings/notifications` (activer/désactiver cet appareil, liste et retrait des appareils
abonnés). Détail : `docs/frontend/pwa.md` § Web Push.

## Routes HTTP

Référence : `start/routes/notifications.ts` (groupe sous `middleware.auth()`).

| Méthode & chemin                | Action                      | Nom de route                  |
| ------------------------------- | --------------------------- | ----------------------------- |
| `GET /notifications`            | page paginée                | `notifications.index`         |
| `PATCH /notifications/read-all` | tout marquer comme lu       | `notifications.markAllAsRead` |
| `PATCH /notifications/:id/read` | marquer une notif comme lue | `notifications.markAsRead`    |
| `DELETE /notifications/:id`     | supprimer une notif         | `notifications.destroy`       |

Toutes ces routes sont appelées depuis l'UI Inertia (`router.patch`/`router.delete`) et répondent par **redirection** (`response.redirect().back()`), conformément aux conventions Inertia du projet. `index` valide `page` via `notificationPageValidator` (VineJS). Les actions `:id` valident que l'id est un entier ≥ 1 (sinon `redirect().back()` silencieux).

## Frontend

Références : `inertia/components/layout/`, `inertia/pages/notifications/index.vue`, `inertia/composables/`.

- **`NotificationBell.vue`** — cloche + badge de non-lus (`9+` au-delà de 9). Ouvre `NotificationPanel`. Props :
  - `align` (`'left' | 'right'`, défaut `right`) — sens d'ouverture du panneau (transmis à `NotificationPanel`, classe `left-0`/`right-0`) ; évite le débordement hors-écran depuis une sidebar étroite.
  - `tone` (`'default' | 'onDark'`, défaut `default`) — contraste de l'icône (fond clair vs fond navy).
  - Montée dans **`AsideMenu.vue`** (sidebar desktop, `align="left" tone="onDark"`) **et** dans le header mobile de **`layouts/default.vue`** (`tone="onDark"`).
- **`NotificationPanel.vue`** — panneau déroulant : 5 dernières (`recentNotifications`), « Tout marquer comme lu », clic sur un item → `PATCH …/read` puis navigation vers `actionUrl`, lien « Voir toutes les notifications » → `/notifications`.
- **`pages/notifications/index.vue`** — liste paginée (lues + non-lues), actions par item (marquer lu / supprimer), pagination (`use_pagination`), empty state.
- **Composables**
  - `use_notifications.ts` — état réactif (`unreadCount`, `recentNotifications`, `hasUnread`) + abonnement SSE (voir plus haut).
  - `use_notification_helpers.ts` — `formatRelativeTime(iso)` (« À l'instant », « Il y a N min/h/j ») et `getSeverityClasses(severity)` (couleurs de l'icône).

## Internationalisation

Références : `resources/lang/{en,fr}/notifications.json`. Le namespace `notifications` est passé au front dans `appT` (il n'est **pas** dans les namespaces backend-only `flash`/`marketing`/`validator`).

- `notifications.messages.*` — titres/corps **des notifications elles-mêmes**, formatés côté **backend** au moment de la création (interpolation ICU : `{percent}`, `{orgName}`, `{memberName}`, `{module}`, `{fromPlan}`, `{toPlan}`…).
- Clés UI : `title`, `empty`, `emptyDescription`, `markAllRead`, `markRead`, `delete`, `viewAll`, `unreadCount`, `time.*`, `types.*`.

## Points d'attention

- **Rappels par e-mail et corbeille (#1321)** : un bateau dans la corbeille garde ses tâches et ses
  documents, mais `preload('boat')` rend `null`. `ReminderEmailService` l'écarte dès la requête
  (`whereHas('boat', …whereNull('deletedAt'))`) : un nouveau rappel doit faire de même.
- **Mono-instance** : `config/transmit.ts` utilise `transport: null`. En scale-out (plusieurs process/instances), un `broadcast` n'atteint que les clients connectés à la même instance. Prévoir un transport partagé (Redis) pour le SSE multi-instances. Le fallback shared-props (rechargement à chaque navigation) reste correct dans tous les cas.
- **Titres non re-traduits** : `title`/`body` sont figés dans la langue active à la création. Changer de langue ne re-traduit pas les notifications existantes (choix assumé — données historisées).
- **Broadcast best-effort** : un échec SSE n'échoue jamais la création (loggé en warning).
- **Isolation** : toute mutation/lecture est scopée par `user_id` ; le canal SSE est autorisé au seul propriétaire.

## `actionUrl` : un chemin interne, et rien d'autre (#780)

`notifications.action_url` est une colonne de texte libre dont la valeur est
passée telle quelle à une navigation — `router.visit()` côté page Inertia,
`clients.openWindow()` côté service worker. `router.visit` ne filtre pas le
schéma, et `openWindow()` accepte des URL absolues par conception.

`isSafeInternalPath()` (`shared/helpers/safe_path.ts`) est l'unique garde, et
elle est posée **aux deux bouts** :

- **à l'écriture**, dans `NotificationService.create` : une valeur non conforme
  est stockée à `null` (et journalisée en warning) plutôt que de faire échouer
  la création — une notification sans lien reste utile. C'est la garde qui
  protège les consommateurs qu'on n'a pas encore écrits ;
- **à la lecture**, dans les quatre consommateurs (`NotificationPanel.vue`,
  `pages/notifications/index.vue`, `sw.ts`, `layouts/default.vue`). Le chemin
  du service worker est le plus exposé : la valeur y arrive par le payload
  push, donc après un aller-retour hors de l'app.

La règle est une **allowlist de forme** : une seule barre oblique en tête, pas
de `//` ni de `/\` (URL protocol-relative, que le navigateur lit comme un
hôte — le cas qu'on oublie systématiquement), pas de caractère de contrôle.
Pas une liste noire de schémas, qui est toujours en retard d'un schéma.

## Étendre : ajouter un nouveau type de notification

1. Ajouter le `type` à l'union `NotificationType` (`shared/types/notification.ts`) — facultatif grâce à `(string & {})`, mais recommandé pour l'autocomplétion.
2. (Si nouvel événement) créer l'`Event` dans `app/events/` et l'émettre là où l'événement métier se produit.
3. Créer un **listener** dans `app/listeners/` qui appelle `notificationService.create({ userId, organizationId, type, severity, title, body, actionUrl, metadata })`. Localiser `title`/`body` via `i18nManager` (ajouter les clés `notifications.messages.<type>.*` dans **`en` et `fr`**).
4. Brancher le listener dans `start/events.ts` (`emitter.listen`).
5. Ajouter la clé d'affichage `notifications.types.<type>` (en/fr).
6. Vérifier la famille du préfixe (`notificationFamilyOf`, `shared/constants/notifications.ts`) : un préfixe inconnu tombe dans `team`. Si le type mérite le push, l'ajouter à `PUSHABLE_NOTIFICATION_TYPES`.
7. Écrire les tests (voir ci-dessous) et documenter dans une entrée `docs/changelog/YYYY-MM-DD-HHMM-slug.md`.

Aucune modification frontend n'est nécessaire : la cloche, le panneau et la page consomment génériquement `NotificationForFront`.

## Tests

Préférences et dispatcher (#888) : `tests/integration/services/notification_dispatcher.spec.ts` (défauts du rôle, préférence par canal, heures calmes, résumé de 8h, désinscription), `tests/integration/jobs/send_notification_digests.spec.ts`, `tests/functional/notifications/preferences.spec.ts` (page, `PUT`, lien signé), `tests/functional/notifications/team_events.spec.ts` (émission des nouveaux types, départ du lendemain), `tests/inertia/notification_preferences_form.spec.ts` (matrice).

Référence : `tests/functional/notifications/notifications.spec.ts` (marquage lu unitaire/global, cohérence `readAt` en `DateTime` Luxon, non-régression sur les déjà-lues, exigence d'authentification) et `tests/inertia/notification_bell.spec.ts` (badge, cap `9+`, ouverture/fermeture du panneau, props `align`/`tone`).

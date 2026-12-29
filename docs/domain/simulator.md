# Domaine — Simulateur de coût d'entretien

## Objectif fonctionnel

Page publique (sans authentification) qui estime le coût annuel d'entretien d'un bateau selon ses caractéristiques et l'état de ses équipements. Basée sur la réglementation française **Division 240 – Annexe 240-A.2** (Registre de Vérification Spéciale).

**Stratégie d'acquisition** : après avoir vu son estimation, l'utilisateur est invité à créer un compte. À l'inscription, son bateau est **automatiquement créé** dans son organisation — il arrive directement sur la fiche de son bateau, sans friction.

---

## Tunnel de conversion

```
GET /fr/simulateur-cout-entretien  (public, pas d'auth)
  → Questionnaire multi-étapes (4–5 étapes selon type de bateau)
  → Résultat : fourchette de coûts par catégorie
  → CTA "Créer mon compte et enregistrer mon bateau"
    → POST /simulator/session  (sauvegarde en session AdonisJS)
    → Redirect /signup
      → Inscription NewAccountController#store
        → Lit session 'simulatorBoat'
        → Boat auto-créé via BoatHullService#createFromSimulator
        → session.forget('simulatorBoat')
        → Redirect /boats/:id  (fiche du bateau créé)

Départ sans action (use_exit_intent) :
  → Fenêtre SimulatorExitIntentModal : même CTA signup, puis envoi du rapport par e-mail

Rapport par e-mail :
  → POST /simulator/lead  (adresse, bateau, accord facultatif pour les relances)
  → Rapport immédiat ; relances J+3 et J+7 après confirmation depuis cet e-mail seulement (#1314)
  → « Créer mon compte » → GET /:locale/simulator/signup/:token
    → Remet le bateau de l'e-mail en session → même suite que le CTA

Fallback (accès direct /signup sans simulateur) :
  → Inscription normale → Redirect /dashboard
```

---

## Routes

Référence : `start/routes/marketing.ts`

| Méthode | URL                              | Nom                       | Controller                        |
| ------- | -------------------------------- | ------------------------- | --------------------------------- |
| GET     | `/fr/simulateur-cout-entretien`  | `marketing.fr.simulator`  | `MarketingController#simulator`   |
| GET     | `/en/maintenance-cost-simulator` | `marketing.en.simulator`  | `MarketingController#simulator`   |
| POST    | `/simulator/session`             | `simulator.session`       | `SimulatorController#saveSession` |
| POST    | `/simulator/lead`                | `simulator.lead`          | `SimulatorLeadController#store`   |
| POST    | `/boats/from-simulator`          | `simulator.create_boat`   | `SimulatorController#createBoat`  |
| POST    | `/simulator/share`               | `simulator.share.store`   | `SimulatorShareController#store`  |
| GET     | `/simulateur/r/:token`           | `simulator.share.show.fr` | `SimulatorShareController#show`   |
| GET     | `/simulator/r/:token`            | `simulator.share.show.en` | `SimulatorShareController#show`   |

Liens signés des e-mails (#1314), `locale` valant `fr` ou `en` :

| Méthode | URL                                     | Nom                             | Controller                                    |
| ------- | --------------------------------------- | ------------------------------- | --------------------------------------------- |
| GET     | `/:locale/simulator/signup/:token`      | `simulator.email_signup`        | `SimulatorController#signupFromEmail`         |
| GET     | `/:locale/simulator/confirm/:token`     | `simulator.follow_up`           | `SimulatorFollowUpController#showConfirm`     |
| POST    | `/:locale/simulator/confirm/:token`     | `simulator.follow_up.confirm`   | `SimulatorFollowUpController#confirm`         |
| GET     | `/:locale/simulator/unsubscribe/:token` | `simulator.unsubscribe`         | `SimulatorFollowUpController#showUnsubscribe` |
| POST    | `/:locale/simulator/unsubscribe/:token` | `simulator.unsubscribe.confirm` | `SimulatorFollowUpController#unsubscribe`     |

Seule `/boats/from-simulator` porte `middleware.auth()`. Les trois POST publics portent chacun un
throttle dédié depuis #731 — compteurs séparés, pour qu'une rafale sur l'un ne consomme pas le budget
des autres :

| Route                | Throttle (`start/limiter.ts`) | Débit           | Pourquoi                                                                                                         |
| -------------------- | ----------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------- |
| `/simulator/session` | `simulatorSessionThrottle`    | 6 / minute / IP | écrit en session, sans authentification — même débit que le diagnostic public                                    |
| `/simulator/share`   | `simulatorShareThrottle`      | 6 / minute / IP | écrit une ligne `simulator_shares` par appel                                                                     |
| `/simulator/lead`    | `simulatorLeadThrottle`       | 5 / 10 min / IP | le plus exposé : crée un prospect **et** déclenche deux jobs d'e-mail — même budget que le formulaire de contact |

---

## Partage d'un résultat (#697)

`POST /simulator/share` est la seule route d'**écriture en base** du simulateur accessible sans
authentification. Elle crée une ligne `simulator_shares` et redirige vers sa lecture :

```
POST /simulator/share  { input, locale? }
  → token = randomBytes(16).toString('hex')    // 32 hex, aucune reprise en cas de collision
  → expires_at = now + SIMULATOR_SHARE_LIFETIME_DAYS   (6 mois, #775)
  → 302 /simulateur/r/<token>   (locale 'fr', la valeur par défaut)
     ou /simulator/r/<token>    (toute autre valeur, 'en' comprise)
```

`GET /simulateur|simulator/r/:token` rend `marketing/simulator_share` avec quatre props — `token`,
`input`, `breakdown`, `locale` — relues telles quelles depuis la ligne. Un jeton inconnu (périmé ou
mal recopié) renvoie au simulateur de la **route empruntée** (#732), via
`marketingPath('simulator', locale)` : `/simulateur/r/:token` → `/fr/simulateur-cout-entretien`,
`/simulator/r/:token` → `/en/maintenance-cost-simulator`. La locale se déduit du nom de route
(`simulator.share.show.fr` / `.en`), les deux servant la même méthode.

### Durée de vie d'un lien (#775)

Un partage n'avait **aucune** expiration : le lien restait valide pour toujours et la table ne
pouvait que croître, sur une route publique non authentifiée. `simulator_shares.expires_at` porte
désormais l'échéance, fixée à la création d'après `SIMULATOR_SHARE_LIFETIME_DAYS`
(`shared/constants/data_retention.ts`, 6 mois).

L'échéance est **matérialisée en base** plutôt que recalculée à la lecture : la purge et la page de
lecture s'accordent sans se répéter, et un partage émis avant un changement de politique garde
l'échéance qu'on lui avait promise.

Elle fait foi **à la lecture**, pas seulement au passage du cron : `SimulatorShareService
.findByToken()` rend `null` pour un partage échu, et le contrôleur le traite exactement comme un
jeton inconnu — la redirection décrite ci-dessus couvre déjà ce cas. Sans cela, un lien expiré
resterait ouvert jusqu'au `PurgePublicFormData` de 00:30.

Le jeton passe de `randomBytes(6)` à `randomBytes(16)` — 12 à 32 caractères hexadécimaux, colonne
élargie à 64. 48 bits ne s'énuméraient pas en pratique et le contenu partagé ne comporte aucune
donnée personnelle : ce n'était pas la devinabilité le défaut, mais l'absence d'échéance. Les
anciens jetons restent lisibles tels quels — la recherche est une égalité de chaîne — et
disparaissent d'eux-mêmes avec la purge.

### Ce que le serveur recalcule

- **`breakdown`.** Le payload n'en porte plus (#730) : `SimulatorShareController.store` appelle
  `computeSimulatorCosts(input)` — le calculateur partagé de `shared/simulator_costs.ts` — et stocke
  ce qu'il rend. Un `breakdown` encore envoyé par un client en cache est ignoré (VineJS écarte les
  champs inconnus). Avant, les montants de l'appelant étaient stockés tels quels : la route étant
  publique et non authentifiée, n'importe qui pouvait forger un lien attribuant à FleetAi une
  estimation qu'elle n'a pas produite — un coût minimum négatif ou un total minimum supérieur au
  maximum compris. Le partage reste en outre cohérent si la grille de coûts évolue.

### Ce que le serveur borne

- **`locale`.** `vine.enum(APP_LOCALES)` (#729) : seules `'fr'` et `'en'` passent, tout le reste est
  refusé en erreur de validation avant l'insertion. Avant, `vine.string().optional()` contre une
  colonne `varchar(10)` rendait un **500** sur onze caractères, et laissait une locale bidon plus
  courte se stocker puis se servir à une page qui type sa prop `'en' | 'fr'`.

### Où c'est testé

| Fichier                                                        | Couvre                                                                                                                        |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `tests/functional/simulator/simulator_share.spec.ts`           | les deux routes de lecture, jeton valide, et la cible de repli par locale sur jeton inconnu                                   |
| `tests/functional/simulator/simulator_share_creation.spec.ts`  | la création, l'aller-retour création → lecture, le recalcul serveur du breakdown et les refus du validateur (locale comprise) |
| `tests/functional/simulator/simulator_public_throttle.spec.ts` | la borne des trois POST publics et la séparation de leurs compteurs                                                           |

---

## Types partagés

Référence : `shared/types/simulator.ts`

```typescript
// Types de bateau
type SimulatorBoatType = 'motorboat' | 'sailboat' | 'catamaran' | 'rib'

// États d'usure
type SimulatorWearLevel = 'new' | 'good' | 'worn' | 'to_replace'

// Données collectées dans le simulateur
interface SimulatorBoatInput {
  boatType: SimulatorBoatType
  lengthM: number // 2–30 m
  yearBuilt: number // 1950–année courante
  navigationCategory: 'A' | 'B' | 'C' | 'D'
  hasDedicatedEngine: boolean
  hullWear: SimulatorWearLevel
  engineWear: SimulatorWearLevel | null // null si pas de moteur
  safetyWear: SimulatorWearLevel
  riggingWear: SimulatorWearLevel | null // null si motorboat/rib
  winteringZone?: SimulatorWinteringZone // 'covered' | 'outdoor' | 'sea'
}

// Résultat du calcul
interface SimulatorCostBreakdown {
  categories: SimulatorCostCategory[] // { key, minCost, maxCost }
  totalMin: number
  totalMax: number
}
```

---

## Validation backend

Référence : `app/validators/simulator.ts`

Validator VineJS `simulatorValidator` — valide `SimulatorBoatInput` :

- `boatType` : `vine.enum(SIMULATOR_BOAT_TYPES)`
- `lengthM` : `vine.number().range([2, 30])`
- `yearBuilt` : `vine.number().range([1950, currentYear])`
- `navigationCategory` : `vine.enum(['A', 'B', 'C', 'D'])`
- `engineWear` / `riggingWear` : `.nullable()` (champs optionnels selon le type)

Référence : `app/validators/simulator_lead.ts` (`POST /simulator/lead`)

- `lengthM` : `vine.number().range([2, 30])`, décimales comprises. Elle est stockée sans arrondi dans
  `simulator_leads.length_m` (`double precision`, #1276), que PostgreSQL rend en nombre.
- `totalMin` / `totalMax` : entiers, bornés à la capacité de leurs colonnes `integer`. Le calcul ne
  rend que des euros entiers ; toute autre valeur est refusée à la validation (#1276).
- `winteringZone` : `vine.enum(SIMULATOR_WINTERING_ZONES)`, facultatif et nullable (#1277). Sans valeur
  (lead ancien), le calcul applique le tarif `outdoor`.

Le rapport par e-mail (`SendSimulatorReportJob`) est **recalculé depuis le lead** : tout choix qui entre
dans `computeSimulatorCosts` doit être envoyé par le formulaire (`SimulatorLeadForm`, affiché
par `SimulatorCtaCard` et `SimulatorExitIntentModal`), validé et enregistré, sinon l'e-mail contredit l'écran (#1277).
`hasDedicatedEngine` n'est pas stocké : il se déduit d'`engineWear`, `null` quand le bateau n'a pas de
moteur. `yearBuilt` et `navigationCategory` n'entrent pas dans le calcul, mais sont enregistrés pour
recréer le bateau depuis le lien de l'e-mail (#1314).
`tests/functional/simulator/simulator_report_amounts.spec.ts` compare les montants de l'e-mail à ceux
de l'écran.

**E-mails du lead.** Le rapport (`SendSimulatorReportJob`) est dédupliqué par lead, jour et contenu : une
nouvelle simulation avec la même adresse envoie un nouveau rapport (#1310). Les relances J+3 et J+7 forment une
séquence par accord confirmé, programmée par `SendSimulatorNurturingJob` et rédigée à l'envoi par
`SendSimulatorNurturingEmail`, depuis le lead à jour.

**Accord et désinscription (#1314).**

- `simulator_follow_up_consents` garde une ligne par accord : demandé, confirmé, retiré. La case du
  formulaire, non cochée par défaut, ne fait que **demander** : l'adresse peut être celle d'un tiers.
  Le rapport porte alors un lien de confirmation, et les délais courent depuis cette confirmation.
- La dernière réponse vaut : refaire une simulation sans cocher retire l'accord. En cochant, un accord
  en attente ou confirmé depuis moins de 7 jours est gardé ; sinon un nouveau est demandé, avec sa
  propre séquence.
- `SimulatorFollowUpService.leadToFollowUp()` est relu **à l'envoi** : accord non confirmé ou retiré,
  ou compte existant à cette adresse, la relance ne part pas.
- L'adresse est enregistrée comme `users.email` (minuscules, sans espaces). `normalizeEmail()` de
  VineJS retirait aussi les points et suffixes Gmail ; le compte se retrouve désormais dans les deux cas
  (`mailboxSql()`, #1335).
- Relances, et rapport quand l'accord est demandé : lien de désinscription dans le corps et en-têtes
  `List-Unsubscribe`. Le `GET` demande confirmation, le `POST` retire l'accord sans effacer ses
  dates ; il est exempté de CSRF, le jeton signé fait foi. `updated_at` ne bouge pas : la rétention ne repart pas.
- Le jeton du bouton porte **le bateau** : chaque e-mail garde le sien. Sa destination se décide au
  clic. Connecté : `GET /simulator/add-boat`, qui propose d'ajouter le bateau à la flotte (droit
  `boats.create`, quota du plan). Déconnecté avec un compte à cette adresse : `/login`, puis cette même
  page. Sans compte : `/signup`. Si le compte existe déjà à l'envoi, le rapport le dit et son bouton
  devient « Ajouter ce bateau à ma flotte », sans lien de confirmation des relances.
- Un lead antérieur à #1314 n'a ni année ni catégorie, son lien mène à `/signup`.
- Les relances programmées avant #1314 ne partent pas : pas d'accord sur le lead, et leurs clés
  `simulator-nurture-*` sont closes par la migration (les plus anciennes, déjà rédigées en file, ne
  relisent pas le lead). Les nouvelles clés sont `simulator-follow-up-<étape>:<accord>`.
- Tests : `tests/functional/simulator/simulator_follow_up.spec.ts`.

**Suivi au back-office (#1335).** `/admin/simulator-leads`, en lecture seule, réservé aux admins plateforme
(`AdminSimulatorLeadService`), avec export CSV des filtres en cours.

- **Une ligne par adresse** : la liste montre la dernière simulation. L'historique et l'origine du lead ne
  sont pas enregistrés.
- **Rapprochement d'un lead et d'un compte** : `mailboxSql()` (`app/utils/email_mailbox.ts`), seule règle,
  partagée avec `SimulatorFollowUpService.hasAccount()`. Sans casse, et pour Gmail sans points ni suffixe
  `+…` : les leads d'avant #1314 ont été enregistrés sans eux.
- **Conversion** : `converted` si le compte a été créé après le premier contact (`created_at`),
  `existingCustomer` s'il l'a été avant, sinon `notConverted`. Le plus ancien compte vaut s'il y en a
  plusieurs. Taux = convertis / (leads − déjà clients). Une inscription avec une autre adresse n'est pas
  comptée, un compte anonymisé n'est plus rapprochable.
- **Accord** : celui du dernier accord demandé — `confirmed`, `pending` (case cochée, e-mail non confirmé),
  `withdrawn` ou `none`. Seul `confirmed` permet d'écrire au prospect.
- **Relances** du dernier accord demandé (`followUpReminderState()`,
  `app/utils/simulator_follow_up_sequence.ts`), d'après le statut de leur clé dans `queue_dedup_keys` :

  | Clé         | État affiché                                                                                        |
  | ----------- | --------------------------------------------------------------------------------------------------- |
  | absente     | non programmée                                                                                      |
  | `pending`   | programmée ; **non envoyée** si l'accord est retiré, si un compte existe ou après un jour de retard |
  | `running`   | programmée                                                                                          |
  | `completed` | envoyée                                                                                             |
  | `failed`    | en échec (l'erreur n'est pas servie)                                                                |

  Une relance abandonnée à l'envoi laisse sa clé `pending`, d'où la déduction. Les clés
  `simulator-nurture-*` d'avant #1314 ne sont pas lues : closes par la migration, elles ne disent plus
  si l'e-mail est parti.

- **Partages** : de simples compteurs, un partage étant anonyme.

---

## Calcul des coûts

Référence : `inertia/composables/use_simulator_costs.ts`

Calcul **purement côté frontend** (pas d'appel serveur). Fonction exportée : `computeSimulatorCosts(input: SimulatorBoatInput): SimulatorCostBreakdown`

### Coûts de base annuels par tranche de longueur (€)

| Longueur | Coque       | Moteur      | Sécurité | Électricité | Mouillage |
| -------- | ----------- | ----------- | -------- | ----------- | --------- |
| < 6 m    | 250–350     | 300–400     | 120–180  | 100–150     | 60–100    |
| 6–9 m    | 500–700     | 450–650     | 180–250  | 150–220     | 100–150   |
| 9–12 m   | 900–1 300   | 700–900     | 250–350  | 200–300     | 150–220   |
| 12–15 m  | 1 500–2 100 | 1 000–1 400 | 350–500  | 300–400     | 200–280   |
| > 15 m   | 2 500–3 500 | 1 600–2 000 | 450–600  | 450–550     | 250–350   |

### Gréement (voiliers/catamarans uniquement, €)

| Longueur | Base        |
| -------- | ----------- |
| < 6 m    | 300–500     |
| 6–9 m    | 500–900     |
| 9–12 m   | 800–1 400   |
| 12–15 m  | 1 200–1 800 |
| > 15 m   | 1 800–2 500 |

### Multiplicateurs par état d'usure

| État         | Multiplicateur |
| ------------ | -------------- |
| `new`        | × 0.5          |
| `good`       | × 1.0          |
| `worn`       | × 1.5          |
| `to_replace` | × 2.5          |

### Logique conditionnelle

- **Moteur** : inclus si `boatType === 'motorboat' | 'rib'` OU si `hasDedicatedEngine === true`
- **Gréement** : inclus si `boatType === 'sailboat' | 'catamaran'`
- **Électricité** : toujours inclus, état d'usure calqué sur `hullWear`
- **Mouillage** : toujours inclus, état d'usure calqué sur `hullWear`

---

## Étapes du questionnaire

La liste des étapes est **calculée dynamiquement** côté frontend selon le type de bateau.

| Ordre | Clé       | Composant                  | Condition                                 |
| ----- | --------- | -------------------------- | ----------------------------------------- |
| 1     | `boat`    | `SimulatorStepBoat.vue`    | Toujours                                  |
| 2     | `hull`    | `SimulatorStepHull.vue`    | Toujours                                  |
| 3     | `engine`  | `SimulatorStepEngine.vue`  | `motorboat`/`rib` ou `hasDedicatedEngine` |
| 4     | `safety`  | `SimulatorStepSafety.vue`  | Toujours                                  |
| 5     | `rigging` | `SimulatorStepRigging.vue` | `sailboat`/`catamaran` uniquement         |

---

## Fichiers

### Backend

| Fichier                                             | Rôle                                                                 |
| --------------------------------------------------- | -------------------------------------------------------------------- |
| `shared/types/simulator.ts`                         | Types partagés backend ↔ frontend (incl. `SimulatorLeadPayload`)     |
| `app/validators/simulator.ts`                       | Validation VineJS — `SimulatorBoatInput`                             |
| `app/validators/simulator_lead.ts`                  | Validation VineJS — `SimulatorLeadPayload`                           |
| `app/controllers/simulator_controller.ts`           | `saveSession()` — stocke en session + redirect /signup               |
| `app/controllers/simulator_lead_controller.ts`      | `store()` — capture email lead, upsert, redirect back                |
| `app/controllers/marketing_controller.ts`           | Méthode `simulator()` — rendu Inertia                                |
| `app/models/simulator_lead.ts`                      | Model Lucid — table `simulator_leads`                                |
| `app/services/simulator_lead_link_service.ts`       | Liens signés des e-mails : inscription, confirmation, désinscription |
| `app/services/simulator_follow_up_service.ts`       | Accord : demande, confirmation, retrait, contrôle à l'envoi          |
| `app/controllers/simulator_follow_up_controller.ts` | Confirmation et désinscription des relances                          |
| `app/services/simulator_lead_service.ts`            | `create()` — upsert sur email                                        |
| `app/services/boat_hull_service.ts`                 | `createFromSimulator()` — création bateau post-signup                |
| `app/controllers/new_account_controller.ts`         | Détecte session `simulatorBoat` après inscription                    |
| `start/routes/marketing.ts`                         | Routes GET (FR/EN) + POST /simulator/session + POST /simulator/lead  |

### Frontend

| Fichier                                                               | Rôle                                                   |
| --------------------------------------------------------------------- | ------------------------------------------------------ |
| `inertia/pages/marketing/simulator.vue`                               | Page principale, gestion des étapes                    |
| `inertia/pages/marketing/simulator_follow_up.vue`                     | Confirmation et désinscription des relances            |
| `inertia/composables/use_simulator_costs.ts`                          | Calcul des coûts (pure function)                       |
| `inertia/components/marketing/simulator/SimulatorStepBoat.vue`        | Étape 1 : type, longueur, année, catégorie, moteur     |
| `inertia/components/marketing/simulator/SimulatorStepHull.vue`        | Étape 2 : état de la coque                             |
| `inertia/components/marketing/simulator/SimulatorStepEngine.vue`      | Étape 3 : état du moteur                               |
| `inertia/components/marketing/simulator/SimulatorStepSafety.vue`      | Étape 4 : état du matériel de sécurité                 |
| `inertia/components/marketing/simulator/SimulatorStepRigging.vue`     | Étape 5 : état du gréement (voiliers/cata)             |
| `inertia/components/marketing/simulator/SimulatorResultCard.vue`      | Tableau coûts par catégorie + total                    |
| `inertia/components/marketing/simulator/SimulatorCtaCard.vue`         | Avantages du compte, CTA signup, puis envoi par e-mail |
| `inertia/components/marketing/simulator/SimulatorExitIntentModal.vue` | Fenêtre de départ : CTA signup, puis envoi par e-mail  |
| `inertia/components/marketing/simulator/SimulatorLeadForm.vue`        | Formulaire e-mail, partagé par la carte et la fenêtre  |

### i18n

Clés dans `resources/lang/{fr,en}/marketing.json`, namespace `marketing.simulator.*`.  
Lien footer dans `resources/lang/{fr,en}/public.json` → `public.footer.simulator`.

---

## Création automatique du bateau

Référence : `app/services/boat_hull_service.ts#createFromSimulator`

```typescript
async createFromSimulator(organizationId: number, data: SimulatorBoatInput): Promise<Boat>
```

Mappe `SimulatorBoatInput` → modèle `Boat` :

- `name` : `"Mon bateau {boatType} {lengthM}m"` (nom par défaut modifiable ensuite)
- `propulsionType` : `'motorboat'` si `motorboat`/`rib`, sinon `data.boatType`
- `type`, `lengthM`, `yearBuilt`, `navigationCategory` : copiés directement

La session `simulatorBoat` est **supprimée après usage** (`session.forget('simulatorBoat')`).

---

## Référence réglementaire

Le barème de coûts est inspiré de la **Division 240 – Annexe 240-A.2** (Registre de Vérification Spéciale) qui définit les catégories de vérification :

- Équipements de sécurité (gilets, extincteurs, signaux, VHF, EPIRB)
- Coque / construction
- Propulsion
- Mouillage
- Feux de signalisation
- Assèchement
- Gréement dormant
- Gaz / électricité

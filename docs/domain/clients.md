# Domaine — Clients (CRM léger)

> Documentation du module **clients** (CRM léger) et de son **lien avec les
> réservations** : rattachement d'une réservation à une fiche client, historique
> côté client et blocage des clients blacklistés. Couvre l'epic #108 (CRM), en
> particulier le lot **#275** (lien réservation ↔ client).
>
> Modules liés : [`reservations-and-pricing.md`](./reservations-and-pricing.md)
> (réservations) et [`invoicing.md`](./invoicing.md) (le client d'un devis/facture).

---

## 1. Objectif fonctionnel

Gérer un **répertoire de clients** par organisation et le relier au reste du
domaine (réservations, devis/factures) :

1. **CRUD clients** : coordonnées, permis de navigation, statut, notes, consentement RGPD.
2. **Rattacher une réservation à un client** (optionnel) tout en conservant les
   informations client en **snapshot texte** sur la réservation.
3. **Historique** : voir toutes les réservations d'un client sur sa fiche.
4. **Blocage blacklist** : refuser toute réservation pour un client `blacklisted`.

Le module clients est une **fonctionnalité du plan Enterprise** (gating
`canManageClients`). Les réservations, elles, restent disponibles pour toute
organisation ; le rattachement à un client est un **plus** optionnel.

---

## 2. Modèle de données

### `clients`

| Colonne                    | Type                                       | Notes                        |
| -------------------------- | ------------------------------------------ | ---------------------------- |
| `organization_id`          | FK organisations, `CASCADE`                | Scope obligatoire            |
| `first_name` / `last_name` | string                                     | `fullName` = concaténation   |
| `email`                    | string, nullable                           |                              |
| `phone`                    | string, nullable                           |                              |
| `address`                  | string, nullable                           |                              |
| `navigation_permit_number` | string, nullable                           |                              |
| `navigation_permit_type`   | string, nullable                           | Titres de navigation (#585)  |
| `status`                   | enum `active` / `inactive` / `blacklisted` | Défaut `active`              |
| `notes`                    | text, nullable                             |                              |
| `gdpr_consent_at`          | datetime, nullable                         | Consentement RGPD (#276)     |
| `anonymized_at`            | datetime, nullable                         | Anonymisé si non-null (#276) |

**`navigation_permit_type` (#585).** Même vocabulaire que
`crew_certifications.type` (`shared/types/navigation_title.ts`), plus `none`
(« aucun permis »). La colonne reste un texte libre en base : c'est le validator
VineJS qui contraint les valeurs, via `ACCEPTED_CLIENT_PERMIT_TYPES`
(`shared/types/client.ts`).

Les valeurs écrites avant #585 — `coastal`, `offshore`, `inland` — restent
**acceptées en création comme en mise à jour** et gardent un libellé. Elles ne
sont plus proposées à la saisie, mais une fiche qui en porte une la conserve
sélectionnée dans le formulaire : sans cela, un simple enregistrement aurait
effacé le permis du client.

### Lien sur `boat_reservations` (#275)

| Colonne     | Type                                            | Notes                  |
| ----------- | ----------------------------------------------- | ---------------------- |
| `client_id` | FK `clients`, **`SET NULL`**, nullable, indexée | Rattachement optionnel |

Les champs `client_name` / `client_email` / `client_phone` de la réservation sont
**conservés comme snapshot dénormalisé** : la réservation reste lisible même si le
client est délié ou supprimé (`SET NULL`).

> **Choix de conception** : le modèle `BoatReservation` expose `clientId` en
> **colonne simple, sans `@belongsTo(() => Client)`**. Déclarer la relation
> faisait dépasser la limite de profondeur du typage `preload` de Lucid (même
> famille de problème que les relations auto-référentes des factures) et cassait
> le typage d'autres relations. Le client est donc résolu par **requête directe
> org-scopée** dans le service, ce qui suffit à tous les usages.

---

## 3. Lien réservation ↔ client (#275)

### Résolution & org-scoping

À la **création** et à la **mise à jour** d'une réservation,
`BoatReservationService.#resolveClientId(organizationId, clientId)` :

- retourne `null` si aucun client n'est fourni **ou** si l'id n'appartient pas à
  l'organisation (un `client_id` d'une autre org est **silencieusement ignoré** —
  protection IDOR, cohérent avec les factures) ;
- lève `ReservationBlacklistedClientError` si le client est **blacklisté**.

### Blocage blacklist

```
   réservation (create / update) ─▶ #resolveClientId ─┬─ client absent / autre org ─▶ client_id = null
                                                       ├─ client actif/inactif      ─▶ client_id = id
                                                       └─ client blacklisté         ─▶ ❌ ReservationBlacklistedClientError
```

Le contrôleur mappe l'erreur en flash `flash.reservation.blacklistedClient` et
refuse l'opération (aucune réservation créée / aucune modification appliquée).

### Historique côté client

- `BoatReservationService.listForClient(orgId, clientId)` : toutes les
  réservations du client dans l'organisation, plus récentes d'abord, bateau
  préchargé.
- `ClientsController.show` (`GET /clients/:id`, **gaté Enterprise**) rend la fiche
  client `inertia/pages/clients/show.vue` : informations + tableau de l'historique
  des réservations. Accessible via le bouton « Voir » de la liste des clients.
  Props typées par `ClientShowProps` (`shared/types/client.ts`), partagé entre
  le contrôleur et la page (#1062). Module CRM inactif (accès résiduel) :
  `readOnly: true` — la fiche affiche l'encart `clients.readOnlyNotice`, comme la
  liste, et masque anonymisation et gestion des documents (#1185). L'export RGPD
  reste proposé (`canExport`, indépendant du module) : la route l'autorise en
  lecture seule au titre du droit légal.

### Synergie facturation (#288)

`InvoiceService.createQuoteFromReservation` privilégie désormais le
`reservation.clientId` (FK) pour rattacher le devis au client, et ne retombe sur
la résolution par **email snapshot** que si la FK est absente. Le lien direct
livré ici remplace donc la dépendance email notée en #288.

---

## 4. Documents clients (#274)

Réutilise le sous-système média polymorphe (`entity_type='client'`).

- **Upload / suppression / téléchargement** via `ClientMediaController`
  (`storeDocument` / `destroy` / `downloadMedia`), org-scopé et gaté Enterprise.
  ACL : `ClientPolicy.update` pour l'upload et la suppression, `ClientPolicy.view`
  pour le téléchargement — le même seuil que la fiche (#846). Réutilise `MediaService` et
  `storeBoatDocumentValidator` (PDF/DOCX/XLSX/CSV, 20 Mo). Le `Content-Type` du
  téléchargement suit `media.format` (`contentTypeForMediaFormat`), pas l'en-tête
  Cloudinary (#784).
- **Dossier Cloudinary** : `CloudinaryFolders.clientDocuments(orgSlug, clientId)`.
- **Cleanup** : `ClientService.delete(org, client)` supprime les médias
  (`deleteAllForEntity`, décrément quota) avant la suppression de la ligne.
- **Fiche client** : section « Documents » (`ClientDocuments.vue` +
  `ClientDocumentAddModal.vue`), documents exposés par `show()` via `toMediaRow`.

---

## 5. Conformité RGPD (#276)

### Consentement

Champ `gdprConsent` (booléen) dans les payloads/validators create & update.
`ClientService` pose `gdpr_consent_at = now()` la **première fois** que le
consentement est donné (conservé si déjà présent), et l'efface sur `false`. Case
à cocher dans `ClientForm.vue`, état affiché sur la fiche.

### Anonymisation (droit à l'effacement)

`ClientService.anonymize(org, client, i18n)` — **idempotente** (no-op si déjà
anonymisé), transactionnelle :

```
anonymize ─┬─ PII → « Client anonymisé » / null, gdpr_consent_at → null
           ├─ documents supprimés (Cloudinary + quota)
           ├─ réservations liées : client_id CONSERVÉ, snapshot texte anonymisé
           └─ anonymized_at = now()  ⇒ verrouille la ré-édition
```

**Langue du nom de remplacement (#1192).** « Client anonymisé » / « Anonymized
client » (`clients.gdpr.placeholderFirstName` / `placeholderLastName`) est écrit
**une fois**, dans la langue de l'admin qui anonymise : une organisation n'a pas
de locale propre. Le nom n'est pas retraduit à l'affichage : chacun voit le même
libellé, et les devis, exports et flux d'agenda le reprennent tel quel. Les
clients anonymisés avant #1192 gardent « Client anonymisé ». Pour savoir si un
client est anonymisé, lire `anonymized_at`, jamais le nom.

**Ce qui garde le nom.** Les factures émises (`client_name`, pièces comptables)
et les états des lieux signés (`signer_name`, PDF archivé, preuve en cas de
litige) conservent le nom du client qu'ils portent déjà.

Un client anonymisé est **gelé** : `ClientService.update` lève
`ClientAlreadyAnonymizedError` (flash `flash.clients.alreadyAnonymized`), et la
fiche masque l'édition/anonymisation + affiche un badge « Anonymisé ».
Capacité `clients.anonymize` **admin-only** (`ClientPolicy.anonymize`).

**Devis et factures (#1235).** Le nom de remplacement est aussi écrit sur
`invoices.client_name` pour les factures en brouillon et les devis jamais
convertis, quel que soit leur statut. Factures émises, avoirs et devis convertis
gardent le nom : voir `docs/domain/invoicing.md`, « Verrouillage d'une facture
émise ». Les notes et les lignes, en texte libre, ne sont pas modifiées.

### Export (portabilité)

`GET /clients/:id/export` → `ClientService.exportData` renvoie un JSON en pièce
jointe (`client-<id>.json`) : client + historique réservations + métadonnées
documents. ACL `ClientPolicy.update`, gaté Enterprise.

---

## 6. Frontend

- **Sélecteur de client** (optionnel) dans `ReservationForm.vue` et
  `ReservationEditModal.vue` : `clientOptions` (via
  `ClientService.listOptions(orgId)`) est propagé depuis `boats/reservations.vue`
  → `ReservationList` → modale. Sélectionner un client remplit automatiquement le
  **nom snapshot** ; le `client_id` est envoyé au submit (converti en nombre via
  `form.transform`, `null` si « Aucun »).
- **Fiche client** `inertia/pages/clients/show.vue` : en-tête (nom + badge de
  statut), carte informations, section « Historique des réservations » (ou état
  vide). Lien « Voir » ajouté sur chaque ligne de `clients/index.vue`.

---

## 7. Routes

Sous `middleware.auth()` (voir `start/routes/clients.ts`) :

| Méthode & chemin                           | Action                      | Rôle                                                    |
| ------------------------------------------ | --------------------------- | ------------------------------------------------------- |
| `GET /clients`                             | `index`                     | Liste filtrable/paginée                                 |
| `GET /clients/:id`                         | `show`                      | Fiche client + historique réservations (#275)           |
| `POST /clients`                            | `store`                     | Créer un client                                         |
| `PUT /clients/:id`                         | `update`                    | Modifier un client                                      |
| `DELETE /clients/:id`                      | `destroy`                   | Supprimer (admin) → délie les réservations (`SET NULL`) |
| `POST /clients/:id/documents`              | `ClientMedia.storeDocument` | Upload document (#274)                                  |
| `DELETE /clients/:id/media/:mediaId`       | `ClientMedia.destroy`       | Supprimer un document (#274)                            |
| `GET /clients/:id/media/:mediaId/download` | `ClientMedia.downloadMedia` | Télécharger (#274)                                      |
| `POST /clients/:id/anonymize`              | `anonymize`                 | Anonymiser (admin, #276)                                |
| `GET /clients/:id/export`                  | `exportData`                | Export RGPD JSON (#276)                                 |

Réservations concernées : `POST` / `PATCH /boats/:boatId/reservations` acceptent
désormais un `clientId` optionnel.

---

## 8. Sécurité & gating

- **Gating module** : `QuotaService.assertCanManageClients` /
  `canManageClients` (via les quotas effectifs — le tier Enterprise, ou le module
  add-on `crm_invoicing` souscrit sur le socle Pro, cf. #327). Un accès sans la
  capacité est redirigé vers **`/settings/billing`** (`BILLING_SETTINGS_PATH`,
  `shared/constants/billing.ts`) avec un flash qui nomme le module manquant.
  Ne jamais rediriger vers `/` : cette route redirige sur `/en` (home marketing
  publique), dont le layout ne rend aucun toast — la redirection y est muette et
  se lit comme une déconnexion (#456). Un utilisateur **sans organisation** est un
  cas distinct : `loadOrgForRead` lève `UserNotInOrganizationError`, traitée par le
  handler global (retour à l'accueil), car `/settings/billing` planterait sur
  `PLAN_LIMITS[org.plan]` (#279).
- **ACL** : `ClientPolicy` (Bouncer) — `delete` réservé aux admins. `view`
  (capability `clients.create`, faute de `clients.view`) garde la liste, la fiche
  et le téléchargement des documents : un `mechanic` ou un `boat_owner` de
  l'organisation reçoit un 403 sur les trois (#846).
- **Org-scoping / IDOR** : toute lecture/écriture passe par
  `getForOrganizationOrFail` / `#resolveClientId` org-scopés ; un id d'une autre
  organisation renvoie `NotFound` (redirect) ou est ignoré.

---

## 9. i18n

- Namespace **`clients`** : `columns.*`, `fields.*`, `status.*`, `form.*`,
  `view`, `show.{back,info,reservationHistory,noReservations}`.
- Namespace **`reservations`** : `form.client`, `form.noClientOption`.
- Namespace **`flash`** : `flash.reservation.blacklistedClient`,
  `flash.clients.*`.
- Clés présentes dans **les deux locales** (`en` + `fr`).

---

## 10. Fichiers clés

| Rôle                 | Fichier                                                                                                                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Contrôleur clients   | `app/controllers/clients_controller.ts` (dont `show`)                                                                                  |
| Service clients      | `app/services/client_service.ts` (`listOptions`, `getForOrganizationOrFail`)                                                           |
| Service réservations | `app/services/boat_reservation_service.ts` (`#resolveClientId`, `listForClient`)                                                       |
| Transformer client   | `app/transformers/client_transformer.ts`                                                                                               |
| Erreur métier        | `app/exceptions/reservation_errors.ts` (`ReservationBlacklistedClientError`)                                                           |
| Modèle               | `app/models/boat_reservation.ts` (`clientId`)                                                                                          |
| Types partagés       | `shared/types/client.ts`, `shared/types/reservation.ts`                                                                                |
| Frontend             | `inertia/pages/clients/{index,show}.vue`, `inertia/components/reservations/{ReservationForm,ReservationEditModal,ReservationList}.vue` |

---

## 11. Tests

- **Fonctionnels** `tests/functional/boats/reservation_client_link.spec.ts` :
  lien à la création ; refus blacklist (création + mise à jour) ; `client_id`
  cross-org ignoré ; suppression d'un client → `client_id` NULL + snapshot
  conservé ; historique exposé sur la fiche client.
- **Front (Vitest)** : sélecteur de client dans le formulaire de réservation
  (`reservation_form.spec.ts`).

---

## 12. Hors périmètre / évolutions

- Autres lots CRM de l'epic #108 (import CSV, etc.). L'**export** CSV des fiches
  existe depuis #879 : `GET /clients/export.csv` (hors anonymisées, journal
  `client.export_bulk`) — voir `docs/domain/csv-import-export.md`.
- Documentation exhaustive du CRUD clients de base (#273) — cette page se
  concentre sur le lien réservation ↔ client (#275).

# 2026-12-18 — Back-office plateforme : messages de contact (#1125)

Quatrième lot de l'espace d'administration plateforme (série ouverte par #1121). Les messages du formulaire de contact public arrivaient par e-mail seulement ; on peut maintenant les relire et les retrouver dans l'application.

- **Routes** (groupe `/admin`, derrière `middleware.platformAdmin()` : **404** pour tout autre visiteur, anonyme et admin d'organisation compris) :
  - `GET /admin/contact-messages` (`admin.contactMessages.index`) : liste paginée (25 par page, les plus récents d'abord). Recherche `q` sur l'e-mail, le nom complet (prénom + nom) et l'organisation déclarée, insensible à la casse, avec `%`/`_` échappés. Filtre `subject` sur les sujets du formulaire (`demo`, `pricing`, `migration`, `technical`, `partnership`, `other`). Une valeur inconnue est ignorée, la page est bornée.
  - `GET /admin/contact-messages/:id` (`admin.contactMessages.show`, `id` au format uuid — sinon 404) : message complet en lecture seule. Un message absent (ou déjà purgé par la rétention de 24 mois) renvoie vers la liste avec le flash `flash.admin.contactMessageNotFound`.
- **Liste** : expéditeur (lié à la fiche) et son e-mail, sujet, organisation déclarée, aperçu des 140 premiers caractères du message, date de réception.
- **Fiche** : message complet avec ses retours à la ligne, sujet, expéditeur, e-mail, organisation, taille de flotte, langue du formulaire, date de réception, et un bouton « Répondre par e-mail » (`mailto:`, ouvert dans le client mail).
- **L'adresse IP n'est jamais servie** : colonnes explicites dans le service, liste blanche dans le transformer.
- **Navigation** : onglet « Messages » dans `AdminShell`. La tuile « Messages de contact » du tableau de bord `/admin` ouvre la liste.
- **Hors périmètre** : statut traité / non traité, réponse depuis l'application, suppression.
- **Code** : `AdminContactMessagesController` → `AdminContactMessageService`, `admin_contact_message_transformer` pour la fiche, types dans `shared/types/admin.ts`, constantes dans `shared/constants/admin.ts`, erreur `AdminContactMessageNotFoundError` (`DomainError`, dans `app/exceptions/platform_admin_errors.ts`).
- **i18n** : `admin.nav.contactMessages`, `admin.contactMessages.*` (libellés des sujets compris, `marketing.json` étant backend-only) et `flash.admin.contactMessageNotFound`, en EN et en FR.
- **Pas d'entrée dans la base de connaissance du copilote** : c'est un outil interne, invisible des clients.
- **Tests** : `tests/functional/admin/contact_messages.spec.ts` (404 pour un anonyme et pour un admin d'organisation, liste sans IP, aperçu tronqué, recherche, `%` échappé, filtre sujet, valeurs inconnues, pagination, fiche complète sans IP, message absent, identifiant non uuid) et `tests/inertia/admin_contact_messages.spec.ts` (tableau, état vide, pagination qui garde les filtres, filtre sujet qui ramène en page 1, fiche, bouton `mailto:`). `admin_back_office.spec.ts` couvre le nouvel onglet et la tuile cliquable du tableau de bord.

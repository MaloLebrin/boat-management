# 2026-12-21 — Fiche client : la lecture seule du module CRM est enfin affichée (#1185)

`ClientsController.show` envoyait `readOnly: !moduleActive` à `clients/show`, mais la page ne déclarait pas la prop : après résiliation du module CRM, la fiche n'affichait aucun encart, contrairement à la liste des clients.

- **Cause.** `readOnly` absente du `defineProps` de `inertia/pages/clients/show.vue` ; rien ne vérifiait le contrat entre `inertia.render` et la page (`tsc -b` ne lit pas les `.vue`).
- **Correctif.** Nouveau type `ClientShowProps` (`shared/types/client.ts`), utilisé par le contrôleur (`const props: ClientShowProps`) et par la page (`defineProps<ClientShowProps>()`). En lecture seule, la fiche affiche le même `BaseAlert` d'avertissement que la liste (`clients.readOnlyNotice`) et masque le bouton « Anonymiser » et la gestion des documents, indépendamment de `canManage` / `canAnonymize`.
- **Export RGPD.** Nouvelle prop `canExport` (policy `update`, sans condition de module) : le lien « Exporter » reste visible en lecture seule, comme l'autorise déjà la route `clients.export` (droit légal). Il était jusqu'ici masqué à tort avec le module inactif.
- **Comportement.** Module actif : inchangé. Aucune route ni clé i18n ajoutée.
- **Tests.** `tests/inertia/client_show_read_only.spec.ts` : encart, actions et export RGPD selon `readOnly`, et partage du type entre contrôleur et page.

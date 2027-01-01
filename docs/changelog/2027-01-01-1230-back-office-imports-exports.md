# 2027-01-01 — Back-office : suivre et relancer les imports et exports (#1365)

`/admin/data-transfers` montre au support les imports CSV et les exports en arrière-plan de tous les clients, et relance ceux qui sont en échec ou bloqués.

- **Écran** : type, organisation, demandeur, nombre de lignes, dates et état. Filtres par nature et par état, recherche par organisation ou e-mail. « Bloqué » veut dire en file depuis plus de 15 minutes. Une tuile du tableau de bord compte les échecs et les blocages.
- **Données du client** : ni lignes du fichier, ni export, ni lien de téléchargement, ni message d'erreur brut. Un import en échec porte une raison choisie dans une liste fermée.
- **Relance** : `POST /admin/data-transfers/imports/:id/retry` et `…/exports/:id/retry`, avec confirmation, consignées au journal (`dataImportRetried`, `dataExportRetried`). Refusée, avec sa raison, si l'état a changé, si le job est encore en file, si l'export a expiré, si le demandeur ou le bateau n'est plus là, si le demandeur est suspendu ou n'a plus les droits requis, si le plan ne permet plus l'import ou l'export, si le flag `csvImport` est coupé, ou si des lignes du fichier ont été créées depuis l'aperçu.
- **Import à confirmer** : jamais relancé, le support ne valide pas à la place du client.
- **Imports en échec conservés** : ils étaient effacés aussitôt, ils restent maintenant 7 jours (`status = 'failed'`, `failed_at`, `failure_reason`), puis `PurgeFailedImports` les supprime (01:45). Pour le client, rien ne change.
- **Pas de double traitement** : l'import et l'export verrouillent leur ligne pendant tout le traitement. Un job livré deux fois n'importe et ne génère qu'une fois. Une erreur SQL pendant ce traitement laisse bien un échec, notifié au client. Le job d'import revérifie aussi que le demandeur n'est pas suspendu et garde le droit d'importer. Un export prêt est notifié même si son entrée d'audit échoue.
- **Hors périmètre** : les exports RGPD et les imports de 500 lignes ou moins se jouent dans la requête, il n'y a rien à relancer. Outil interne : pas d'entrée dans la base de connaissance du copilote.
- **Tests** : `tests/functional/admin/data_transfers.spec.ts`, `tests/functional/admin/data_transfers_retry.spec.ts`, `tests/integration/jobs/purge_failed_imports.spec.ts`, `tests/inertia/admin_data_transfers.spec.ts`.

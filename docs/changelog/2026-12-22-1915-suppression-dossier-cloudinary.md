# 2026-12-22 — Suppression d'un dossier Cloudinary : PDF compris, dossiers voisins épargnés (#1236)

Les documents d'un client anonymisé ou supprimé restaient sur Cloudinary, et vider un dossier pouvait en vider d'autres.

- **PDF laissés en ligne.** `CloudinaryService.deleteFolder` ne précisait pas de type, or l'API ne vise alors que les images. Les fichiers `raw` sont maintenant supprimés aussi.
- **Dossiers voisins vidés.** Le préfixe est textuel : `boats/1` visait aussi `boats/10`, et l'organisation `acme` aussi `acme-2`. Il se termine maintenant par `/`.
- **Échec ignoré.** `MediaService.deleteAllForEntity` appelle Cloudinary avant d'effacer les lignes `media`. En cas d'échec, lignes et quota sont gardés, et la réconciliation hebdomadaire (#859) reprend ceux dont l'entité a disparu.
- **Anonymisation d'un client.** Refusée avec un message si ses documents n'ont pas pu être supprimés (`ClientDocumentsDeletionError`, `flash.clients.documentsDeletionFailed`) ; elle peut être relancée.
- **Non repris.** Les fichiers déjà laissés sur Cloudinary n'ont plus de ligne `media` : les retrouver demande de lister Cloudinary par préfixe.
- **Tests.** `tests/unit/services/cloudinary_delete_folder.spec.ts` et `tests/functional/clients/client_documents_erasure.spec.ts`.

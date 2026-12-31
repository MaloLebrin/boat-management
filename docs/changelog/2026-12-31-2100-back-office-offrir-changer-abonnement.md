# 2026-12-31 — Back-office : offrir ou changer l'abonnement d'une organisation

Depuis la fiche d'une organisation (`/admin/organizations/:id`), l'admin plateforme peut faire un geste commercial sans ouvrir Stripe.

- **Offrir un abonnement** Pro ou Entreprise à une organisation qui n'en a pas, pour 1 à 24 mois ou sans limite, sans carte bancaire — `POST /admin/organizations/:id/subscription` (`planTier`, `duration`).
- **Changer de plan** (Pro ↔ Entreprise), payant ou offert : immédiat, sans prorata, le nouveau prix vaut au prochain renouvellement — `PUT …/subscription/plan` (`planTier`).
- **Offrir des mois** à un client déjà abonné — `POST …/subscription/free-period` (`duration`). Refusé en cas d'impayé, de fin déjà programmée, et pour une durée limitée sur une facturation annuelle.
- **Offrir des modules** (charter, CRM et facturation, bateaux supplémentaires) sur le plan Pro, ou les retirer — `PUT …/granted-module` (`module`, `quantity`, 0 pour retirer). Un module payé par le client n'est jamais modifié.
- **Stripe reste la source de vérité** : le plan n'est écrit que par la synchro existante. Les offres sont des coupons à 100 % (`fleetai-offer-*`), créés à la première utilisation. À la fin d'une offre, le prix normal s'applique ; sans carte, le bandeau et le rappel J-7 existants préviennent, puis Stripe arrête l'abonnement.
- **Journal** : cinq nouvelles actions (abonnement offert, plan changé, mois offerts, module offert, module retiré), avec plans, durée et échéance. Aucune migration.
- **Synchro Stripe** : l'organisation est relue sous verrou, pour qu'un webhook simultané ne renvoie pas l'e-mail de changement de plan ; passer à Entreprise n'annonce plus la « désactivation » de modules que ce plan inclut.
- **Hors périmètre** : arrêter un abonnement se fait dans Stripe. Outil interne : pas d'entrée dans la base de connaissance du copilote.
- **Tests** : `tests/functional/admin/organization_subscription.spec.ts`, `tests/inertia/admin_organization_subscription.spec.ts`.

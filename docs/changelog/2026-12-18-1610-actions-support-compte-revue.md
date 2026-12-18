# 2026-12-18 — Actions de support sur un compte : suites de la revue (#1135)

Corrections apportées à la PR #1143 après revue.

- **Jetons de l'API publique** : « Couper tous les accès » et « Suspendre » suppriment aussi les jetons créés par le compte (`ApiTokenService.revokeAllCreatedBy()`, dans la transaction de l'action), dans toutes ses organisations. Ils appartiennent à l'organisation, mais un compte compromis ou suspendu gardait par eux un accès à ses données. Les jetons créés par les autres membres restent. Les messages de confirmation et le flash le disent.
- **`audit_logs`** : un lien de réinitialisation envoyé depuis le back-office n'écrit plus `auth.reset_requested` dans le journal que l'organisation lit (`PasswordResetService.sendResetLink(email, { audit: false })`, type `ResetTokenOptions` dans `shared/types/password_reset.ts`). La demande faite par l'utilisateur y reste.
- **E-mails hors transaction** : le commentaire du service et la doc disent maintenant ce qui se passe vraiment. Un envoi en échec annule l'entrée du journal, en laissant au plus un jeton orphelin qui expire. Un commit en échec après l'envoi laisse un e-mail parti sans entrée.
- **Journal** : l'e-mail des comptes cibles est lu par une seconde requête sur la clé primaire, pour les seuls ids de la page. La jointure sur `target_id` castait `users.id` et parcourait la table à chaque page.
- **Ids hors bornes** : `GET /admin/users/:id` et les actions de support traitent un id au-delà d'un `integer` PostgreSQL comme introuvable (`isPgIntegerId`, `shared/helpers/query.ts`) au lieu de répondre 500.
- **Tests** : jetons API révoqués (ceux du compte seulement, sans `audit_logs`), lien de réinitialisation sans `auth.reset_requested`, id hors bornes en lecture et en écriture, libellé d'une cible supprimée au journal (`tests/functional/admin/user_support.spec.ts`) ; `isPgIntegerId` (`tests/unit/helpers/query.spec.ts`).

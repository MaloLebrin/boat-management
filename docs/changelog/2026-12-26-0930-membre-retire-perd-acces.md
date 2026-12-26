# 2026-12-26 — Un membre retiré perd vraiment l'accès à l'organisation (#1283)

Un membre retiré gardait l'accès si l'organisation était son organisation active, et l'ouverture de l'annuaire, par lui ou par un admin, recréait son adhésion avec le rôle `admin`.

- **Cause.** Le retrait supprimait l'adhésion sans changer `users.organization_id`. L'annuaire prenait ce compte pour une adhésion perdue et la recréait.
- **Retrait.** Le compte bascule sur la plus ancienne de ses autres organisations, ou n'en a plus. Le retrait et le départ volontaire partagent `OrganizationMemberService.detach`, dans une transaction.
- **Réparation des adhésions.** Une adhésion manquante est recréée en `member`. Seule une organisation sans aucun admin en reçoit un : son compte le plus ancien.
- **Compte sans organisation.** Le diagnostic de panne et la recherche de pièce publics répondaient 500 ; ils suivent maintenant le régime d'un visiteur anonyme (plafond par session, budget public).
- **Comptes déjà touchés.** Ce correctif ne les modifie pas. La requête ci-dessous, en lecture seule, liste les membres retirés encore rattachés, avec le rôle recréé s'il y en a un et la dernière invitation acceptée depuis (alors le rattachement est voulu).

```sql
SELECT DISTINCT ON (u.id, n.organization_id)
  u.id AS user_id, n.organization_id, n.created_at AS removed_at,
  m.id AS membership_id, m.role, m.created_at AS membership_created_at,
  (SELECT max(i.accepted_at) FROM organization_invitations i
    WHERE i.organization_id = n.organization_id
      AND lower(i.email) = lower(u.email)
      AND i.accepted_at > n.created_at) AS reinvited_at
FROM notifications n
JOIN users u ON u.id = n.user_id
LEFT JOIN organization_memberships m
  ON m.user_id = u.id AND m.organization_id = n.organization_id
WHERE n.type = 'member.removed'
  AND (n.metadata->>'removedUserId')::int = u.id
  AND (m.id IS NOT NULL OR u.organization_id = n.organization_id)
ORDER BY u.id, n.organization_id, n.created_at DESC;
```

- **Tests.** `member_removal_access.spec.ts` (fonctionnel, dont toutes les pages sans paramètre pour un compte sans organisation) et `member_removal.spec.ts` (navigateur).

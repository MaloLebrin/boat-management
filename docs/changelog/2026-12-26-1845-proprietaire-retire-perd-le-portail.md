# 2026-12-26 — Un propriétaire de bateau retiré perd aussi le portail (#1295, suite de #1283)

Le retrait d'un membre `boat_owner` supprimait son adhésion, mais pas ses rattachements aux bateaux (`boat_owners`). Le portail `/owner/boats` n'ouvre que sur ce pivot : le compte y gardait factures, documents, dépenses et demandes de travaux.

- **Retrait et départ volontaire.** Les rattachements du compte aux bateaux de l'organisation sont supprimés dans la même transaction que l'adhésion. Ceux d'une autre organisation restent.
- **Nouvelle invitation.** Accepter une invitation sur un bateau déjà rattaché échouait sur l'index unique de `boat_owners`. L'invitation remplace maintenant les anciens rattachements : le compte n'a que les bateaux qu'elle liste.
- **Propriétaires déjà retirés.** Ils gardent le portail tant que leurs rattachements existent. Cette requête, en lecture seule, les liste ; ils se retirent sur la page de modification du bateau.

```sql
SELECT o.user_id, b.organization_id, o.boat_id, b.name AS boat_name, o.created_at
FROM boat_owners o
JOIN boats b ON b.id = o.boat_id
LEFT JOIN organization_memberships m
  ON m.user_id = o.user_id AND m.organization_id = b.organization_id
WHERE m.id IS NULL
ORDER BY b.organization_id, o.user_id, o.boat_id;
```

- **Tests.** `member_removal_access.spec.ts` (retrait, bateau d'une autre organisation conservé, réinvitation).

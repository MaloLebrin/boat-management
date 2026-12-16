# 2026-12-16 — Adresses e-mail de compte en minuscules (#1114)

Un compte créé avec `Marie@Example.com` ne pouvait pas se connecter avec `marie@example.com` : la connexion comparait l'adresse à l'identique, alors que le modèle `User` la stocke en minuscules depuis le 2026-06-14. Les comptes antérieurs pouvaient garder leur casse, et le contrôle `unique` du signup comparait la saisie brute. Une adresse déjà prise sous une autre casse provoquait alors une erreur 500 au lieu d'un message.

## Comportement

- **Validators de compte** (`app/validators/user.ts` : connexion, inscription, mot de passe oublié) : l'adresse est `trim()` puis passée en minuscules **avant** `email()` et `unique()`. La connexion et la réinitialisation fonctionnent quelle que soit la casse saisie, et le signup refuse proprement une adresse prise sous une autre casse.
- **Helper** `normalizeEmail()` (`shared/helpers/email.ts`), utilisé par le hook du modèle et par les recherches de compte par adresse : `UserService`, `PlatformAdminService`, `OrganizationMemberService.addMember`, `CrewPlanningService`, `NotificationAudienceService`. Les `whereRaw('lower(email) = ?')` sur `users` deviennent des `where('email', …)` qui utilisent l'index unique.
- `DEMO_EMAIL` et `ADMIN_EMAIL` (seeder) sont normalisés : une variable d'environnement en casse mixte ne rend plus le compte introuvable.

## Migration `1902000000000_normalize_users_email_case`

1. **Doublons à la casse près** (`Marie@x.fr` et `marie@x.fr`) : la migration **échoue** et liste les adresses avec leurs ids. Deux comptes distincts ne se fusionnent pas automatiquement : à trancher à la main avant de relancer.
2. Passage en minuscules de `users.email`, `password_reset_tokens.email` et `email_verification_tokens.email`.
3. Contrainte `users_email_lowercase` (`check (email = lower(email))`) : aucune écriture, même hors du modèle, ne peut réintroduire une majuscule.

`down()` retire la contrainte. La casse d'origine n'est pas restaurée.

**Avant le déploiement** : vérifier les doublons en production.

```sql
select lower(email), array_agg(id) from users group by lower(email) having count(*) > 1;
```

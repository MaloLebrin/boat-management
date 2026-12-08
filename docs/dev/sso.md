# SSO OIDC — configurer Google et Microsoft (#874)

Connexion « Continuer avec Google / Microsoft », réservée au plan Entreprise.
Règles métier : [`docs/domain/auth-acl.md`](../domain/auth-acl.md) « Connexion SSO ».

Les identifiants ne vivent **que** dans l'environnement (`start/env.ts`,
`.env.example`) — jamais dans le code ni dans la base. Sans la paire d'un
fournisseur, son bouton disparaît de `/login` et ses routes refusent.

| Variable                  | Rôle                                                       |
| ------------------------- | ---------------------------------------------------------- |
| `GOOGLE_CLIENT_ID`        | Identifiant client OAuth Google                            |
| `GOOGLE_CLIENT_SECRET`    | Secret client Google                                       |
| `MICROSOFT_CLIENT_ID`     | « Application (client) ID » Entra ID                       |
| `MICROSOFT_CLIENT_SECRET` | Secret client Entra ID                                     |
| `MICROSOFT_TENANT`        | `organizations` (défaut), `common`, `consumers` ou un GUID |

## Google

1. Google Cloud Console → _API et services_ → _Identifiants_ → _ID client OAuth_
   de type « Application Web ».
2. URI de redirection autorisé : `<APP_URL>/auth/sso/google/callback`.
3. Écran de consentement : champs d'application `openid`, `email`, `profile`.

Google renvoie `email_verified` : une adresse non vérifiée ne lie ni ne crée
aucun compte.

## Microsoft Entra ID

1. Portail Azure → _Inscriptions d'applications_ → _Nouvelle inscription_,
   comptes « de n'importe quel annuaire d'organisation » (locataire
   `organizations`).
2. URI de redirection (Web) : `<APP_URL>/auth/sso/microsoft/callback`.
3. _Certificats et secrets_ → nouveau secret client.
4. **Obligatoire** — _Configuration du jeton_ → _Ajouter une revendication
   facultative_ → jeton d'ID → `xms_edov`. Sans elle, l'adresse d'un compte
   professionnel n'est jamais tenue pour vérifiée : la revendication `email`
   de Microsoft est modifiable par l'administrateur de chaque locataire
   (attaque « nOAuth »), FleetAi refuse donc de lier un compte sur sa seule foi.

L'identité est retenue sous la forme `tid:oid` (locataire + objet), stable
même si l'adresse change.

## Tests

`.env.test` pose des identifiants **factices** pour les deux fournisseurs :
aucun appel réseau, le driver du callback est remplacé dans
`tests/functional/auth/sso.spec.ts`.

# 2026-12-16 — Inscription directe depuis une invitation (#1112)

Une personne invitée qui n'a pas encore de compte FleetAi le crée maintenant **sur la page d'invitation**, sans passer par `/signup`. Avant, le seul bouton proposé était « Se connecter ». Si elle passait par `/signup`, on lui créait sa propre organisation vide et le lien d'invitation était perdu.

## Comportement

- **`GET /invitations/accept?token=…`** : nouvelle prop `accountExists`. Pour un visiteur anonyme, si aucun compte ne porte l'adresse invitée, la page affiche le formulaire d'inscription (`InvitationSignupForm.vue`). Sinon, elle garde le bouton de connexion, avec un message qui dit qu'un compte existe déjà.
- **`POST /invitations/register`** (`invitations.register`, publique, limiteur `signupThrottle`) : champs `token`, `firstName`, `lastName`, `password`, `acceptTerms` (`registerFromInvitationValidator`). **Pas de champ email** : l'adresse est celle de l'invitation, et un email envoyé par le client est ignoré.
- En une transaction (`OrganizationInvitationService.registerFromInvitation`) :
  - le compte est créé dans l'organisation qui invite, **aucune organisation n'est créée** ;
  - l'adhésion reçoit le rôle de l'invitation, et les bateaux `boat_owners` sont rattachés pour un propriétaire ;
  - l'invitation passe à `accepted` ;
  - `email_verified_at` est renseigné : le lien n'a pu arriver que dans cette boîte, donc on n'envoie pas de mail de vérification.
- La ligne d'invitation est verrouillée (`forUpdate`) : un double envoi ne crée pas deux comptes.
- Ensuite : connexion, ouverture de session, mail de bienvenue, audit `invitation.accept` (métadonnée `signup: true`) et redirection vers `/dashboard`, qui aiguille selon le rôle.
- Erreurs métier en `DomainError` (le controller n'a pas de `catch`) :
  - `InvitationUnusableError` : lien inconnu, expiré, déjà accepté ou annulé (`flash.invitation.unusable`) ;
  - `InvitationAccountExistsError` : l'adresse a déjà un compte (`flash.invitation.accountExists`).

## Refactorisation

`accept()` et `registerFromInvitation()` partagent `joinOrganization()` (adhésion, organisation courante, statut accepté, pivot `boat_owners`). Le comportement de `accept()` est inchangé.

## Contrat de props

Les props de la page passent par `InvitationAcceptPageProps` (`shared/types/organization.ts`). `invitations_page_contract.spec.ts` en tient la liste, rattachée au type par `satisfies`.

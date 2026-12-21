# Langue de l'e-mail d'invitation du responsable d'organisation

**Date** : 2026-12-21
**Issue** : #1172

## Contexte

Une organisation créée depuis le back-office (`/admin/organizations/create`, #1152) invite son futur responsable par e-mail. Cet e-mail partait bilingue (anglais et français mélangés, sans accents).

## Changements

- **Champ `locale`** (`fr` | `en`, obligatoire) dans les deux formulaires du back-office :
  - `POST /admin/organizations` (création) — `adminOrganizationCreateValidator` ;
  - `POST /admin/organizations/:id/owner-invitation` ((ré)invitation) — `adminOwnerInvitationValidator`.
  - Valeur par défaut côté écran : la langue de l'interface de l'admin. Sélecteur commun `AdminInvitationLocaleSelect.vue`.
- **E-mail localisé** : `InvitationEmailParams.locale` (facultatif). Renseigné, `renderInvitation()` rend objet, corps, bouton et mention d'expiration dans cette seule langue (gabarit `emails/invitation_localized.edge`, clés `invitations.email.*` en FR et EN). Absent, l'e-mail reste bilingue : les invitations de membres depuis les réglages ne changent pas.
- **Aperçus dev** : `/dev/mail-previews/invitation-owner-fr` et `invitation-owner-en`.

## Tests

- Fonctionnels (`tests/functional/admin/organization_creation.spec.ts`) : langue transmise à l'e-mail à la création et au renvoi, langue absente ou inconnue refusée.
- Fixtures d'e-mails : `invitationOwnerFr`, `invitationOwnerEn` (les fixtures existantes sont inchangées).
- Vitest (`tests/inertia/admin_organization_creation.spec.ts`) : sélecteur présent, langue de l'écran par défaut, langue choisie envoyée au renvoi.

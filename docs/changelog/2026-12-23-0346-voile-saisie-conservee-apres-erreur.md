# 2026-12-23 — Voiles : la saisie reste en place après une erreur de validation (#1264)

Sur la page de modification d'une voile, une erreur de validation remplaçait toute la saisie par les valeurs en base.

- **Cause.** Après une erreur, Inertia renvoie la même voile dans un nouvel objet. `BoatEquipmentSailFields` surveillait la référence de cet objet et se resynchronisait.
- **Correctif.** Le formulaire compare le contenu de la voile et ne se resynchronise que s'il a changé.
- **Borne du prix.** Le champ a le même maximum que le serveur, 99 999 999,99 (`shared/constants/purchase_price.ts`).
- **Message.** Un prix avec trop de décimales affiche « au plus 2 décimales » au lieu de « 0-2 décimales », pour tous les équipements.
- **Espaces.** Un prix ou une date d'achat de voile fait uniquement d'espaces donne `null` ; le prix était enregistré à 0.
- **Tests.** `boat_equipment_sail_fields.spec.ts` (Vitest) et `equipment_purchase_price.spec.ts` (fonctionnel).

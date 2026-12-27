# 2026-12-26 — Simulateur : le compte gratuit proposé avant de partir (#1312)

Le simulateur de coût reste public et montre toute l'estimation sans compte. L'invitation à s'inscrire
était discrète : la fenêtre de départ ne proposait que l'envoi par e-mail, et la carte sous le résultat
ne disait pas ce qu'apporte le compte.

- **Carte sous le résultat.** `SimulatorCtaCard` annonce trois avantages du compte gratuit : le bateau
  déjà enregistré, le suivi de ses entretiens, et le nombre de bateaux inclus, lu dans `PLAN_LIMITS`.
- **Fenêtre de départ.** `SimulatorExitIntentModal` propose d'abord « Créer mon compte et enregistrer mon
  bateau » (`POST /simulator/session`, comme la carte), puis l'envoi par e-mail.
- **Un seul formulaire e-mail.** `SimulatorLeadForm` remplace les deux copies. Un envoi depuis la fenêtre
  est connu de la page : la carte ne redemande plus l'adresse. « Recommencer » remet le formulaire.
- **Accessibilité.** Le champ e-mail, qui n'avait qu'un texte indicatif, porte un nom accessible.
- **Tests.** `tests/inertia/simulator_lead_forms.spec.ts` et `tests/browser/simulator_to_signup.spec.ts`.

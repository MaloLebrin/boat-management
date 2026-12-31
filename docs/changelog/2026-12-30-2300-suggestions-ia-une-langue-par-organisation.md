# 2026-12-30 — Suggestions IA planifiées : une seule langue par organisation (#1350)

Le job quotidien générait chaque analyse bateau et moteur une fois par langue présente parmi les membres. Une organisation avec des membres en français et en anglais payait donc environ deux fois les tokens, même si personne ne lisait la seconde langue. Aucune route, colonne ni réglage nouveau.

- **Langue retenue.** Celle de l'admin dont l'adhésion est la plus ancienne ; sans admin, celle du membre le plus ancien. À dates égales, le plus petit `id` d'adhésion l'emporte. Sans membre, rien n'est généré, comme avant.
- **Autres langues.** Disponibles à la demande : « Actualiser » génère toujours dans la langue de l'utilisateur. Sans analyse dans sa langue, le panneau bateau ou moteur affiche l'invitation existante à cliquer sur « Actualiser » (aucun texte ajouté).
- **Notifications.** `ai.suggestions_ready` ne part plus qu'aux admins qui lisent la langue générée : les autres arriveraient sur un panneau vide.
- **Comportements notables.**
  - Les analyses planifiées déjà enregistrées dans une autre langue restent lisibles, mais le job ne les met plus à jour.
  - Si la langue de référence change (l'admin change la sienne, quitte l'organisation ou perd son rôle), les analyses sont refaites dans la nouvelle langue au run suivant.
- **Tests.** `tests/integration/services/ai_proactive_suggestion_service.spec.ts` : organisation mixte, plus ancien admin, dates égales, repli sans admin, aucun membre, notifications, refresh manuel dans l'autre langue, analyse existante conservée.
- **Doc.** `docs/domain/ai-suggestions.md`, entrée `ai-suggestions` de la base de connaissance du copilote.

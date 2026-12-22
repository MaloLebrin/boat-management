# 2026-12-22 — Copilote : clore un fil après une rétrogradation du plan (#1195)

Une organisation repassée à un plan sans IA ne pouvait plus refuser une action proposée par le copilote ni archiver sa conversation.

- **Cause serveur.** `AssistantController.dismissAction` et `archive` appelaient `assertCanUseAI()` alors qu'ils n'appellent pas le modèle : flash de quota, rien n'était fait.
- **Cause interface.** Sans IA, le panneau ne chargeait plus la conversation et remplaçait le fil par l'upsell : la carte d'action et son bouton « Refuser » étaient hors d'atteinte.
- **Correctif.** La garde de plan est retirée de `POST /assistant/conversations/:token/action/dismiss` et `/archive`. Elle reste sur le démarrage, l'envoi de message et la confirmation. L'appartenance de la conversation à l'utilisateur est toujours vérifiée par le service.
- **Panneau.** Un fil resté ouvert s'affiche en lecture, sans saisie ni bouton de confirmation, avec un pied « Archiver la conversation » (`AssistantPlanEnded.vue`). Sans fil ouvert, l'upsell est inchangé.
- **Chargement.** Sans IA, l'upsell attend la réponse du serveur au lieu d'apparaître avant le fil, et la prop `assistantConversation` ne calcule plus ni consommation ni suggestions de démarrage.
- **Archivage.** Les boutons « Archiver la conversation » et « Nouvelle conversation » se désactivent pendant la requête : un double-clic n'affiche plus « Conversation introuvable ».
- **Suggestions IA.** `boatSuggestions` et `engineSuggestions` vérifient `BoatPolicy.view` avant le plan, comme `fleetAnalysis` ; `engineDiagnosis` vérifie `MaintenancePolicy.view` avant le plan : un rôle refusé reçoit « accès refusé » et non « quota ».
- **Tests.** `tests/functional/assistant/plan_downgrade.spec.ts`, `tests/functional/ai/{boat,engine}_suggestions.spec.ts`, `tests/functional/ai/engine_diagnosis.spec.ts`, `tests/inertia/assistant_panel_plan_downgrade.spec.ts`, `tests/inertia/assistant_action_card.spec.ts`.

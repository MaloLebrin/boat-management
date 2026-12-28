# 2026-12-28 — Assistant refusé aux propriétaires de bateau (#1333)

L'interface masquait l'assistant aux `boat_owner`, mais le serveur ne le leur interdisait pas. Une requête directe sur `POST /assistant/conversations` ouvrait une conversation dont le prompt contenait les données de toute l'organisation.

- **Cause.** Les routes `assistant/*` ne vérifiaient que la connexion et le plan. Le roster, le planning, les tags et la page courante entrent dans le prompt sans contrôle du rôle.
- **Correctif.** `OrganizationPolicy.useAssistant` réserve l'assistant aux rôles internes (`admin`, `member`, `mechanic`). Elle garde `start`, `message` et `confirmAction`, avant la garde de plan et tout appel au modèle : message d'erreur et retour, aucune conversation, aucun token. Rejeter une proposition et archiver un fil restent possibles.
- **Prop partagée.** `assistantConversation` est vide pour un `boat_owner` : ni conversation, ni consommation IA, ni suggestions.
- **Nom de client.** La ligne « Fiche du client » du contexte de page exige `clients.create`, comme la fiche elle-même. Un `mechanic` ne peut plus lire un nom de client en envoyant l'adresse de sa page.
- **Tests.** `tests/functional/assistant/staff_only_access.spec.ts`. `action_confirmation_guard.spec.ts` mesure aussi le Bouncer de chaque action sans HTTP, la garde de rôle l'arrêtant désormais en amont.

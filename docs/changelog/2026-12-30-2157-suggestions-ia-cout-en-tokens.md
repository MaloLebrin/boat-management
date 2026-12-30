# 2026-12-30 — Suggestions IA : moins de tokens, et leur coût par feature (#1346)

Lot 3 du chantier sur les suggestions et l'analyse IA. Une analyse repartait au modèle pour un changement sans effet sur sa réponse (deux heures moteur de plus) ou sur un simple clic d'actualisation, alors qu'une échéance qui approchait ne la relançait pas. Et rien ne disait quelle feature consommait les tokens. Fournisseur, modèle et quota inchangés ; aucune route nouvelle.

- **Empreinte sur ce qui compte.** `app/ai/prompts/context_fingerprint.ts` remplace l'empreinte de l'input brut : seuls les champs écrits dans le prompt y entrent, les heures moteur par tranche de 25 h, plus les consignes système et le modèle de l'organisation.
- **Paliers d'échéance.** Chaque échéance entre dans l'empreinte avec son palier : lointaine, bientôt (30 j ou 50 h), imminente (14 j ou 10 h, seuils du tableau de bord), dépassée. L'analyse est donc refaite quand une échéance se rapproche, sans l'être chaque jour. Remplace `hasCrossedDeadline` (#1345), qui ne valait que pour le job et les échéances datées : les paliers couvrent ses deux seuils, plus les heures moteur et le refresh manuel.
- **Refresh manuel sans changement.** `AiAnalysisService.refresh*` réutilise la dernière analyse quand l'empreinte est la même : pas d'appel au modèle, pas de token, possible même quota épuisé. Un message le dit avec la date de l'analyse (`flash.ai.unchanged`, `flash.ai.unchangedNothingToReport`). L'analyse d'un collègue sur le même bateau ou moteur est recopiée au nom de l'utilisateur, avec sa date d'origine. L'analyse de flotte a désormais une empreinte.
- **Tokens par feature.** Nouvelle table `ai_feature_token_usages` (organisation, mois, feature, tokens de l'app et BYOK), écrite dans la même instruction SQL que le compteur du quota. L'écran `/admin/ai-usage` gagne un tableau « Tokens par fonctionnalité » (prop `features`). Même rétention que `ai_token_usages`.
- **Comportements notables.**
  - Toutes les empreintes changent une fois au déploiement : une régénération par bateau, moteur et langue, bornée par la cadence de 7 jours et le plafond de 200 analyses par jour.
  - Le mois du déploiement affiche une ligne « Non ventilé » : les tokens déjà émargés n'ont pas de feature.
- **Limites.** Une analyse réutilisée garde les délais du jour où elle a été écrite. Les appels d'un compte starter sur les outils publics restent non mesurés.
- **Étude, sans code.** Génération unique pour les organisations multilingues : options, coût et recommandation dans la PR.
- **Doc.** `docs/domain/ai-suggestions.md`, `docs/domain/ai-token-quota.md`, `docs/data/schema.md`, `docs/frontend/ui-map.md`, entrée `ai-suggestions` de la base de connaissance du copilote.

# 2026-12-26 — Simulateur : le rapport par e-mail donne les montants de l'écran (#1277)

Avec un hivernage « Sous abri », l'écran affichait 1 290–1 843 € et l'e-mail 1 380–1 970 €.

- **Cause.** Le rapport est recalculé depuis le contact enregistré. L'hivernage n'était ni envoyé par les deux formulaires (carte de résultat et fenêtre de sortie), ni accepté par le validateur de `POST /simulator/lead` : le calcul retombait sur « extérieur ».
- **Correctif.** Les deux formulaires envoient `winteringZone`. Le validateur n'accepte que `covered`, `outdoor` et `sea`, et la valeur est enregistrée sur le contact. Un contact ancien, sans hivernage, reçoit toujours son rapport au tarif extérieur.
- **Même défaut, le moteur d'un voilier ou d'un catamaran.** Le rapport supposait qu'ils n'en ont jamais et omettait la ligne moteur affichée à l'écran. La présence du moteur se lit maintenant dans `engineWear`, déjà enregistré et `null` sans moteur : pas de migration, et les contacts existants sont corrigés aussi.
- **Tests.** Contenu envoyé par les deux formulaires, puis montants de l'e-mail comparés à ceux de l'écran pour chaque hivernage et cinq configurations de bateau, hivernage inconnu refusé, contact ancien sans hivernage.

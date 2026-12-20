# Test « plafond de jetons actifs » stabilisé (#1167)

**Date** : 2026-12-19

Test seul, sans changement de comportement.

`tests/functional/settings/api_tokens.spec.ts` remplissait le plafond de jetons (20) par autant de requêtes HTTP. Sur un runner CI lent, le test dépassait le timeout Japa de 30 s. Le TRUNCATE du test suivant tombait alors en deadlock avec la dernière requête encore en vol.

Le plafond est désormais rempli par `ApiTokenService.create`. Une seule requête HTTP vérifie le refus et le message flash.

# 2026-11-28 — Audit d'architecture (backend, frontend, données, infra, CI, tests)

Revue d'architecture transversale, hors domaine instruments / Signal K, calibrée
pour un développeur seul. Rapport complet : `docs/architecture-audit-2026-11-28.md`.

- **Constats.** 17 chantiers priorisés (A-01 → A-17, issues #1058 → #1074), avec preuves `fichier:ligne`,
  effort et piste. Le plus urgent est le dictionnaire i18n (≥ 320 Ko minifiés en
  FR) partagé en `always()` et donc renvoyé à chaque partial reload (A-01).
- **Bug reproduit.** Un bateau mis en corbeille reste visible dans « À traiter »
  et « Sorties en cours » du tableau de bord, avec des liens vers une fiche
  introuvable (A-02). Il a été reproduit par un test sur PostgreSQL ; le test de
  non-régression viendra avec le correctif.
- **Sujets déjà tranchés.** L'observabilité, la sonde workers/scheduler,
  l'automatisation du déploiement et le durcissement Docker (#848 à #851,
  fermés « not planned ») sont rappelés sans nouvelle issue.
- **Pistes écartées.** Couleurs Tailwind par défaut (ce sont des palettes de
  marque), fuite multi-tenant, double système d'ACL.
- **Aucun code applicatif modifié.**

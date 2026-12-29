# 2026-12-29 — Guide Signal K : la carte « application » mène à sa section (#1281)

Repéré pendant #1268 sur `/en/install-signal-k-on-board` et `/fr/installer-signal-k-a-bord`.

- **Cause.** La section « installer l'application » portait `id="app"`, déjà pris par la racine Inertia. Le navigateur retient le premier élément : le lien `#app` ramenait en haut de la page.
- **Correctif.** L'ancre devient `#onboard-app` : section, carte de « Choisis ton chemin » et URL des étapes du JSON-LD `HowTo`. `InstallHowToSection` et le schéma n'acceptent plus que les ancres du type `InstallSignalKAnchor`, qui exclut `app`.
- **Étapes HTTPS.** Dans le JSON-LD `HowTo`, elles pointent désormais vers `#https`, la section qui les affiche, et non plus vers celle de l'application.
- **Tests.** `tests/browser/install_signalk_anchors.spec.ts` clique les deux cartes et vérifie la section atteinte et l'unicité de `id="app"`.

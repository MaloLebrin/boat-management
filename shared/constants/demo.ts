// Backend-only: process.env is not available in the Vite/browser bundle — never import this file in inertia/
// En minuscules comme tout `users.email` (#1114) : une variable d'env en casse
// mixte ne doit pas rendre le compte démo introuvable.
export const DEMO_EMAIL = (process.env.DEMO_EMAIL ?? 'demo@fleetai.fr').trim().toLowerCase()
export const DEMO_ORG_SLUG = 'marina-demo'
export const DEMO_SESSION_DURATION_MS = 15 * 60 * 1000

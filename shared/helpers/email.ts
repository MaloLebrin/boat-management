/**
 * Forme canonique d'une adresse e-mail de compte (#1114) : sans espaces aux
 * bords, en minuscules. `users.email` est toujours stocké sous cette forme
 * (contrainte `users_email_lowercase`), donc toute recherche d'un compte par
 * son adresse passe d'abord par ici, puis compare avec un simple `=` — ce qui
 * laisse l'index unique de `users.email` servir.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

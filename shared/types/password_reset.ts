/** Réinitialisation du mot de passe (`PasswordResetService`). */

export interface ResetTokenOptions {
  /**
   * `false` : pas de ligne `auth.reset_requested` dans `audit_logs`. Réservé
   * aux envois décidés par le back-office plateforme (#1135), tracés par le
   * journal des actions admin. Défaut : journalisé.
   */
  audit?: boolean
}

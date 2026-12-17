/**
 * Historique de la consommation IA des organisations (#1126).
 *
 * Le quota se lit sur la ligne du mois courant (`ai_token_usages.month`) : les
 * mois passés n'ont aucun effet sur lui. Ils sont gardés pour l'écran
 * « Consommation IA » du back-office, puis purgés par `ResetAiTokenUsage`.
 *
 * Douze mois en plus du mois courant : l'écran remonte d'un an au plus. La
 * table ne porte aucune donnée personnelle (organisation, mois, compteurs).
 */
export const AI_TOKEN_USAGE_RETENTION_MONTHS = 12

import { marketingPath, type AppLocale } from '#shared/helpers/locale_path'

/**
 * Ancres de la page. Jamais `app` : c'est l'`id` de la racine Inertia, un lien
 * `#app` ramène donc en haut de la page au lieu de la section (#1281).
 */
export type InstallSignalKAnchor =
  | 'kits'
  | 'paths'
  | 'plugin'
  | 'onboard-app'
  | 'https'
  | 'troubleshooting'

/** Page publique « Installer Signal K à bord » (#1022), avec ancre facultative. */
export function installSignalKPath(locale: AppLocale, anchor?: InstallSignalKAnchor): string {
  return `${marketingPath('installSignalK', locale)}${anchor ? `#${anchor}` : ''}`
}

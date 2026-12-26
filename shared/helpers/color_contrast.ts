/** Encre claire et encre foncée proposées sur un aplat de couleur libre. */
export const LIGHT_INK = '#ffffff'
export const DARK_INK = '#0b1d2e'

/** Luminance relative (WCAG 2.x) d'une couleur `#rrggbb`. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Rapport de contraste WCAG entre deux couleurs `#rrggbb` (1 à 21). */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/**
 * Encre à poser sur un aplat choisi par un client (marque blanche) : la plus
 * lisible des deux. Une couleur pâle ne se retrouve pas sous un texte blanc.
 */
export function readableInkOn(background: string): string {
  return contrastRatio(LIGHT_INK, background) >= contrastRatio(DARK_INK, background)
    ? LIGHT_INK
    : DARK_INK
}

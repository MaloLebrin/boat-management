import type { TagColor } from '#shared/types/tag'

/**
 * Classes d'une pastille de tag, par palette de marque (#1157) : `-100` en
 * fond, `-700` en encre, `-200` en liseré. Les paliers s'inversent dans le
 * bloc `[data-theme='dark']`, la pastille suit donc le thème sans `dark:`.
 *
 * Littéraux complets : Tailwind ne voit pas une classe construite à la volée.
 */
export const TAG_BADGE_CLASSES: Record<TagColor, string> = {
  coral: 'bg-coral-100 text-coral-700 ring-coral-200',
  mint: 'bg-mint-100 text-mint-700 ring-mint-200',
  amber: 'bg-amber-100 text-amber-700 ring-amber-200',
  violet: 'bg-violet-100 text-violet-700 ring-violet-200',
  sky: 'bg-sky-100 text-sky-700 ring-sky-200',
  lilac: 'bg-lilac-100 text-lilac-700 ring-lilac-200',
  peach: 'bg-peach-100 text-peach-700 ring-peach-200',
}

/** Pastille pleine du sélecteur de couleur. */
export const TAG_SWATCH_CLASSES: Record<TagColor, string> = {
  coral: 'bg-coral-700',
  mint: 'bg-mint-700',
  amber: 'bg-amber-700',
  violet: 'bg-violet-700',
  sky: 'bg-sky-700',
  lilac: 'bg-lilac-700',
  peach: 'bg-peach-700',
}

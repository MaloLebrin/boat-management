import { createHash } from 'node:crypto'

/**
 * Empreinte sha256 (hex) d'un contexte d'analyse IA.
 *
 * Le job planifié et le refresh manuel comparent cette empreinte à celle de la
 * dernière analyse pour ne pas re-consommer de tokens quand rien n'a changé. Ce
 * qui y entre se décide dans `app/ai/prompts/context_fingerprint.ts` (#1346),
 * jamais l'input brut. La stabilité repose sur l'ordre des clés de ces
 * projections : le réordonner invalide les empreintes une fois — inoffensif.
 */
export function computeContextHash(input: unknown): string {
  return createHash('sha256').update(JSON.stringify(input)).digest('hex')
}

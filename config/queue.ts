import env from '#start/env'
import { defineConfig, drivers } from '@adonisjs/queue'

export default defineConfig({
  default: env.get('QUEUE_DRIVER', 'database'),

  adapters: {
    database: drivers.database({
      connectionName: 'pg',
    }),
    sync: drivers.sync(),
  },

  worker: {
    concurrency: 5,
    idleDelay: '2s',
    /**
     * `@boringnode/queue` 0.5 ne renouvelle jamais `acquired_at` pendant
     * qu'un job tourne : tout job `active` acquis depuis plus de ce délai est
     * tenu pour abandonné et remis en file, même s'il s'exécute encore. Avec
     * le défaut (30 s), un appel Mistral, un import ou un export un peu long
     * s'exécutait deux fois, puis sa ligne était supprimée (#1160).
     *
     * Le seuil doit donc dépasser la durée du plus long job. Contrepartie :
     * le job d'un worker réellement tombé (crash, kill) n'est repris
     * qu'après ce délai.
     */
    stalledThreshold: '15m',
    stalledInterval: '1m',
  },

  locations: ['./app/jobs/**/*.{ts,js}'],
})

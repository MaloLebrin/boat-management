import env from '#start/env'
import {
  QUEUE_FAILED_JOB_RETENTION_COUNT,
  QUEUE_FAILED_JOB_RETENTION_DAYS,
} from '#shared/constants/data_retention'
import { defineConfig, drivers } from '@adonisjs/queue'

export default defineConfig({
  default: env.get('QUEUE_DRIVER', 'database'),

  adapters: {
    database: drivers.database({
      connectionName: 'pg',
    }),
    sync: drivers.sync(),
  },

  // Les échecs définitifs restent lisibles sur `/admin/jobs` (#1159) ; sans
  // cette option, la ligne disparaît dès l'échec. Les jobs aboutis, eux,
  // restent supprimés.
  defaultJobOptions: {
    removeOnFail: {
      age: `${QUEUE_FAILED_JOB_RETENTION_DAYS}d`,
      count: QUEUE_FAILED_JOB_RETENTION_COUNT,
    },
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

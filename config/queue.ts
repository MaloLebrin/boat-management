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
     * Fenêtre de détection d'un worker tombé (crash, `SIGKILL`) : un job
     * `active` dont le bail n'a pas été renouvelé depuis ce délai est remis en
     * file. Depuis `@boringnode/queue` 0.6, le worker renouvelle le bail de ses
     * jobs en cours toutes les `stalledThreshold / 2` (heartbeat) : un job long
     * qui tourne n'est plus pris pour un job abandonné (#1160, #1165). Deux
     * minutes (heartbeat toutes les minutes) laissent passer une base lente ou
     * une boucle d'événements bloquée par un traitement synchrone (gros CSV,
     * export) sans rejouer un job vivant, et gardent une reprise rapide après
     * un crash.
     */
    stalledThreshold: '2m',
    stalledInterval: '30s',
  },

  locations: ['./app/jobs/**/*.{ts,js}'],
})

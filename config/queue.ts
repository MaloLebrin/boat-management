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
  },

  locations: ['./app/jobs/**/*.{ts,js}'],
})

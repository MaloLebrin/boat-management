/**
 * Lancé dans un process à part par `tests/unit/start/time_zone.spec.ts`, avec
 * `TZ=UTC` : lit les mêmes instants avant et après `#start/time_zone`, puis
 * après le chargement d'un `.env` qui déclare `TZ=UTC`.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { EnvProcessor } from '@adonisjs/core/env'
import { DateTime } from 'luxon'

/** 00:30 à Paris le lendemain, en été (UTC+2) puis en hiver (UTC+1). */
const INSTANTS = { summer: '2026-07-14T22:30:00.000Z', winter: '2026-01-14T23:30:00.000Z' }

function read(iso: string) {
  const date = new Date(iso)
  return {
    luxon: DateTime.fromISO(iso).toFormat('yyyy-MM-dd HH:mm'),
    date: `${date.getDate()} ${date.getHours()}:${date.getMinutes()}`,
    intl: new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(date),
  }
}

const readAll = () => ({ summer: read(INSTANTS.summer), winter: read(INSTANTS.winter) })

const before = readAll()
await import('#start/time_zone')
const after = readAll()

const root = await mkdtemp(join(tmpdir(), 'time-zone-'))
await writeFile(join(root, '.env'), 'TZ=UTC\nTIME_ZONE_PROBE=loaded\n')
await new EnvProcessor(pathToFileURL(`${root}/`)).process()
await rm(root, { recursive: true })

console.log(
  JSON.stringify({
    before,
    after,
    dotEnvLoaded: process.env.TIME_ZONE_PROBE,
    afterDotEnv: readAll(),
  })
)

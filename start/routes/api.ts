import { middleware } from '#start/kernel'
import router from '@adonisjs/core/services/router'
import {
  apiV1Throttle,
  instrumentIngestIpThrottle,
  instrumentIngestThrottle,
  instrumentPairingCreateThrottle,
  instrumentPairingPollThrottle,
} from '#start/limiter'

const InstrumentIngestController = () => import('#controllers/instrument_ingest_controller')
const InstrumentInventoryController = () => import('#controllers/instrument_inventory_controller')
const InstrumentPairingApiController = () =>
  import('#controllers/instrument_pairing_api_controller')
const ApiV1BoatsController = () => import('#controllers/api_v1/boats_controller')
const ApiV1ReservationsController = () => import('#controllers/api_v1/reservations_controller')
const ApiV1InvoicesController = () => import('#controllers/api_v1/invoices_controller')
const ApiV1ClientsController = () => import('#controllers/api_v1/clients_controller')

// API machine-à-machine (JSON, sans session ni CSRF : `config/shield.ts`
// `exceptRoutes`). Le Service Worker exclut déjà `/api/`.
//
// Plugin Signal K (#994) : lot de télémétrie authentifié par le jeton de la
// source. Ordre : limiteur par IP (devinette de jeton) → jeton → limiteur par
// source. Le plan Pro/Entreprise est vérifié par le middleware de jeton, la
// route n'ayant pas d'utilisateur à qui appliquer `requireModulePlan`.
router
  .group(() => {
    router
      .post('instruments/ingest', [InstrumentIngestController, 'store'])
      .as('api.instruments.ingest')
    // Inventaire des appareils du bus (#1036) : même jeton, mêmes limiteurs.
    router
      .post('instruments/inventory', [InstrumentInventoryController, 'store'])
      .as('api.instruments.inventory')
  })
  .prefix('/api')
  .use([instrumentIngestIpThrottle, middleware.instrumentIngestToken(), instrumentIngestThrottle])

// Appairage par code du boîtier (#1032) : le plugin n'a encore aucun jeton, donc
// aucune authentification — la sécurité tient au `deviceCode` (256 bits) et aux
// limiteurs par IP. Un compteur par route : l'interrogation, fréquente, ne doit
// pas consommer le budget de création.
router
  .group(() => {
    router
      .post('instruments/pairing', [InstrumentPairingApiController, 'store'])
      .as('api.instruments.pairing.store')
      .use(instrumentPairingCreateThrottle)
    router
      .post('instruments/pairing/poll', [InstrumentPairingApiController, 'poll'])
      .as('api.instruments.pairing.poll')
      .use(instrumentPairingPollThrottle)
  })
  .prefix('/api')

// API publique v1 (#873), réservée au plan Entreprise (`canUseApi`). Jeton
// d'organisation en `Authorization: Bearer`, lecture seule pour cette version —
// donc que des GET, hors du champ du CSRF de Shield. Ordre : limiteur par IP
// (avant la vérification du jeton) → jeton + plan → limiteur par jeton →
// portée exigée par la route. Contrat : `docs/api/README.md`.
router
  .group(() => {
    router
      .get('boats', [ApiV1BoatsController, 'index'])
      .as('api.v1.boats.index')
      .use(middleware.apiScope({ scope: 'read:boats' }))
    router
      .get('boats/:id', [ApiV1BoatsController, 'show'])
      .where('id', router.matchers.number())
      .as('api.v1.boats.show')
      .use(middleware.apiScope({ scope: 'read:boats' }))
    router
      .get('boats/:id/maintenance-tasks', [ApiV1BoatsController, 'maintenanceTasks'])
      .where('id', router.matchers.number())
      .as('api.v1.boats.maintenance_tasks')
      .use(middleware.apiScope({ scope: 'read:maintenance' }))
    router
      .get('reservations', [ApiV1ReservationsController, 'index'])
      .as('api.v1.reservations.index')
      .use(middleware.apiScope({ scope: 'read:reservations' }))
    router
      .get('invoices', [ApiV1InvoicesController, 'index'])
      .as('api.v1.invoices.index')
      .use(middleware.apiScope({ scope: 'read:invoices' }))
    router
      .get('clients', [ApiV1ClientsController, 'index'])
      .as('api.v1.clients.index')
      .use(middleware.apiScope({ scope: 'read:clients' }))
  })
  .prefix('/api/v1')
  .use([middleware.apiIpThrottle(), middleware.apiToken(), apiV1Throttle])

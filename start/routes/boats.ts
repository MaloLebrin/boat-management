import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'
import router from '@adonisjs/core/services/router'

const CsvExportController = () => import('#controllers/csv_export_controller')
const BudgetController = () => import('#controllers/budget_controller')
const BoatEquipmentActionsController = () =>
  import('#controllers/boat_equipment_actions_controller')
const BoatPortStayController = () => import('#controllers/boat_port_stay_controller')
const BoatBudgetEntryController = () => import('#controllers/boat_budget_entry_controller')
const BoatReservationsController = () => import('#controllers/boat_reservations_controller')
const BoatPricingController = () => import('#controllers/boat_pricing_controller')
const BoatEquipmentMediaController = () => import('#controllers/boat_equipment_media_controller')
const BoatIncidentMediaController = () => import('#controllers/boat_incident_media_controller')
const BoatOwnersController = () => import('#controllers/boat_owners_controller')
const BoatTrashController = () => import('#controllers/boat_trash_controller')
const BoatBatteriesController = () => import('#controllers/boat_batteries_controller')
const BoatTanksController = () => import('#controllers/boat_tanks_controller')
const InstrumentMappingController = () => import('#controllers/instrument_mapping_controller')
const BoatStatusController = () => import('#controllers/boat_status_controller')

router
  .group(() => {
    router.get('boats', [controllers.Boats, 'index']).as('boats.index')
    router.get('boats/new', [controllers.Boats, 'create']).as('boats.create')
    router.post('boats', [controllers.Boats, 'store']).as('boats.store')
    router.get('boats/:id', [controllers.Boats, 'show']).as('boats.show')
    // La page « navigation » a été fusionnée dans la fiche bateau (#365) : on
    // redirige les anciens signets/liens vers le groupe d'onglets Navigation.
    router
      .get('boats/:id/navigation', ({ params, response }) =>
        response.redirect(`/boats/${params.id}?tab=navigation-logs`)
      )
      .as('boats.navigation')
    router
      .get('boats/:id/maintenance-log.pdf', [controllers.MaintenanceLogPdf, 'download'])
      .as('boats.maintenanceLog.download')
    router
      .get('boats/:id/export/maintenance.csv', [CsvExportController, 'maintenance'])
      .as('boats.export.maintenance')
    router
      .get('boats/:id/export/maintenance-tasks.csv', [CsvExportController, 'maintenanceTasks'])
      .as('boats.export.maintenanceTasks')
    router
      .get('boats/:id/export/fuel-logs.csv', [CsvExportController, 'fuelLogs'])
      .as('boats.export.fuelLogs')
    router
      .get('boats/:id/export/navigation-logs.csv', [CsvExportController, 'navigationLogs'])
      .as('boats.export.navigationLogs')
    router
      .get('boats/:id/export/budget.csv', [CsvExportController, 'budget'])
      .as('boats.export.budget')
    router.get('boats/:id/budget', [BudgetController, 'show']).as('boats.budget')
    router
      .post('boats/:id/port-stays', [BoatPortStayController, 'store'])
      .as('boats.portStays.store')
    router
      .patch('boats/:id/port-stays/:stayId', [BoatPortStayController, 'update'])
      .as('boats.portStays.update')
    router
      .delete('boats/:id/port-stays/:stayId', [BoatPortStayController, 'destroy'])
      .as('boats.portStays.destroy')
    router
      .post('boats/:id/budget/entries', [BoatBudgetEntryController, 'store'])
      .as('boats.budget.entries.store')
    router
      .patch('boats/:id/budget/entries/:entryId', [BoatBudgetEntryController, 'update'])
      .as('boats.budget.entries.update')
    router
      .delete('boats/:id/budget/entries/:entryId', [BoatBudgetEntryController, 'destroy'])
      .as('boats.budget.entries.destroy')
    router.get('boats/:id/edit', [controllers.Boats, 'edit']).as('boats.edit')
    router.put('boats/:id', [controllers.Boats, 'update']).as('boats.update')
    router.delete('boats/:id', [BoatTrashController, 'destroy']).as('boats.destroy')
    router.post('boats/:id/restore', [BoatTrashController, 'restore']).as('boats.restore')
    router.delete('boats/:id/force', [BoatTrashController, 'forceDestroy']).as('boats.forceDestroy')
    // Statut de disponibilité (#870).
    router.patch('boats/:id/status', [BoatStatusController, 'update']).as('boats.status.update')

    router.put('boats/:id/pricing', [BoatPricingController, 'update']).as('boats.pricing.update')

    router.post('boats/:id/owners', [BoatOwnersController, 'store']).as('boats.owners.store')
    router
      .delete('boats/:id/owners/:userId', [BoatOwnersController, 'destroy'])
      .as('boats.owners.destroy')

    // Moteurs, voiles et gréement : un controller par ressource depuis #1066.
    // Les noms `boat_equipment.*` étaient déduits de l'ancien controller
    // unique : on les fige ici pour qu'ils ne changent pas avec le découpage.
    router
      .post('boats/:boatId/engines', [controllers.BoatEngines, 'storeEngine'])
      .as('boat_equipment.store_engine')
    router
      .get('boats/:boatId/engines/:engineId', [controllers.BoatEngines, 'showEngine'])
      .as('boats.engines.show')
    router
      .get('boats/:boatId/engines/:engineId/edit', [controllers.BoatEngines, 'editEngine'])
      .as('boat_equipment.edit_engine')
    router
      .put('boats/:boatId/engines/:engineId', [controllers.BoatEngines, 'updateEngine'])
      .as('boat_equipment.update_engine')
    router
      .patch('boats/:boatId/engines/:engineId/status', [
        controllers.BoatEngines,
        'updateEngineStatus',
      ])
      .as('boat_equipment.update_engine_status')
    router
      .patch('boats/:boatId/engines/:engineId/notes', [
        controllers.BoatEngines,
        'updateEngineNotes',
      ])
      .as('boat_equipment.update_engine_notes')
    router
      .patch('boats/:boatId/engines/:engineId/hours', [
        controllers.BoatEngines,
        'incrementEngineHours',
      ])
      .as('boat_equipment.increment_engine_hours')
    router
      .patch('boats/:boatId/engines/:engineId/instrument-key', [
        controllers.BoatEngines,
        'updateEngineInstrumentKey',
      ])
      .as('boat_equipment.update_engine_instrument_key')
    router
      .delete('boats/:boatId/engines/:engineId', [controllers.BoatEngines, 'destroyEngine'])
      .as('boat_equipment.destroy_engine')

    // Batteries et réservoirs (#1037) : écrans Inertia, tout redirige.
    router
      .post('boats/:boatId/batteries', [BoatBatteriesController, 'store'])
      .as('boats.batteries.store')
    router
      .put('boats/:boatId/batteries/:batteryId', [BoatBatteriesController, 'update'])
      .as('boats.batteries.update')
    router
      .patch('boats/:boatId/batteries/:batteryId/instrument-key', [
        BoatBatteriesController,
        'updateInstrumentKey',
      ])
      .as('boats.batteries.instrumentKey')
    router
      .delete('boats/:boatId/batteries/:batteryId', [BoatBatteriesController, 'destroy'])
      .as('boats.batteries.destroy')
    router.post('boats/:boatId/tanks', [BoatTanksController, 'store']).as('boats.tanks.store')
    router
      .put('boats/:boatId/tanks/:tankId', [BoatTanksController, 'update'])
      .as('boats.tanks.update')
    router
      .patch('boats/:boatId/tanks/:tankId/instrument-key', [
        BoatTanksController,
        'updateInstrumentKey',
      ])
      .as('boats.tanks.instrumentKey')
    router
      .delete('boats/:boatId/tanks/:tankId', [BoatTanksController, 'destroy'])
      .as('boats.tanks.destroy')
    router
      .post('boats/:id/instrument-mapping/apply', [InstrumentMappingController, 'apply'])
      .as('boats.instrumentMapping.apply')

    router.post('boats/:boatId/engines/:engineId/documents', [
      controllers.BoatMedia,
      'storeEngineDocument',
    ])
    router.delete('boats/:boatId/engines/:engineId/media/:mediaId', [
      controllers.BoatMedia,
      'destroyEngineMedia',
    ])

    router
      .post('boats/:boatId/engines/:engineId/photos', [BoatEquipmentMediaController, 'store'])
      .as('boats.engines.photos.store')
    router
      .delete('boats/:boatId/engines/:engineId/photos/:mediaId', [
        BoatEquipmentMediaController,
        'destroy',
      ])
      .as('boats.engines.photos.destroy')

    router.post('boats/:boatId/engines/:engineId/parts', [controllers.BoatEngineParts, 'store'])
    router
      .get('boats/:boatId/engines/:engineId/parts/:partId', [controllers.BoatEngineParts, 'show'])
      .as('boats.engines.parts.show')
    router.put('boats/:boatId/engines/:engineId/parts/:partId', [
      controllers.BoatEngineParts,
      'update',
    ])
    router.delete('boats/:boatId/engines/:engineId/parts/:partId', [
      controllers.BoatEngineParts,
      'destroy',
    ])
    router.post('boats/:boatId/engines/:engineId/parts/:partId/documents', [
      controllers.BoatEngineParts,
      'storeDocument',
    ])
    router.delete('boats/:boatId/engines/:engineId/parts/:partId/media/:mediaId', [
      controllers.BoatEngineParts,
      'destroyMedia',
    ])
    router.get('boats/:boatId/engines/:engineId/parts/:partId/media/:mediaId/download', [
      controllers.BoatEngineParts,
      'downloadMedia',
    ])

    router
      .post('boats/:boatId/engines/:engineId/parts/:partId/photos', [
        BoatEquipmentMediaController,
        'store',
      ])
      .as('boats.engines.parts.photos.store')
    router
      .delete('boats/:boatId/engines/:engineId/parts/:partId/photos/:mediaId', [
        BoatEquipmentMediaController,
        'destroy',
      ])
      .as('boats.engines.parts.photos.destroy')

    router.get('boats/:boatId/media/:mediaId/download', [controllers.BoatMedia, 'downloadMedia'])
    router.get('boats/:boatId/engines/:engineId/media/:mediaId/download', [
      controllers.BoatMedia,
      'downloadEngineMedia',
    ])

    router
      .post('boats/:boatId/sails', [controllers.BoatSails, 'storeSail'])
      .as('boat_equipment.store_sail')
    router
      .get('boats/:boatId/sails/:sailId/edit', [controllers.BoatSails, 'editSail'])
      .as('boat_equipment.edit_sail')
    router
      .get('boats/:boatId/sails/:sailId', [controllers.BoatSails, 'showSail'])
      .as('boats.sails.show')
    router
      .put('boats/:boatId/sails/:sailId', [controllers.BoatSails, 'updateSail'])
      .as('boat_equipment.update_sail')
    router
      .delete('boats/:boatId/sails/:sailId', [controllers.BoatSails, 'destroySail'])
      .as('boat_equipment.destroy_sail')

    router
      .post('boats/:boatId/sails/:sailId/photos', [BoatEquipmentMediaController, 'store'])
      .as('boats.sails.photos.store')
    router
      .delete('boats/:boatId/sails/:sailId/photos/:mediaId', [
        BoatEquipmentMediaController,
        'destroy',
      ])
      .as('boats.sails.photos.destroy')

    router
      .get('boats/:boatId/rig/edit', [controllers.BoatRig, 'editRig'])
      .as('boat_equipment.edit_rig')
    router.get('boats/:boatId/rig', [controllers.BoatRig, 'showRig']).as('boats.rig.show')
    router
      .put('boats/:boatId/rig', [controllers.BoatRig, 'upsertRig'])
      .as('boat_equipment.upsert_rig')
    router
      .delete('boats/:boatId/rig', [controllers.BoatRig, 'destroyRig'])
      .as('boat_equipment.destroy_rig')

    router
      .post('boats/:boatId/rig/photos', [BoatEquipmentMediaController, 'store'])
      .as('boats.rig.photos.store')
    router
      .delete('boats/:boatId/rig/photos/:mediaId', [BoatEquipmentMediaController, 'destroy'])
      .as('boats.rig.photos.destroy')

    router.post('boats/:boatId/maintenance', [controllers.BoatMaintenances, 'store'])
    router.delete('boats/:boatId/maintenance/:eventId', [controllers.BoatMaintenances, 'destroy'])

    router
      .post('boats/:boatId/maintenance-tasks', [controllers.BoatMaintenanceTasks, 'store'])
      .as('boats.maintenanceTasks.store')
    router
      .patch('boats/:boatId/maintenance-tasks/:taskId', [
        controllers.BoatMaintenanceTasks,
        'update',
      ])
      .as('boats.maintenanceTasks.update')
    router
      .put('boats/:boatId/maintenance-tasks/:taskId/done', [
        controllers.BoatMaintenanceTasks,
        'markDone',
      ])
      .as('boats.maintenanceTasks.done')
    router
      .delete('boats/:boatId/maintenance-tasks/:taskId', [
        controllers.BoatMaintenanceTasks,
        'destroy',
      ])
      .as('boats.maintenanceTasks.destroy')

    router.post('boats/:boatId/photos', [controllers.BoatMedia, 'storePhoto'])
    router.post('boats/:boatId/documents', [controllers.BoatMedia, 'storeDocument'])
    router.delete('boats/:boatId/media/:mediaId', [controllers.BoatMedia, 'destroy'])

    router.post('boats/:boatId/safety-equipment', [controllers.BoatSafetyEquipment, 'store'])
    router
      .get('boats/:boatId/safety-equipment/:itemId', [controllers.BoatSafetyEquipment, 'show'])
      .as('boats.safetyEquipment.show')
    router.put('boats/:boatId/safety-equipment/:itemId', [
      controllers.BoatSafetyEquipment,
      'update',
    ])
    router.delete('boats/:boatId/safety-equipment/:itemId', [
      controllers.BoatSafetyEquipment,
      'destroy',
    ])

    router
      .post('boats/:boatId/safety-equipment/:safetyId/photos', [
        BoatEquipmentMediaController,
        'store',
      ])
      .as('boats.safetyEquipment.photos.store')
    router
      .delete('boats/:boatId/safety-equipment/:safetyId/photos/:mediaId', [
        BoatEquipmentMediaController,
        'destroy',
      ])
      .as('boats.safetyEquipment.photos.destroy')

    router.post('boats/:boatId/generic-equipment', [controllers.BoatGenericEquipment, 'store'])
    router
      .get('boats/:boatId/generic-equipment/:itemId', [controllers.BoatGenericEquipment, 'show'])
      .as('boats.genericEquipment.show')
    router.put('boats/:boatId/generic-equipment/:itemId', [
      controllers.BoatGenericEquipment,
      'update',
    ])
    router.delete('boats/:boatId/generic-equipment/:itemId', [
      controllers.BoatGenericEquipment,
      'destroy',
    ])

    router
      .post('boats/:boatId/generic-equipment/:genericId/photos', [
        BoatEquipmentMediaController,
        'store',
      ])
      .as('boats.genericEquipment.photos.store')
    router
      .delete('boats/:boatId/generic-equipment/:genericId/photos/:mediaId', [
        BoatEquipmentMediaController,
        'destroy',
      ])
      .as('boats.genericEquipment.photos.destroy')

    router
      .post('boats/:boatId/maintenance-sheets', [controllers.BoatMaintenanceSheets, 'store'])
      .as('boats.maintenanceSheets.store')
    router
      .put('boats/:boatId/maintenance-sheets/:sheetId/complete', [
        controllers.BoatMaintenanceSheets,
        'complete',
      ])
      .as('boats.maintenanceSheets.complete')
    router
      .delete('boats/:boatId/maintenance-sheets/:sheetId', [
        controllers.BoatMaintenanceSheets,
        'destroy',
      ])
      .as('boats.maintenanceSheets.destroy')
    router
      .put('boats/:boatId/maintenance-sheets/:sheetId/items/:itemId', [
        controllers.BoatMaintenanceSheetItems,
        'update',
      ])
      .as('boats.maintenanceSheetItems.update')

    router
      .post('boats/:boatId/incidents', [controllers.BoatIncidents, 'store'])
      .as('boats.incidents.store')
    router
      .put('boats/:boatId/incidents/:incidentId', [controllers.BoatIncidents, 'update'])
      .as('boats.incidents.update')
    router
      .delete('boats/:boatId/incidents/:incidentId', [controllers.BoatIncidents, 'destroy'])
      .as('boats.incidents.destroy')
    // Page de détail et photos d'un incident (#814)
    router
      .get('boats/:boatId/incidents/:incidentId', [controllers.BoatIncidents, 'show'])
      .as('boats.incidents.show')
    router
      .post('boats/:boatId/incidents/:incidentId/photos', [BoatIncidentMediaController, 'store'])
      .as('boats.incidents.photos.store')
    router
      .delete('boats/:boatId/incidents/:incidentId/photos/:mediaId', [
        BoatIncidentMediaController,
        'destroy',
      ])
      .as('boats.incidents.photos.destroy')

    router
      .post('boats/:boatId/equipment-actions', [BoatEquipmentActionsController, 'store'])
      .as('boats.equipmentActions.store')
    router
      .put('boats/:boatId/equipment-actions/:actionId', [BoatEquipmentActionsController, 'update'])
      .as('boats.equipmentActions.update')
    router
      .delete('boats/:boatId/equipment-actions/:actionId', [
        BoatEquipmentActionsController,
        'destroy',
      ])
      .as('boats.equipmentActions.destroy')

    router.get('boats/:id/simulator', [controllers.BoatSimulator, 'show']).as('boats.simulator')

    router
      .post('boats/:boatId/fuel-logs', [controllers.BoatFuelLogs, 'store'])
      .as('boats.fuelLogs.store')
    router
      .delete('boats/:boatId/fuel-logs/:logId', [controllers.BoatFuelLogs, 'destroy'])
      .as('boats.fuelLogs.destroy')

    router
      .post('boats/:boatId/navigation-logs', [controllers.NavigationLogs, 'store'])
      .as('boats.navigationLogs.store')
    router
      .patch('boats/:boatId/navigation-logs/:logId', [controllers.NavigationLogs, 'update'])
      .as('boats.navigationLogs.update')
    router
      .patch('boats/:boatId/navigation-logs/:logId/close', [controllers.NavigationLogs, 'close'])
      .as('boats.navigationLogs.close')
    router
      .delete('boats/:boatId/navigation-logs/:logId', [controllers.NavigationLogs, 'destroy'])
      .as('boats.navigationLogs.destroy')
    router
      .patch('boats/:boatId/navigation-logs/:logId/crew', [controllers.NavigationLogCrew, 'sync'])
      .as('boats.navigationLogs.crew.sync')
    router
      .get('boats/:boatId/navigation-logs/:logId/crew-role.pdf', [
        controllers.CrewRolePdf,
        'download',
      ])
      .as('boats.navigationLogs.crewRole.download')
    router
      .get('boats/:boatId/navigation-logs/:logId', [controllers.NavigationLogs, 'show'])
      .as('boats.navigationLogs.show')
    router
      .post('boats/:boatId/navigation-logs/:logId/entries', [
        controllers.NavigationLogEntries,
        'store',
      ])
      .as('boats.navigationLogs.entries.store')
    router
      .patch('boats/:boatId/navigation-logs/:logId/entries/:entryId', [
        controllers.NavigationLogEntries,
        'update',
      ])
      .as('boats.navigationLogs.entries.update')
    router
      .delete('boats/:boatId/navigation-logs/:logId/entries/:entryId', [
        controllers.NavigationLogEntries,
        'destroy',
      ])
      .as('boats.navigationLogs.entries.destroy')

    router
      .post('boats/:boatId/admin-documents', [controllers.BoatDocuments, 'store'])
      .as('boats.adminDocuments.store')
    router
      .put('boats/:boatId/admin-documents/:documentId', [controllers.BoatDocuments, 'update'])
      .as('boats.adminDocuments.update')
    router
      .delete('boats/:boatId/admin-documents/:documentId', [controllers.BoatDocuments, 'destroy'])
      .as('boats.adminDocuments.destroy')

    router
      .post('boats/:boatId/position', [controllers.BoatPosition, 'store'])
      .as('boats.position.store')

    // Domaine réservations — calendrier par bateau, états des lieux, contrats
    // de location : périmètre du module Location (charter), gardé par le même
    // middleware que la route flotte `/reservations` (#595).
    router
      .group(() => {
        router
          .get('boats/:boatId/reservations', [BoatReservationsController, 'index'])
          .as('boats.reservations.index')
        router
          .post('boats/:boatId/reservations', [BoatReservationsController, 'store'])
          .as('boats.reservations.store')
        router
          .patch('boats/:boatId/reservations/:reservationId', [
            BoatReservationsController,
            'update',
          ])
          .as('boats.reservations.update')
        router
          .delete('boats/:boatId/reservations/:reservationId', [
            BoatReservationsController,
            'destroy',
          ])
          .as('boats.reservations.destroy')
        // Argent de la location (#875) : encaissements et caution.
        router
          .patch('boats/:boatId/reservations/:reservationId/payment', [
            controllers.ReservationPayments,
            'update',
          ])
          .as('boats.reservations.payment.update')
        router
          .patch('boats/:boatId/reservations/:reservationId/security-deposit', [
            controllers.ReservationPayments,
            'securityDeposit',
          ])
          .as('boats.reservations.securityDeposit.update')

        router
          .get('boats/:boatId/reservations/:reservationId/inspection', [
            controllers.BoatInspections,
            'show',
          ])
          .as('boats.reservations.inspection.show')
        router
          .post('boats/:boatId/reservations/:reservationId/inspections', [
            controllers.BoatInspections,
            'store',
          ])
          .as('boats.reservations.inspections.store')
        router
          .put('boats/:boatId/reservations/:reservationId/inspections/:inspectionId', [
            controllers.BoatInspections,
            'update',
          ])
          .as('boats.reservations.inspections.update')
        router
          .delete('boats/:boatId/reservations/:reservationId/inspections/:inspectionId', [
            controllers.BoatInspections,
            'destroy',
          ])
          .as('boats.reservations.inspections.destroy')
        // Checklist d'état des lieux : constat par point de contrôle (#584)
        router
          .patch('boats/:boatId/reservations/:reservationId/inspections/:inspectionId/items', [
            controllers.BoatInspections,
            'setItem',
          ])
          .as('boats.reservations.inspections.items.set')
        router
          .delete('boats/:boatId/reservations/:reservationId/inspections/:inspectionId/items', [
            controllers.BoatInspections,
            'destroyItem',
          ])
          .as('boats.reservations.inspections.items.destroy')
        // Défauts constatés → actions équipement liées à l'inspection (#311)
        router
          .post(
            'boats/:boatId/reservations/:reservationId/inspections/:inspectionId/equipment-actions',
            [controllers.BoatInspections, 'storeEquipmentAction']
          )
          .as('boats.reservations.inspections.equipmentActions.store')
        router
          .delete(
            'boats/:boatId/reservations/:reservationId/inspections/:inspectionId/equipment-actions/:actionId',
            [controllers.BoatInspections, 'destroyEquipmentAction']
          )
          .as('boats.reservations.inspections.equipmentActions.destroy')
        // État des lieux signé (#889) : PDF (brouillon ou archive signée),
        // signature sur place qui fige l'inspection, envoi au client.
        router
          .get('boats/:boatId/reservations/:reservationId/inspections/:inspectionId/pdf', [
            controllers.InspectionDocuments,
            'pdf',
          ])
          .as('boats.reservations.inspections.pdf')
        router
          .post('boats/:boatId/reservations/:reservationId/inspections/:inspectionId/sign', [
            controllers.InspectionDocuments,
            'sign',
          ])
          .as('boats.reservations.inspections.sign')
        router
          .post('boats/:boatId/reservations/:reservationId/inspections/:inspectionId/send', [
            controllers.InspectionDocuments,
            'send',
          ])
          .as('boats.reservations.inspections.send')
          // Du courrier à notre nom dans la boîte d'un client (#768).
          .use(middleware.requireVerifiedEmail())
        // Page publique de réservation du bateau (#881) : ouverture / fermeture.
        router
          .patch('boats/:boatId/public-booking', [controllers.BoatPublicBooking, 'update'])
          .as('boats.publicBooking.update')
        // Synchronisation iCal (#880) : flux exporté du bateau (créer ou
        // régénérer, contenu, révoquer) et calendriers externes importés.
        router
          .post('boats/:boatId/calendar-feed', [controllers.CalendarFeeds, 'regenerateForBoat'])
          .as('boats.calendarFeed.regenerate')
        router
          .patch('boats/:boatId/calendar-feed', [controllers.CalendarFeeds, 'updateForBoat'])
          .as('boats.calendarFeed.update')
        router
          .delete('boats/:boatId/calendar-feed', [controllers.CalendarFeeds, 'revokeForBoat'])
          .as('boats.calendarFeed.revoke')
        router
          .post('boats/:boatId/external-calendars', [controllers.ExternalCalendars, 'store'])
          .as('boats.externalCalendars.store')
        router
          .post('boats/:boatId/external-calendars/:calendarId/sync', [
            controllers.ExternalCalendars,
            'sync',
          ])
          .as('boats.externalCalendars.sync')
        router
          .delete('boats/:boatId/external-calendars/:calendarId', [
            controllers.ExternalCalendars,
            'destroy',
          ])
          .as('boats.externalCalendars.destroy')
        router
          .post('boats/:boatId/reservations/:reservationId/inspections/:inspectionId/photos', [
            controllers.BoatMedia,
            'storeInspectionPhoto',
          ])
          .as('boats.reservations.inspections.photos.store')
        router
          .delete(
            'boats/:boatId/reservations/:reservationId/inspections/:inspectionId/photos/:mediaId',
            [controllers.BoatMedia, 'destroyInspectionMedia']
          )
          .as('boats.reservations.inspections.photos.destroy')

        // Équipage d'une réservation (#883) : affectation, chevauchements, rôle PDF.
        router
          .get('boats/:boatId/reservations/:reservationId/crew', [
            controllers.ReservationCrew,
            'show',
          ])
          .as('boats.reservations.crew.show')
        router
          .post('boats/:boatId/reservations/:reservationId/crew', [
            controllers.ReservationCrew,
            'store',
          ])
          .as('boats.reservations.crew.store')
        router
          .delete('boats/:boatId/reservations/:reservationId/crew/:assignmentId', [
            controllers.ReservationCrew,
            'destroy',
          ])
          .as('boats.reservations.crew.destroy')
        router
          .get('boats/:boatId/reservations/:reservationId/crew/pdf', [
            controllers.ReservationCrew,
            'pdf',
          ])
          .as('boats.reservations.crew.pdf')

        router
          .get('boats/:boatId/reservations/:reservationId/contract', [
            controllers.RentalContracts,
            'show',
          ])
          .as('boats.reservations.contract.show')
        router
          .post('boats/:boatId/reservations/:reservationId/contract', [
            controllers.RentalContracts,
            'store',
          ])
          .as('boats.reservations.contract.store')
        router
          .get('boats/:boatId/reservations/:reservationId/contract/pdf', [
            controllers.RentalContracts,
            'downloadPdf',
          ])
          .as('boats.reservations.contract.pdf')
        router
          .get('boats/:boatId/reservations/:reservationId/contract/signed-document', [
            controllers.RentalContracts,
            'downloadSignedDocument',
          ])
          .as('boats.reservations.contract.signedDocument')
        router
          .post('boats/:boatId/reservations/:reservationId/contract/send', [
            controllers.RentalContracts,
            'send',
          ])
          .as('boats.reservations.contract.send')
          // Envoyer un contrat met du courrier à notre nom dans la boîte d'un
          // client (#768).
          .use(middleware.requireVerifiedEmail())
        router
          .post('boats/:boatId/reservations/:reservationId/contract/sign', [
            controllers.RentalContracts,
            'sign',
          ])
          .as('boats.reservations.contract.sign')
        router
          .delete('boats/:boatId/reservations/:reservationId/contract', [
            controllers.RentalContracts,
            'destroy',
          ])
          .as('boats.reservations.contract.destroy')
      })
      .use(middleware.requireModulePlan({ feature: 'reservations' }))
  })
  .use(middleware.auth())

import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'event_stream': { paramsTuple?: []; params?: {} }
    'subscribe': { paramsTuple?: []; params?: {} }
    'unsubscribe': { paramsTuple?: []; params?: {} }
    'health.show': { paramsTuple?: []; params?: {} }
    'dashboard': { paramsTuple?: []; params?: {} }
    'dashboard.layout.update': { paramsTuple?: []; params?: {} }
    'dashboard.layout.destroy': { paramsTuple?: []; params?: {} }
    'design_system': { paramsTuple?: []; params?: {} }
    'sitemap': { paramsTuple?: []; params?: {} }
    'boats.index': { paramsTuple?: []; params?: {} }
    'boats.create': { paramsTuple?: []; params?: {} }
    'boats.store': { paramsTuple?: []; params?: {} }
    'boats.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.navigation': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.maintenanceLog.download': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.maintenance': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.maintenanceTasks': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.fuelLogs': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.navigationLogs': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.budget': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.budget': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.portStays.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.portStays.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'stayId': ParamValue} }
    'boats.portStays.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'stayId': ParamValue} }
    'boats.budget.entries.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.budget.entries.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'entryId': ParamValue} }
    'boats.budget.entries.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'entryId': ParamValue} }
    'boats.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.restore': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.forceDestroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.status.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.pricing.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.owners.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.owners.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'userId': ParamValue} }
    'boat_equipment.store_engine': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.engines.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.edit_engine': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.update_engine': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.update_engine_status': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.update_engine_notes': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.increment_engine_hours': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.update_engine_instrument_key': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.destroy_engine': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boats.batteries.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.batteries.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'batteryId': ParamValue} }
    'boats.batteries.instrumentKey': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'batteryId': ParamValue} }
    'boats.batteries.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'batteryId': ParamValue} }
    'boats.tanks.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.tanks.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'tankId': ParamValue} }
    'boats.tanks.instrumentKey': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'tankId': ParamValue} }
    'boats.tanks.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'tankId': ParamValue} }
    'boats.instrumentMapping.apply': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boat_media.store_engine_document': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_media.destroy_engine_media': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'mediaId': ParamValue} }
    'boats.engines.photos.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boats.engines.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'mediaId': ParamValue} }
    'boat_engine_parts.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boats.engines.parts.show': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue} }
    'boat_engine_parts.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue} }
    'boat_engine_parts.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue} }
    'boat_engine_parts.store_document': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue} }
    'boat_engine_parts.destroy_media': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue,'mediaId': ParamValue} }
    'boat_engine_parts.download_media': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue,'mediaId': ParamValue} }
    'boats.engines.parts.photos.store': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue} }
    'boats.engines.parts.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue,'mediaId': ParamValue} }
    'boat_media.download_media': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'mediaId': ParamValue} }
    'boat_media.download_engine_media': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'mediaId': ParamValue} }
    'boat_equipment.store_sail': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boat_equipment.edit_sail': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boats.sails.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boat_equipment.update_sail': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boat_equipment.destroy_sail': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boats.sails.photos.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boats.sails.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue,'mediaId': ParamValue} }
    'boat_equipment.edit_rig': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.rig.show': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boat_equipment.upsert_rig': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boat_equipment.destroy_rig': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.rig.photos.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.rig.photos.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'mediaId': ParamValue} }
    'boat_maintenances.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boat_maintenances.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'eventId': ParamValue} }
    'boats.maintenanceTasks.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.maintenanceTasks.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'taskId': ParamValue} }
    'boats.maintenanceTasks.done': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'taskId': ParamValue} }
    'boats.maintenanceTasks.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'taskId': ParamValue} }
    'boat_media.store_photo': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boat_media.store_document': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boat_media.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'mediaId': ParamValue} }
    'boat_safety_equipment.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.safetyEquipment.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boat_safety_equipment.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boat_safety_equipment.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boats.safetyEquipment.photos.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'safetyId': ParamValue} }
    'boats.safetyEquipment.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'safetyId': ParamValue,'mediaId': ParamValue} }
    'boat_generic_equipment.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.genericEquipment.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boat_generic_equipment.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boat_generic_equipment.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boats.genericEquipment.photos.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'genericId': ParamValue} }
    'boats.genericEquipment.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'genericId': ParamValue,'mediaId': ParamValue} }
    'boats.maintenanceSheets.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.maintenanceSheets.complete': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sheetId': ParamValue} }
    'boats.maintenanceSheets.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sheetId': ParamValue} }
    'boats.maintenanceSheetItems.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'sheetId': ParamValue,'itemId': ParamValue} }
    'boats.incidents.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.incidents.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'incidentId': ParamValue} }
    'boats.incidents.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'incidentId': ParamValue} }
    'boats.incidents.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'incidentId': ParamValue} }
    'boats.incidents.photos.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'incidentId': ParamValue} }
    'boats.incidents.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'incidentId': ParamValue,'mediaId': ParamValue} }
    'boats.equipmentActions.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.equipmentActions.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'actionId': ParamValue} }
    'boats.equipmentActions.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'actionId': ParamValue} }
    'boats.simulator': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.fuelLogs.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.fuelLogs.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.navigationLogs.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.close': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.crew.sync': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.crewRole.download': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.entries.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.entries.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue,'entryId': ParamValue} }
    'boats.navigationLogs.entries.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue,'entryId': ParamValue} }
    'boats.adminDocuments.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.adminDocuments.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'documentId': ParamValue} }
    'boats.adminDocuments.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'documentId': ParamValue} }
    'boats.position.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.reservations.index': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.reservations.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.reservations.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.payment.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.securityDeposit.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.inspection.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.inspections.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.inspections.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.items.set': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.items.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.equipmentActions.store': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.equipmentActions.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue,'actionId': ParamValue} }
    'boats.reservations.inspections.pdf': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.sign': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.send': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.publicBooking.update': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.calendarFeed.regenerate': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.calendarFeed.update': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.calendarFeed.revoke': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.externalCalendars.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.externalCalendars.sync': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'calendarId': ParamValue} }
    'boats.externalCalendars.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'calendarId': ParamValue} }
    'boats.reservations.inspections.photos.store': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue,'mediaId': ParamValue} }
    'boats.reservations.crew.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.crew.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.crew.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'assignmentId': ParamValue} }
    'boats.reservations.crew.pdf': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.pdf': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.signedDocument': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.send': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.sign': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'engines.index': { paramsTuple?: []; params?: {} }
    'owner.boats.index': { paramsTuple?: []; params?: {} }
    'owner.boats.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'owner.boats.requests.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'owner.boats.tasks.approve': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'taskId': ParamValue} }
    'owner.boats.tasks.reject': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'taskId': ParamValue} }
    'ports.index': { paramsTuple?: []; params?: {} }
    'ports.create': { paramsTuple?: []; params?: {} }
    'ports.store': { paramsTuple?: []; params?: {} }
    'ports.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.pontoons.store': { paramsTuple: [ParamValue]; params: {'portId': ParamValue} }
    'ports.pontoons.update': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'pontoonId': ParamValue} }
    'ports.pontoons.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'pontoonId': ParamValue} }
    'ports.mouillages.store': { paramsTuple: [ParamValue]; params: {'portId': ParamValue} }
    'ports.mouillages.update': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'mouillageId': ParamValue} }
    'ports.mouillages.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'mouillageId': ParamValue} }
    'ports.pontoons.updatePosition': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'pontoonId': ParamValue} }
    'ports.mouillages.updatePosition': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'mouillageId': ParamValue} }
    'ports.pontoons.spots.store': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'pontoonId': ParamValue} }
    'ports.mouillages.spots.store': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'mouillageId': ParamValue} }
    'spots.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'spots.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.marinaStays.store': { paramsTuple: [ParamValue]; params: {'portId': ParamValue} }
    'ports.marinaStays.updateStatus': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'marinaStayId': ParamValue} }
    'ports.marinaStays.invoice': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'marinaStayId': ParamValue} }
    'ports.marinaStays.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'marinaStayId': ParamValue} }
    'ports.mooringContracts.store': { paramsTuple: [ParamValue]; params: {'portId': ParamValue} }
    'ports.mooringContracts.terminate': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'contractId': ParamValue} }
    'ports.mooringContracts.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'contractId': ParamValue} }
    'boats.assign': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'new_account.create': { paramsTuple?: []; params?: {} }
    'signup.store': { paramsTuple?: []; params?: {} }
    'session.create': { paramsTuple?: []; params?: {} }
    'login.store': { paramsTuple?: []; params?: {} }
    'login.two_factor.create': { paramsTuple?: []; params?: {} }
    'login.two_factor.store': { paramsTuple?: []; params?: {} }
    'sso.redirect': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'sso.callback': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'password.forgot': { paramsTuple?: []; params?: {} }
    'password_reset.store': { paramsTuple?: []; params?: {} }
    'password.reset': { paramsTuple?: []; params?: {} }
    'password_reset.update': { paramsTuple?: []; params?: {} }
    'session.destroy': { paramsTuple?: []; params?: {} }
    'email_verification.show': { paramsTuple?: []; params?: {} }
    'email_verification.resend': { paramsTuple?: []; params?: {} }
    'email_verification.confirm': { paramsTuple?: []; params?: {} }
    'ai.chat': { paramsTuple?: []; params?: {} }
    'ai.fleetAnalysis': { paramsTuple?: []; params?: {} }
    'ai.boatSuggestions': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ai.engineSuggestions': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'ai.engineDiagnosis': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'assistant.start': { paramsTuple?: []; params?: {} }
    'assistant.message': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'assistant.action.confirm': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'assistant.action.dismiss': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'assistant.archive': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'home': { paramsTuple?: []; params?: {} }
    'marketing.en.home': { paramsTuple?: []; params?: {} }
    'marketing.en.pricing': { paramsTuple?: []; params?: {} }
    'marketing.en.pricing_legacy': { paramsTuple?: []; params?: {} }
    'marketing.en.maintenance': { paramsTuple?: []; params?: {} }
    'marketing.en.fleet': { paramsTuple?: []; params?: {} }
    'marketing.en.aiAssistant': { paramsTuple?: []; params?: {} }
    'marketing.en.instruments': { paramsTuple?: []; params?: {} }
    'marketing.en.installSignalK': { paramsTuple?: []; params?: {} }
    'marketing.en.simulator': { paramsTuple?: []; params?: {} }
    'marketing.en.guide': { paramsTuple?: []; params?: {} }
    'marketing.en.diagnosisAi': { paramsTuple?: []; params?: {} }
    'marketing.en.partsAi': { paramsTuple?: []; params?: {} }
    'marketing.en.help': { paramsTuple?: []; params?: {} }
    'marketing.en.privacy': { paramsTuple?: []; params?: {} }
    'marketing.en.terms': { paramsTuple?: []; params?: {} }
    'marketing.en.sales_terms': { paramsTuple?: []; params?: {} }
    'marketing.en.legal_notice': { paramsTuple?: []; params?: {} }
    'marketing.fr.home': { paramsTuple?: []; params?: {} }
    'marketing.fr.pricing': { paramsTuple?: []; params?: {} }
    'marketing.fr.maintenance': { paramsTuple?: []; params?: {} }
    'marketing.fr.fleet': { paramsTuple?: []; params?: {} }
    'marketing.fr.aiAssistant': { paramsTuple?: []; params?: {} }
    'marketing.fr.instruments': { paramsTuple?: []; params?: {} }
    'marketing.fr.installSignalK': { paramsTuple?: []; params?: {} }
    'marketing.fr.simulator': { paramsTuple?: []; params?: {} }
    'marketing.fr.guide': { paramsTuple?: []; params?: {} }
    'marketing.fr.diagnosisAi': { paramsTuple?: []; params?: {} }
    'marketing.fr.partsAi': { paramsTuple?: []; params?: {} }
    'marketing.fr.help': { paramsTuple?: []; params?: {} }
    'marketing.fr.privacy': { paramsTuple?: []; params?: {} }
    'marketing.fr.terms': { paramsTuple?: []; params?: {} }
    'marketing.fr.sales_terms': { paramsTuple?: []; params?: {} }
    'marketing.fr.legal_notice': { paramsTuple?: []; params?: {} }
    'marketing.en.about': { paramsTuple?: []; params?: {} }
    'marketing.fr.about': { paramsTuple?: []; params?: {} }
    'marketing.en.contact': { paramsTuple?: []; params?: {} }
    'marketing.fr.contact': { paramsTuple?: []; params?: {} }
    'marketing.contact': { paramsTuple?: []; params?: {} }
    'marketing.contact.store': { paramsTuple?: []; params?: {} }
    'simulator.session': { paramsTuple?: []; params?: {} }
    'simulator.create_boat': { paramsTuple?: []; params?: {} }
    'simulator.add_boat': { paramsTuple?: []; params?: {} }
    'simulator.lead': { paramsTuple?: []; params?: {} }
    'simulator.email_signup': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'simulator.follow_up': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'simulator.follow_up.confirm': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'simulator.unsubscribe': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'simulator.unsubscribe.confirm': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'public_diagnosis.start': { paramsTuple?: []; params?: {} }
    'public_diagnosis.message': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'public_part_search.start': { paramsTuple?: []; params?: {} }
    'public_part_search.message': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'simulator.share.store': { paramsTuple?: []; params?: {} }
    'simulator.share.show.fr': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'simulator.share.show.en': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'planning.index': { paramsTuple?: []; params?: {} }
    'locale.set': { paramsTuple?: []; params?: {} }
    'theme.set': { paramsTuple?: []; params?: {} }
    'settings.index': { paramsTuple?: []; params?: {} }
    'settings.me': { paramsTuple?: []; params?: {} }
    'settings.two_factor.store': { paramsTuple?: []; params?: {} }
    'settings.two_factor.confirm': { paramsTuple?: []; params?: {} }
    'settings.two_factor.cancel': { paramsTuple?: []; params?: {} }
    'settings.two_factor.destroy': { paramsTuple?: []; params?: {} }
    'settings.two_factor.recovery_codes': { paramsTuple?: []; params?: {} }
    'settings.sessions.destroy_others': { paramsTuple?: []; params?: {} }
    'settings.sessions.destroy_remembered': { paramsTuple?: []; params?: {} }
    'settings.sessions.notifications': { paramsTuple?: []; params?: {} }
    'settings.sessions.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.account.export': { paramsTuple?: []; params?: {} }
    'settings.account.leave': { paramsTuple: [ParamValue]; params: {'organizationId': ParamValue} }
    'settings.account.destroy': { paramsTuple?: []; params?: {} }
    'settings.notifications': { paramsTuple?: []; params?: {} }
    'settings.notifications.preferences': { paramsTuple?: []; params?: {} }
    'settings.profile.update': { paramsTuple?: []; params?: {} }
    'settings.password.update': { paramsTuple?: []; params?: {} }
    'settings.locale.update': { paramsTuple?: []; params?: {} }
    'settings.theme.update': { paramsTuple?: []; params?: {} }
    'exports.download': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.org.destroy': { paramsTuple?: []; params?: {} }
    'settings.org.restore': { paramsTuple?: []; params?: {} }
    'settings.org.two_factor': { paramsTuple?: []; params?: {} }
    'settings.org.sso': { paramsTuple?: []; params?: {} }
    'settings.org': { paramsTuple?: []; params?: {} }
    'settings.members': { paramsTuple?: []; params?: {} }
    'settings.billing': { paramsTuple?: []; params?: {} }
    'settings.billing.checkout': { paramsTuple?: []; params?: {} }
    'settings.billing.portal': { paramsTuple?: []; params?: {} }
    'settings.billing.module.add': { paramsTuple?: []; params?: {} }
    'settings.billing.module.remove': { paramsTuple?: []; params?: {} }
    'settings.billing.module.enterprise.activate': { paramsTuple?: []; params?: {} }
    'settings.billing.module.enterprise.deactivate': { paramsTuple?: []; params?: {} }
    'settings.billing.addon.set': { paramsTuple?: []; params?: {} }
    'settings.billing.onlinePayments.connect': { paramsTuple?: []; params?: {} }
    'settings.billing.onlinePayments.refresh': { paramsTuple?: []; params?: {} }
    'settings.billing.onlinePayments.return': { paramsTuple?: []; params?: {} }
    'settings.billing.onlinePayments.disconnect': { paramsTuple?: []; params?: {} }
    'settings.billing.invoiceReminders.update': { paramsTuple?: []; params?: {} }
    'settings.org.update': { paramsTuple?: []; params?: {} }
    'settings.ai': { paramsTuple?: []; params?: {} }
    'settings.ai.update': { paramsTuple?: []; params?: {} }
    'settings.ai.provider.update': { paramsTuple?: []; params?: {} }
    'settings.ai.apiKey.update': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'settings.ai.apiKey.remove': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'settings.auditLog': { paramsTuple?: []; params?: {} }
    'settings.api': { paramsTuple?: []; params?: {} }
    'settings.api.tokens.store': { paramsTuple?: []; params?: {} }
    'settings.api.tokens.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.branding': { paramsTuple?: []; params?: {} }
    'settings.branding.update': { paramsTuple?: []; params?: {} }
    'settings.branding.logo.upload': { paramsTuple?: []; params?: {} }
    'settings.branding.logo.delete': { paramsTuple?: []; params?: {} }
    'settings.billing.accounting.update': { paramsTuple?: []; params?: {} }
    'settings.exports': { paramsTuple?: []; params?: {} }
    'settings.import': { paramsTuple?: []; params?: {} }
    'settings.import.guide': { paramsTuple?: []; params?: {} }
    'settings.import.preview': { paramsTuple?: []; params?: {} }
    'settings.import.confirm': { paramsTuple?: []; params?: {} }
    'settings.import.cancel': { paramsTuple?: []; params?: {} }
    'settings.tags': { paramsTuple?: []; params?: {} }
    'settings.tags.store': { paramsTuple?: []; params?: {} }
    'settings.tags.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.tags.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.import.template': { paramsTuple: [ParamValue]; params: {'type': ParamValue} }
    'maintenance.history': { paramsTuple?: []; params?: {} }
    'maintenance.history.pdf': { paramsTuple?: []; params?: {} }
    'maintenance.history.csv': { paramsTuple?: []; params?: {} }
    'diagnostic.index': { paramsTuple?: []; params?: {} }
    'diagnostic.firstContact': { paramsTuple?: []; params?: {} }
    'diagnostic.checklist': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'diagnostic.sheet': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'sheetSlug': ParamValue} }
    'diagnostic.steps.toggle': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'diagnostic.reset': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.index': { paramsTuple?: []; params?: {} }
    'spareParts.identify': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.assembly': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'assemblySlug': ParamValue} }
    'spareParts.chat.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.chat.start': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.chat.message': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'token': ParamValue} }
    'spareParts.cart.add': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.cart.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'itemId': ParamValue} }
    'spareParts.cart.remove': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'itemId': ParamValue} }
    'spareParts.cart.export': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'organization.members.index': { paramsTuple?: []; params?: {} }
    'organization.members.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'organization.members.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'organization.invitations.store': { paramsTuple?: []; params?: {} }
    'organization.invitations.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invitations.show': { paramsTuple?: []; params?: {} }
    'invitations.accept': { paramsTuple?: []; params?: {} }
    'invitations.register': { paramsTuple?: []; params?: {} }
    'invitations.decline': { paramsTuple?: []; params?: {} }
    'webhooks.stripe': { paramsTuple?: []; params?: {} }
    'webhooks.stripe.connect': { paramsTuple?: []; params?: {} }
    'mail_previews.index': { paramsTuple?: []; params?: {} }
    'mail_previews.show': { paramsTuple: [ParamValue]; params: {'name': ParamValue} }
    'pdf_previews.index': { paramsTuple?: []; params?: {} }
    'pdf_previews.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'signalk_probe.show': { paramsTuple?: []; params?: {} }
    'demo.login': { paramsTuple?: []; params?: {} }
    'notifications.index': { paramsTuple?: []; params?: {} }
    'notifications.markAllAsRead': { paramsTuple?: []; params?: {} }
    'notifications.markAsRead': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'notifications.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'notifications.unsubscribe': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'notifications.unsubscribe.confirm': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'emails.lifecycle.unsubscribe': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'emails.lifecycle.unsubscribe.confirm': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'crew.index': { paramsTuple?: []; params?: {} }
    'crew.store': { paramsTuple?: []; params?: {} }
    'crew.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'crew.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'crew.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'crew.certifications.store': { paramsTuple: [ParamValue]; params: {'memberId': ParamValue} }
    'crew.certifications.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'memberId': ParamValue,'certId': ParamValue} }
    'crew.planning.index': { paramsTuple?: []; params?: {} }
    'crew.unavailabilities.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'crew.unavailabilities.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'unavailabilityId': ParamValue} }
    'navigation.logbook': { paramsTuple?: []; params?: {} }
    'navigation.fuel': { paramsTuple?: []; params?: {} }
    'navigation.incidents': { paramsTuple?: []; params?: {} }
    'calendar.feed': { paramsTuple: [ParamValue]; params: {'file': ParamValue} }
    'book.fleet': { paramsTuple: [ParamValue]; params: {'orgSlug': ParamValue} }
    'book.show': { paramsTuple: [ParamValue,ParamValue]; params: {'orgSlug': ParamValue,'boatSlug': ParamValue} }
    'book.request': { paramsTuple: [ParamValue,ParamValue]; params: {'orgSlug': ParamValue,'boatSlug': ParamValue} }
    'reservations.index': { paramsTuple?: []; params?: {} }
    'reservations.export': { paramsTuple?: []; params?: {} }
    'reservations.calendarFeed.regenerate': { paramsTuple?: []; params?: {} }
    'reservations.calendarFeed.update': { paramsTuple?: []; params?: {} }
    'reservations.calendarFeed.revoke': { paramsTuple?: []; params?: {} }
    'clients.index': { paramsTuple?: []; params?: {} }
    'clients.exportCsv': { paramsTuple?: []; params?: {} }
    'clients.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'clients.export': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'clients.documents.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'clients.media.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'mediaId': ParamValue} }
    'clients.media.download': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'mediaId': ParamValue} }
    'clients.store': { paramsTuple?: []; params?: {} }
    'clients.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'clients.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'clients.anonymize': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'pricingSeasons.index': { paramsTuple?: []; params?: {} }
    'pricingSeasons.store': { paramsTuple?: []; params?: {} }
    'pricingSeasons.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'pricingSeasons.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.index': { paramsTuple?: []; params?: {} }
    'invoices.export': { paramsTuple?: []; params?: {} }
    'invoices.export.fec': { paramsTuple?: []; params?: {} }
    'invoices.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.pdf': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.create': { paramsTuple?: []; params?: {} }
    'invoices.store': { paramsTuple?: []; params?: {} }
    'invoices.fromReservation': { paramsTuple: [ParamValue]; params: {'reservationId': ParamValue} }
    'invoices.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.send': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.convert': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.pay': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.markSent': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.paymentLink': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.creditNotes.create': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.creditNotes.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.reminders.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.reminders.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.payment': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.pay.public.show': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'invoices.pay.public.checkout': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'push.subscriptions.store': { paramsTuple?: []; params?: {} }
    'push.subscriptions.destroyByEndpoint': { paramsTuple?: []; params?: {} }
    'push.subscriptions.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'pwa.manifest': { paramsTuple?: []; params?: {} }
    'reports.index': { paramsTuple?: []; params?: {} }
    'reports.export': { paramsTuple?: []; params?: {} }
    'reports.digest.unsubscribe': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'reports.digest.unsubscribe.confirm': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'inventory.index': { paramsTuple?: []; params?: {} }
    'inventory.importEngineParts': { paramsTuple?: []; params?: {} }
    'purchaseOrders.index': { paramsTuple?: []; params?: {} }
    'purchaseOrders.store': { paramsTuple?: []; params?: {} }
    'purchaseOrders.reorder': { paramsTuple?: []; params?: {} }
    'purchaseOrders.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'purchaseOrders.send': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'purchaseOrders.receive': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'purchaseOrders.cancel': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'purchaseOrders.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'suppliers.store': { paramsTuple?: []; params?: {} }
    'suppliers.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'suppliers.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inventory.store': { paramsTuple?: []; params?: {} }
    'inventory.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inventory.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inventory.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inventory.adjust': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.instrumentSource.upsert': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.instrumentSource.destroy': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.instrumentAlertRules.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.instrumentAlertRules.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'ruleId': ParamValue} }
    'boats.instrumentAlertRules.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'ruleId': ParamValue} }
    'boats.instrumentIngestToken.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.instrumentIngestToken.destroy': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.instrumentPairing.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.instrumentDevices.updateTags': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'deviceId': ParamValue} }
    'boats.telemetry.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'install.signalkPlugin': { paramsTuple?: []; params?: {} }
    'admin.dashboard': { paramsTuple?: []; params?: {} }
    'admin.organizations.index': { paramsTuple?: []; params?: {} }
    'admin.organizations.create': { paramsTuple?: []; params?: {} }
    'admin.organizations.store': { paramsTuple?: []; params?: {} }
    'admin.organizations.ownerInvitation.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.ownership.transfer': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.aiQuotaOverride.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.aiQuotaOverride.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.subscription.offer': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.subscription.plan': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.subscription.freePeriod': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.grantedModule.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.index': { paramsTuple?: []; params?: {} }
    'admin.users.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.revokeAccess': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.verificationEmail': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.passwordReset': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.suspend': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.unsuspend': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.deletion.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.deletion.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.impersonation.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.impersonation.destroy': { paramsTuple?: []; params?: {} }
    'admin.contactMessages.index': { paramsTuple?: []; params?: {} }
    'admin.contactMessages.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.contactMessages.status.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.simulatorLeads.index': { paramsTuple?: []; params?: {} }
    'admin.simulatorLeads.export': { paramsTuple?: []; params?: {} }
    'admin.catalogs.index': { paramsTuple?: [ParamValue?]; params?: {'kind'?: ParamValue} }
    'admin.catalogs.create': { paramsTuple: [ParamValue]; params: {'kind': ParamValue} }
    'admin.catalogs.store': { paramsTuple: [ParamValue]; params: {'kind': ParamValue} }
    'admin.catalogs.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'kind': ParamValue,'id': ParamValue} }
    'admin.catalogs.update': { paramsTuple: [ParamValue,ParamValue]; params: {'kind': ParamValue,'id': ParamValue} }
    'admin.announcements.index': { paramsTuple?: []; params?: {} }
    'admin.announcements.create': { paramsTuple?: []; params?: {} }
    'admin.announcements.store': { paramsTuple?: []; params?: {} }
    'admin.announcements.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.announcements.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.announcements.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.aiUsage.index': { paramsTuple?: []; params?: {} }
    'admin.jobs.index': { paramsTuple?: []; params?: {} }
    'admin.dataTransfers.index': { paramsTuple?: []; params?: {} }
    'admin.dataTransfers.imports.retry': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.dataTransfers.exports.retry': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.subscriptions.index': { paramsTuple?: []; params?: {} }
    'admin.actions.index': { paramsTuple?: []; params?: {} }
    'admin.featureFlags.index': { paramsTuple?: []; params?: {} }
    'admin.featureFlags.show': { paramsTuple: [ParamValue]; params: {'flag': ParamValue} }
    'admin.featureFlags.update': { paramsTuple: [ParamValue]; params: {'flag': ParamValue} }
    'admin.featureFlags.overrides.store': { paramsTuple: [ParamValue]; params: {'flag': ParamValue} }
    'admin.featureFlags.overrides.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'flag': ParamValue,'organizationId': ParamValue} }
    'api.instruments.ingest': { paramsTuple?: []; params?: {} }
    'api.instruments.inventory': { paramsTuple?: []; params?: {} }
    'api.instruments.pairing.store': { paramsTuple?: []; params?: {} }
    'api.instruments.pairing.poll': { paramsTuple?: []; params?: {} }
    'api.v1.boats.index': { paramsTuple?: []; params?: {} }
    'api.v1.boats.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'api.v1.boats.maintenance_tasks': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'api.v1.reservations.index': { paramsTuple?: []; params?: {} }
    'api.v1.invoices.index': { paramsTuple?: []; params?: {} }
    'api.v1.clients.index': { paramsTuple?: []; params?: {} }
  }
  GET: {
    'event_stream': { paramsTuple?: []; params?: {} }
    'health.show': { paramsTuple?: []; params?: {} }
    'dashboard': { paramsTuple?: []; params?: {} }
    'design_system': { paramsTuple?: []; params?: {} }
    'sitemap': { paramsTuple?: []; params?: {} }
    'boats.index': { paramsTuple?: []; params?: {} }
    'boats.create': { paramsTuple?: []; params?: {} }
    'boats.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.navigation': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.maintenanceLog.download': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.maintenance': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.maintenanceTasks': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.fuelLogs': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.navigationLogs': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.budget': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.budget': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.engines.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.edit_engine': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boats.engines.parts.show': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue} }
    'boat_engine_parts.download_media': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue,'mediaId': ParamValue} }
    'boat_media.download_media': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'mediaId': ParamValue} }
    'boat_media.download_engine_media': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'mediaId': ParamValue} }
    'boat_equipment.edit_sail': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boats.sails.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boat_equipment.edit_rig': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.rig.show': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.safetyEquipment.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boats.genericEquipment.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boats.incidents.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'incidentId': ParamValue} }
    'boats.simulator': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.navigationLogs.crewRole.download': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.reservations.index': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.reservations.inspection.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.inspections.pdf': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.crew.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.crew.pdf': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.pdf': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.signedDocument': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'engines.index': { paramsTuple?: []; params?: {} }
    'owner.boats.index': { paramsTuple?: []; params?: {} }
    'owner.boats.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.index': { paramsTuple?: []; params?: {} }
    'ports.create': { paramsTuple?: []; params?: {} }
    'ports.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'new_account.create': { paramsTuple?: []; params?: {} }
    'session.create': { paramsTuple?: []; params?: {} }
    'login.two_factor.create': { paramsTuple?: []; params?: {} }
    'sso.redirect': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'sso.callback': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'password.forgot': { paramsTuple?: []; params?: {} }
    'password.reset': { paramsTuple?: []; params?: {} }
    'email_verification.show': { paramsTuple?: []; params?: {} }
    'email_verification.confirm': { paramsTuple?: []; params?: {} }
    'home': { paramsTuple?: []; params?: {} }
    'marketing.en.home': { paramsTuple?: []; params?: {} }
    'marketing.en.pricing': { paramsTuple?: []; params?: {} }
    'marketing.en.pricing_legacy': { paramsTuple?: []; params?: {} }
    'marketing.en.maintenance': { paramsTuple?: []; params?: {} }
    'marketing.en.fleet': { paramsTuple?: []; params?: {} }
    'marketing.en.aiAssistant': { paramsTuple?: []; params?: {} }
    'marketing.en.instruments': { paramsTuple?: []; params?: {} }
    'marketing.en.installSignalK': { paramsTuple?: []; params?: {} }
    'marketing.en.simulator': { paramsTuple?: []; params?: {} }
    'marketing.en.guide': { paramsTuple?: []; params?: {} }
    'marketing.en.diagnosisAi': { paramsTuple?: []; params?: {} }
    'marketing.en.partsAi': { paramsTuple?: []; params?: {} }
    'marketing.en.help': { paramsTuple?: []; params?: {} }
    'marketing.en.privacy': { paramsTuple?: []; params?: {} }
    'marketing.en.terms': { paramsTuple?: []; params?: {} }
    'marketing.en.sales_terms': { paramsTuple?: []; params?: {} }
    'marketing.en.legal_notice': { paramsTuple?: []; params?: {} }
    'marketing.fr.home': { paramsTuple?: []; params?: {} }
    'marketing.fr.pricing': { paramsTuple?: []; params?: {} }
    'marketing.fr.maintenance': { paramsTuple?: []; params?: {} }
    'marketing.fr.fleet': { paramsTuple?: []; params?: {} }
    'marketing.fr.aiAssistant': { paramsTuple?: []; params?: {} }
    'marketing.fr.instruments': { paramsTuple?: []; params?: {} }
    'marketing.fr.installSignalK': { paramsTuple?: []; params?: {} }
    'marketing.fr.simulator': { paramsTuple?: []; params?: {} }
    'marketing.fr.guide': { paramsTuple?: []; params?: {} }
    'marketing.fr.diagnosisAi': { paramsTuple?: []; params?: {} }
    'marketing.fr.partsAi': { paramsTuple?: []; params?: {} }
    'marketing.fr.help': { paramsTuple?: []; params?: {} }
    'marketing.fr.privacy': { paramsTuple?: []; params?: {} }
    'marketing.fr.terms': { paramsTuple?: []; params?: {} }
    'marketing.fr.sales_terms': { paramsTuple?: []; params?: {} }
    'marketing.fr.legal_notice': { paramsTuple?: []; params?: {} }
    'marketing.en.about': { paramsTuple?: []; params?: {} }
    'marketing.fr.about': { paramsTuple?: []; params?: {} }
    'marketing.en.contact': { paramsTuple?: []; params?: {} }
    'marketing.fr.contact': { paramsTuple?: []; params?: {} }
    'marketing.contact': { paramsTuple?: []; params?: {} }
    'simulator.add_boat': { paramsTuple?: []; params?: {} }
    'simulator.email_signup': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'simulator.follow_up': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'simulator.unsubscribe': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'simulator.share.show.fr': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'simulator.share.show.en': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'planning.index': { paramsTuple?: []; params?: {} }
    'settings.index': { paramsTuple?: []; params?: {} }
    'settings.me': { paramsTuple?: []; params?: {} }
    'settings.account.export': { paramsTuple?: []; params?: {} }
    'settings.notifications': { paramsTuple?: []; params?: {} }
    'exports.download': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.org': { paramsTuple?: []; params?: {} }
    'settings.members': { paramsTuple?: []; params?: {} }
    'settings.billing': { paramsTuple?: []; params?: {} }
    'settings.billing.onlinePayments.refresh': { paramsTuple?: []; params?: {} }
    'settings.billing.onlinePayments.return': { paramsTuple?: []; params?: {} }
    'settings.ai': { paramsTuple?: []; params?: {} }
    'settings.auditLog': { paramsTuple?: []; params?: {} }
    'settings.api': { paramsTuple?: []; params?: {} }
    'settings.branding': { paramsTuple?: []; params?: {} }
    'settings.exports': { paramsTuple?: []; params?: {} }
    'settings.import': { paramsTuple?: []; params?: {} }
    'settings.import.guide': { paramsTuple?: []; params?: {} }
    'settings.tags': { paramsTuple?: []; params?: {} }
    'settings.import.template': { paramsTuple: [ParamValue]; params: {'type': ParamValue} }
    'maintenance.history': { paramsTuple?: []; params?: {} }
    'maintenance.history.pdf': { paramsTuple?: []; params?: {} }
    'maintenance.history.csv': { paramsTuple?: []; params?: {} }
    'diagnostic.index': { paramsTuple?: []; params?: {} }
    'diagnostic.firstContact': { paramsTuple?: []; params?: {} }
    'diagnostic.checklist': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'diagnostic.sheet': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'sheetSlug': ParamValue} }
    'spareParts.index': { paramsTuple?: []; params?: {} }
    'spareParts.identify': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.assembly': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'assemblySlug': ParamValue} }
    'spareParts.chat.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.cart.export': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'organization.members.index': { paramsTuple?: []; params?: {} }
    'invitations.show': { paramsTuple?: []; params?: {} }
    'mail_previews.index': { paramsTuple?: []; params?: {} }
    'mail_previews.show': { paramsTuple: [ParamValue]; params: {'name': ParamValue} }
    'pdf_previews.index': { paramsTuple?: []; params?: {} }
    'pdf_previews.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'signalk_probe.show': { paramsTuple?: []; params?: {} }
    'notifications.index': { paramsTuple?: []; params?: {} }
    'notifications.unsubscribe': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'emails.lifecycle.unsubscribe': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'crew.index': { paramsTuple?: []; params?: {} }
    'crew.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'crew.planning.index': { paramsTuple?: []; params?: {} }
    'navigation.logbook': { paramsTuple?: []; params?: {} }
    'navigation.fuel': { paramsTuple?: []; params?: {} }
    'navigation.incidents': { paramsTuple?: []; params?: {} }
    'calendar.feed': { paramsTuple: [ParamValue]; params: {'file': ParamValue} }
    'book.fleet': { paramsTuple: [ParamValue]; params: {'orgSlug': ParamValue} }
    'book.show': { paramsTuple: [ParamValue,ParamValue]; params: {'orgSlug': ParamValue,'boatSlug': ParamValue} }
    'reservations.index': { paramsTuple?: []; params?: {} }
    'reservations.export': { paramsTuple?: []; params?: {} }
    'clients.index': { paramsTuple?: []; params?: {} }
    'clients.exportCsv': { paramsTuple?: []; params?: {} }
    'clients.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'clients.export': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'clients.media.download': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'mediaId': ParamValue} }
    'pricingSeasons.index': { paramsTuple?: []; params?: {} }
    'invoices.index': { paramsTuple?: []; params?: {} }
    'invoices.export': { paramsTuple?: []; params?: {} }
    'invoices.export.fec': { paramsTuple?: []; params?: {} }
    'invoices.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.pdf': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.create': { paramsTuple?: []; params?: {} }
    'invoices.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.creditNotes.create': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.pay.public.show': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'pwa.manifest': { paramsTuple?: []; params?: {} }
    'reports.index': { paramsTuple?: []; params?: {} }
    'reports.export': { paramsTuple?: []; params?: {} }
    'reports.digest.unsubscribe': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'inventory.index': { paramsTuple?: []; params?: {} }
    'purchaseOrders.index': { paramsTuple?: []; params?: {} }
    'inventory.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'install.signalkPlugin': { paramsTuple?: []; params?: {} }
    'admin.dashboard': { paramsTuple?: []; params?: {} }
    'admin.organizations.index': { paramsTuple?: []; params?: {} }
    'admin.organizations.create': { paramsTuple?: []; params?: {} }
    'admin.organizations.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.index': { paramsTuple?: []; params?: {} }
    'admin.users.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.contactMessages.index': { paramsTuple?: []; params?: {} }
    'admin.contactMessages.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.simulatorLeads.index': { paramsTuple?: []; params?: {} }
    'admin.simulatorLeads.export': { paramsTuple?: []; params?: {} }
    'admin.catalogs.index': { paramsTuple?: [ParamValue?]; params?: {'kind'?: ParamValue} }
    'admin.catalogs.create': { paramsTuple: [ParamValue]; params: {'kind': ParamValue} }
    'admin.catalogs.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'kind': ParamValue,'id': ParamValue} }
    'admin.announcements.index': { paramsTuple?: []; params?: {} }
    'admin.announcements.create': { paramsTuple?: []; params?: {} }
    'admin.announcements.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.aiUsage.index': { paramsTuple?: []; params?: {} }
    'admin.jobs.index': { paramsTuple?: []; params?: {} }
    'admin.dataTransfers.index': { paramsTuple?: []; params?: {} }
    'admin.subscriptions.index': { paramsTuple?: []; params?: {} }
    'admin.actions.index': { paramsTuple?: []; params?: {} }
    'admin.featureFlags.index': { paramsTuple?: []; params?: {} }
    'admin.featureFlags.show': { paramsTuple: [ParamValue]; params: {'flag': ParamValue} }
    'api.v1.boats.index': { paramsTuple?: []; params?: {} }
    'api.v1.boats.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'api.v1.boats.maintenance_tasks': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'api.v1.reservations.index': { paramsTuple?: []; params?: {} }
    'api.v1.invoices.index': { paramsTuple?: []; params?: {} }
    'api.v1.clients.index': { paramsTuple?: []; params?: {} }
  }
  HEAD: {
    'event_stream': { paramsTuple?: []; params?: {} }
    'health.show': { paramsTuple?: []; params?: {} }
    'dashboard': { paramsTuple?: []; params?: {} }
    'design_system': { paramsTuple?: []; params?: {} }
    'sitemap': { paramsTuple?: []; params?: {} }
    'boats.index': { paramsTuple?: []; params?: {} }
    'boats.create': { paramsTuple?: []; params?: {} }
    'boats.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.navigation': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.maintenanceLog.download': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.maintenance': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.maintenanceTasks': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.fuelLogs': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.navigationLogs': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.export.budget': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.budget': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.engines.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.edit_engine': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boats.engines.parts.show': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue} }
    'boat_engine_parts.download_media': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue,'mediaId': ParamValue} }
    'boat_media.download_media': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'mediaId': ParamValue} }
    'boat_media.download_engine_media': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'mediaId': ParamValue} }
    'boat_equipment.edit_sail': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boats.sails.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boat_equipment.edit_rig': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.rig.show': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.safetyEquipment.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boats.genericEquipment.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boats.incidents.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'incidentId': ParamValue} }
    'boats.simulator': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.navigationLogs.crewRole.download': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.reservations.index': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.reservations.inspection.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.inspections.pdf': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.crew.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.crew.pdf': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.pdf': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.signedDocument': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'engines.index': { paramsTuple?: []; params?: {} }
    'owner.boats.index': { paramsTuple?: []; params?: {} }
    'owner.boats.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.index': { paramsTuple?: []; params?: {} }
    'ports.create': { paramsTuple?: []; params?: {} }
    'ports.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'new_account.create': { paramsTuple?: []; params?: {} }
    'session.create': { paramsTuple?: []; params?: {} }
    'login.two_factor.create': { paramsTuple?: []; params?: {} }
    'sso.redirect': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'sso.callback': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'password.forgot': { paramsTuple?: []; params?: {} }
    'password.reset': { paramsTuple?: []; params?: {} }
    'email_verification.show': { paramsTuple?: []; params?: {} }
    'email_verification.confirm': { paramsTuple?: []; params?: {} }
    'home': { paramsTuple?: []; params?: {} }
    'marketing.en.home': { paramsTuple?: []; params?: {} }
    'marketing.en.pricing': { paramsTuple?: []; params?: {} }
    'marketing.en.pricing_legacy': { paramsTuple?: []; params?: {} }
    'marketing.en.maintenance': { paramsTuple?: []; params?: {} }
    'marketing.en.fleet': { paramsTuple?: []; params?: {} }
    'marketing.en.aiAssistant': { paramsTuple?: []; params?: {} }
    'marketing.en.instruments': { paramsTuple?: []; params?: {} }
    'marketing.en.installSignalK': { paramsTuple?: []; params?: {} }
    'marketing.en.simulator': { paramsTuple?: []; params?: {} }
    'marketing.en.guide': { paramsTuple?: []; params?: {} }
    'marketing.en.diagnosisAi': { paramsTuple?: []; params?: {} }
    'marketing.en.partsAi': { paramsTuple?: []; params?: {} }
    'marketing.en.help': { paramsTuple?: []; params?: {} }
    'marketing.en.privacy': { paramsTuple?: []; params?: {} }
    'marketing.en.terms': { paramsTuple?: []; params?: {} }
    'marketing.en.sales_terms': { paramsTuple?: []; params?: {} }
    'marketing.en.legal_notice': { paramsTuple?: []; params?: {} }
    'marketing.fr.home': { paramsTuple?: []; params?: {} }
    'marketing.fr.pricing': { paramsTuple?: []; params?: {} }
    'marketing.fr.maintenance': { paramsTuple?: []; params?: {} }
    'marketing.fr.fleet': { paramsTuple?: []; params?: {} }
    'marketing.fr.aiAssistant': { paramsTuple?: []; params?: {} }
    'marketing.fr.instruments': { paramsTuple?: []; params?: {} }
    'marketing.fr.installSignalK': { paramsTuple?: []; params?: {} }
    'marketing.fr.simulator': { paramsTuple?: []; params?: {} }
    'marketing.fr.guide': { paramsTuple?: []; params?: {} }
    'marketing.fr.diagnosisAi': { paramsTuple?: []; params?: {} }
    'marketing.fr.partsAi': { paramsTuple?: []; params?: {} }
    'marketing.fr.help': { paramsTuple?: []; params?: {} }
    'marketing.fr.privacy': { paramsTuple?: []; params?: {} }
    'marketing.fr.terms': { paramsTuple?: []; params?: {} }
    'marketing.fr.sales_terms': { paramsTuple?: []; params?: {} }
    'marketing.fr.legal_notice': { paramsTuple?: []; params?: {} }
    'marketing.en.about': { paramsTuple?: []; params?: {} }
    'marketing.fr.about': { paramsTuple?: []; params?: {} }
    'marketing.en.contact': { paramsTuple?: []; params?: {} }
    'marketing.fr.contact': { paramsTuple?: []; params?: {} }
    'marketing.contact': { paramsTuple?: []; params?: {} }
    'simulator.add_boat': { paramsTuple?: []; params?: {} }
    'simulator.email_signup': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'simulator.follow_up': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'simulator.unsubscribe': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'simulator.share.show.fr': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'simulator.share.show.en': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'planning.index': { paramsTuple?: []; params?: {} }
    'settings.index': { paramsTuple?: []; params?: {} }
    'settings.me': { paramsTuple?: []; params?: {} }
    'settings.account.export': { paramsTuple?: []; params?: {} }
    'settings.notifications': { paramsTuple?: []; params?: {} }
    'exports.download': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.org': { paramsTuple?: []; params?: {} }
    'settings.members': { paramsTuple?: []; params?: {} }
    'settings.billing': { paramsTuple?: []; params?: {} }
    'settings.billing.onlinePayments.refresh': { paramsTuple?: []; params?: {} }
    'settings.billing.onlinePayments.return': { paramsTuple?: []; params?: {} }
    'settings.ai': { paramsTuple?: []; params?: {} }
    'settings.auditLog': { paramsTuple?: []; params?: {} }
    'settings.api': { paramsTuple?: []; params?: {} }
    'settings.branding': { paramsTuple?: []; params?: {} }
    'settings.exports': { paramsTuple?: []; params?: {} }
    'settings.import': { paramsTuple?: []; params?: {} }
    'settings.import.guide': { paramsTuple?: []; params?: {} }
    'settings.tags': { paramsTuple?: []; params?: {} }
    'settings.import.template': { paramsTuple: [ParamValue]; params: {'type': ParamValue} }
    'maintenance.history': { paramsTuple?: []; params?: {} }
    'maintenance.history.pdf': { paramsTuple?: []; params?: {} }
    'maintenance.history.csv': { paramsTuple?: []; params?: {} }
    'diagnostic.index': { paramsTuple?: []; params?: {} }
    'diagnostic.firstContact': { paramsTuple?: []; params?: {} }
    'diagnostic.checklist': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'diagnostic.sheet': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'sheetSlug': ParamValue} }
    'spareParts.index': { paramsTuple?: []; params?: {} }
    'spareParts.identify': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.assembly': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'assemblySlug': ParamValue} }
    'spareParts.chat.show': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.cart.export': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'organization.members.index': { paramsTuple?: []; params?: {} }
    'invitations.show': { paramsTuple?: []; params?: {} }
    'mail_previews.index': { paramsTuple?: []; params?: {} }
    'mail_previews.show': { paramsTuple: [ParamValue]; params: {'name': ParamValue} }
    'pdf_previews.index': { paramsTuple?: []; params?: {} }
    'pdf_previews.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'signalk_probe.show': { paramsTuple?: []; params?: {} }
    'notifications.index': { paramsTuple?: []; params?: {} }
    'notifications.unsubscribe': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'emails.lifecycle.unsubscribe': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'crew.index': { paramsTuple?: []; params?: {} }
    'crew.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'crew.planning.index': { paramsTuple?: []; params?: {} }
    'navigation.logbook': { paramsTuple?: []; params?: {} }
    'navigation.fuel': { paramsTuple?: []; params?: {} }
    'navigation.incidents': { paramsTuple?: []; params?: {} }
    'calendar.feed': { paramsTuple: [ParamValue]; params: {'file': ParamValue} }
    'book.fleet': { paramsTuple: [ParamValue]; params: {'orgSlug': ParamValue} }
    'book.show': { paramsTuple: [ParamValue,ParamValue]; params: {'orgSlug': ParamValue,'boatSlug': ParamValue} }
    'reservations.index': { paramsTuple?: []; params?: {} }
    'reservations.export': { paramsTuple?: []; params?: {} }
    'clients.index': { paramsTuple?: []; params?: {} }
    'clients.exportCsv': { paramsTuple?: []; params?: {} }
    'clients.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'clients.export': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'clients.media.download': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'mediaId': ParamValue} }
    'pricingSeasons.index': { paramsTuple?: []; params?: {} }
    'invoices.index': { paramsTuple?: []; params?: {} }
    'invoices.export': { paramsTuple?: []; params?: {} }
    'invoices.export.fec': { paramsTuple?: []; params?: {} }
    'invoices.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.pdf': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.create': { paramsTuple?: []; params?: {} }
    'invoices.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.creditNotes.create': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.pay.public.show': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'pwa.manifest': { paramsTuple?: []; params?: {} }
    'reports.index': { paramsTuple?: []; params?: {} }
    'reports.export': { paramsTuple?: []; params?: {} }
    'reports.digest.unsubscribe': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'inventory.index': { paramsTuple?: []; params?: {} }
    'purchaseOrders.index': { paramsTuple?: []; params?: {} }
    'inventory.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'install.signalkPlugin': { paramsTuple?: []; params?: {} }
    'admin.dashboard': { paramsTuple?: []; params?: {} }
    'admin.organizations.index': { paramsTuple?: []; params?: {} }
    'admin.organizations.create': { paramsTuple?: []; params?: {} }
    'admin.organizations.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.index': { paramsTuple?: []; params?: {} }
    'admin.users.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.contactMessages.index': { paramsTuple?: []; params?: {} }
    'admin.contactMessages.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.simulatorLeads.index': { paramsTuple?: []; params?: {} }
    'admin.simulatorLeads.export': { paramsTuple?: []; params?: {} }
    'admin.catalogs.index': { paramsTuple?: [ParamValue?]; params?: {'kind'?: ParamValue} }
    'admin.catalogs.create': { paramsTuple: [ParamValue]; params: {'kind': ParamValue} }
    'admin.catalogs.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'kind': ParamValue,'id': ParamValue} }
    'admin.announcements.index': { paramsTuple?: []; params?: {} }
    'admin.announcements.create': { paramsTuple?: []; params?: {} }
    'admin.announcements.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.aiUsage.index': { paramsTuple?: []; params?: {} }
    'admin.jobs.index': { paramsTuple?: []; params?: {} }
    'admin.dataTransfers.index': { paramsTuple?: []; params?: {} }
    'admin.subscriptions.index': { paramsTuple?: []; params?: {} }
    'admin.actions.index': { paramsTuple?: []; params?: {} }
    'admin.featureFlags.index': { paramsTuple?: []; params?: {} }
    'admin.featureFlags.show': { paramsTuple: [ParamValue]; params: {'flag': ParamValue} }
    'api.v1.boats.index': { paramsTuple?: []; params?: {} }
    'api.v1.boats.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'api.v1.boats.maintenance_tasks': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'api.v1.reservations.index': { paramsTuple?: []; params?: {} }
    'api.v1.invoices.index': { paramsTuple?: []; params?: {} }
    'api.v1.clients.index': { paramsTuple?: []; params?: {} }
  }
  POST: {
    'subscribe': { paramsTuple?: []; params?: {} }
    'unsubscribe': { paramsTuple?: []; params?: {} }
    'boats.store': { paramsTuple?: []; params?: {} }
    'boats.portStays.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.budget.entries.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.restore': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.owners.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boat_equipment.store_engine': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.batteries.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.tanks.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.instrumentMapping.apply': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boat_media.store_engine_document': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boats.engines.photos.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_engine_parts.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_engine_parts.store_document': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue} }
    'boats.engines.parts.photos.store': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue} }
    'boat_equipment.store_sail': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.sails.photos.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boats.rig.photos.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boat_maintenances.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.maintenanceTasks.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boat_media.store_photo': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boat_media.store_document': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boat_safety_equipment.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.safetyEquipment.photos.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'safetyId': ParamValue} }
    'boat_generic_equipment.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.genericEquipment.photos.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'genericId': ParamValue} }
    'boats.maintenanceSheets.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.incidents.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.incidents.photos.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'incidentId': ParamValue} }
    'boats.equipmentActions.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.fuelLogs.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.navigationLogs.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.navigationLogs.entries.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.adminDocuments.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.position.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.reservations.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.reservations.inspections.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.inspections.equipmentActions.store': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.sign': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.send': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.calendarFeed.regenerate': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.externalCalendars.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.externalCalendars.sync': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'calendarId': ParamValue} }
    'boats.reservations.inspections.photos.store': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.crew.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.store': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.send': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.contract.sign': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'owner.boats.requests.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'owner.boats.tasks.approve': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'taskId': ParamValue} }
    'owner.boats.tasks.reject': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'taskId': ParamValue} }
    'ports.store': { paramsTuple?: []; params?: {} }
    'ports.pontoons.store': { paramsTuple: [ParamValue]; params: {'portId': ParamValue} }
    'ports.mouillages.store': { paramsTuple: [ParamValue]; params: {'portId': ParamValue} }
    'ports.pontoons.spots.store': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'pontoonId': ParamValue} }
    'ports.mouillages.spots.store': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'mouillageId': ParamValue} }
    'ports.marinaStays.store': { paramsTuple: [ParamValue]; params: {'portId': ParamValue} }
    'ports.marinaStays.invoice': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'marinaStayId': ParamValue} }
    'ports.mooringContracts.store': { paramsTuple: [ParamValue]; params: {'portId': ParamValue} }
    'signup.store': { paramsTuple?: []; params?: {} }
    'login.store': { paramsTuple?: []; params?: {} }
    'login.two_factor.store': { paramsTuple?: []; params?: {} }
    'password_reset.store': { paramsTuple?: []; params?: {} }
    'password_reset.update': { paramsTuple?: []; params?: {} }
    'session.destroy': { paramsTuple?: []; params?: {} }
    'email_verification.resend': { paramsTuple?: []; params?: {} }
    'ai.chat': { paramsTuple?: []; params?: {} }
    'ai.fleetAnalysis': { paramsTuple?: []; params?: {} }
    'ai.boatSuggestions': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ai.engineSuggestions': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'ai.engineDiagnosis': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'assistant.start': { paramsTuple?: []; params?: {} }
    'assistant.message': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'assistant.action.confirm': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'assistant.action.dismiss': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'assistant.archive': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'marketing.contact.store': { paramsTuple?: []; params?: {} }
    'simulator.session': { paramsTuple?: []; params?: {} }
    'simulator.create_boat': { paramsTuple?: []; params?: {} }
    'simulator.lead': { paramsTuple?: []; params?: {} }
    'simulator.follow_up.confirm': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'simulator.unsubscribe.confirm': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'token': ParamValue} }
    'public_diagnosis.start': { paramsTuple?: []; params?: {} }
    'public_diagnosis.message': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'public_part_search.start': { paramsTuple?: []; params?: {} }
    'public_part_search.message': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'simulator.share.store': { paramsTuple?: []; params?: {} }
    'locale.set': { paramsTuple?: []; params?: {} }
    'theme.set': { paramsTuple?: []; params?: {} }
    'settings.two_factor.store': { paramsTuple?: []; params?: {} }
    'settings.two_factor.confirm': { paramsTuple?: []; params?: {} }
    'settings.two_factor.recovery_codes': { paramsTuple?: []; params?: {} }
    'settings.org.restore': { paramsTuple?: []; params?: {} }
    'settings.billing.checkout': { paramsTuple?: []; params?: {} }
    'settings.billing.portal': { paramsTuple?: []; params?: {} }
    'settings.billing.module.add': { paramsTuple?: []; params?: {} }
    'settings.billing.module.enterprise.activate': { paramsTuple?: []; params?: {} }
    'settings.billing.addon.set': { paramsTuple?: []; params?: {} }
    'settings.billing.onlinePayments.connect': { paramsTuple?: []; params?: {} }
    'settings.api.tokens.store': { paramsTuple?: []; params?: {} }
    'settings.branding.logo.upload': { paramsTuple?: []; params?: {} }
    'settings.import.preview': { paramsTuple?: []; params?: {} }
    'settings.import.confirm': { paramsTuple?: []; params?: {} }
    'settings.import.cancel': { paramsTuple?: []; params?: {} }
    'settings.tags.store': { paramsTuple?: []; params?: {} }
    'spareParts.chat.start': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.chat.message': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'token': ParamValue} }
    'spareParts.cart.add': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'organization.invitations.store': { paramsTuple?: []; params?: {} }
    'invitations.accept': { paramsTuple?: []; params?: {} }
    'invitations.register': { paramsTuple?: []; params?: {} }
    'invitations.decline': { paramsTuple?: []; params?: {} }
    'webhooks.stripe': { paramsTuple?: []; params?: {} }
    'webhooks.stripe.connect': { paramsTuple?: []; params?: {} }
    'demo.login': { paramsTuple?: []; params?: {} }
    'notifications.unsubscribe.confirm': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'emails.lifecycle.unsubscribe.confirm': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'crew.store': { paramsTuple?: []; params?: {} }
    'crew.certifications.store': { paramsTuple: [ParamValue]; params: {'memberId': ParamValue} }
    'crew.unavailabilities.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'book.request': { paramsTuple: [ParamValue,ParamValue]; params: {'orgSlug': ParamValue,'boatSlug': ParamValue} }
    'reservations.calendarFeed.regenerate': { paramsTuple?: []; params?: {} }
    'clients.documents.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'clients.store': { paramsTuple?: []; params?: {} }
    'clients.anonymize': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'pricingSeasons.store': { paramsTuple?: []; params?: {} }
    'invoices.store': { paramsTuple?: []; params?: {} }
    'invoices.fromReservation': { paramsTuple: [ParamValue]; params: {'reservationId': ParamValue} }
    'invoices.send': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.convert': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.pay': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.markSent': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.paymentLink': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.creditNotes.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.reminders.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.pay.public.checkout': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'push.subscriptions.store': { paramsTuple?: []; params?: {} }
    'reports.digest.unsubscribe.confirm': { paramsTuple: [ParamValue]; params: {'token': ParamValue} }
    'inventory.importEngineParts': { paramsTuple?: []; params?: {} }
    'purchaseOrders.store': { paramsTuple?: []; params?: {} }
    'purchaseOrders.reorder': { paramsTuple?: []; params?: {} }
    'purchaseOrders.send': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'purchaseOrders.receive': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'purchaseOrders.cancel': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'suppliers.store': { paramsTuple?: []; params?: {} }
    'inventory.store': { paramsTuple?: []; params?: {} }
    'inventory.adjust': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.instrumentAlertRules.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.instrumentIngestToken.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.instrumentPairing.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.telemetry.store': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'admin.organizations.store': { paramsTuple?: []; params?: {} }
    'admin.organizations.ownerInvitation.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.ownership.transfer': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.subscription.offer': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.subscription.freePeriod': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.revokeAccess': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.verificationEmail': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.passwordReset': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.suspend': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.deletion.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.impersonation.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.catalogs.store': { paramsTuple: [ParamValue]; params: {'kind': ParamValue} }
    'admin.announcements.store': { paramsTuple?: []; params?: {} }
    'admin.dataTransfers.imports.retry': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.dataTransfers.exports.retry': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'api.instruments.ingest': { paramsTuple?: []; params?: {} }
    'api.instruments.inventory': { paramsTuple?: []; params?: {} }
    'api.instruments.pairing.store': { paramsTuple?: []; params?: {} }
    'api.instruments.pairing.poll': { paramsTuple?: []; params?: {} }
  }
  PUT: {
    'dashboard.layout.update': { paramsTuple?: []; params?: {} }
    'boats.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.pricing.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boat_equipment.update_engine': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boats.batteries.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'batteryId': ParamValue} }
    'boats.tanks.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'tankId': ParamValue} }
    'boat_engine_parts.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue} }
    'boat_equipment.update_sail': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boat_equipment.upsert_rig': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.maintenanceTasks.done': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'taskId': ParamValue} }
    'boat_safety_equipment.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boat_generic_equipment.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boats.maintenanceSheets.complete': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sheetId': ParamValue} }
    'boats.maintenanceSheetItems.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'sheetId': ParamValue,'itemId': ParamValue} }
    'boats.incidents.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'incidentId': ParamValue} }
    'boats.equipmentActions.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'actionId': ParamValue} }
    'boats.adminDocuments.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'documentId': ParamValue} }
    'boats.reservations.inspections.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'ports.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.pontoons.update': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'pontoonId': ParamValue} }
    'ports.mouillages.update': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'mouillageId': ParamValue} }
    'spots.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.sessions.notifications': { paramsTuple?: []; params?: {} }
    'settings.notifications.preferences': { paramsTuple?: []; params?: {} }
    'settings.profile.update': { paramsTuple?: []; params?: {} }
    'settings.password.update': { paramsTuple?: []; params?: {} }
    'settings.locale.update': { paramsTuple?: []; params?: {} }
    'settings.theme.update': { paramsTuple?: []; params?: {} }
    'settings.org.two_factor': { paramsTuple?: []; params?: {} }
    'settings.org.sso': { paramsTuple?: []; params?: {} }
    'settings.org.update': { paramsTuple?: []; params?: {} }
    'settings.ai.update': { paramsTuple?: []; params?: {} }
    'settings.ai.provider.update': { paramsTuple?: []; params?: {} }
    'settings.ai.apiKey.update': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'settings.branding.update': { paramsTuple?: []; params?: {} }
    'settings.billing.accounting.update': { paramsTuple?: []; params?: {} }
    'settings.tags.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'organization.members.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'crew.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'clients.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'pricingSeasons.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'purchaseOrders.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'suppliers.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inventory.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.instrumentSource.upsert': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.instrumentAlertRules.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'ruleId': ParamValue} }
    'admin.organizations.aiQuotaOverride.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.subscription.plan': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.organizations.grantedModule.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.catalogs.update': { paramsTuple: [ParamValue,ParamValue]; params: {'kind': ParamValue,'id': ParamValue} }
    'admin.announcements.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.featureFlags.update': { paramsTuple: [ParamValue]; params: {'flag': ParamValue} }
    'admin.featureFlags.overrides.store': { paramsTuple: [ParamValue]; params: {'flag': ParamValue} }
  }
  DELETE: {
    'dashboard.layout.destroy': { paramsTuple?: []; params?: {} }
    'boats.portStays.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'stayId': ParamValue} }
    'boats.budget.entries.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'entryId': ParamValue} }
    'boats.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.forceDestroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.owners.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'userId': ParamValue} }
    'boat_equipment.destroy_engine': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boats.batteries.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'batteryId': ParamValue} }
    'boats.tanks.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'tankId': ParamValue} }
    'boat_media.destroy_engine_media': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'mediaId': ParamValue} }
    'boats.engines.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'mediaId': ParamValue} }
    'boat_engine_parts.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue} }
    'boat_engine_parts.destroy_media': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue,'mediaId': ParamValue} }
    'boats.engines.parts.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'partId': ParamValue,'mediaId': ParamValue} }
    'boat_equipment.destroy_sail': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue} }
    'boats.sails.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'sailId': ParamValue,'mediaId': ParamValue} }
    'boat_equipment.destroy_rig': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.rig.photos.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'mediaId': ParamValue} }
    'boat_maintenances.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'eventId': ParamValue} }
    'boats.maintenanceTasks.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'taskId': ParamValue} }
    'boat_media.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'mediaId': ParamValue} }
    'boat_safety_equipment.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boats.safetyEquipment.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'safetyId': ParamValue,'mediaId': ParamValue} }
    'boat_generic_equipment.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'itemId': ParamValue} }
    'boats.genericEquipment.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'genericId': ParamValue,'mediaId': ParamValue} }
    'boats.maintenanceSheets.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'sheetId': ParamValue} }
    'boats.incidents.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'incidentId': ParamValue} }
    'boats.incidents.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'incidentId': ParamValue,'mediaId': ParamValue} }
    'boats.equipmentActions.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'actionId': ParamValue} }
    'boats.fuelLogs.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.entries.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue,'entryId': ParamValue} }
    'boats.adminDocuments.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'documentId': ParamValue} }
    'boats.reservations.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.inspections.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.items.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.reservations.inspections.equipmentActions.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue,'actionId': ParamValue} }
    'boats.calendarFeed.revoke': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.externalCalendars.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'calendarId': ParamValue} }
    'boats.reservations.inspections.photos.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue,'mediaId': ParamValue} }
    'boats.reservations.crew.destroy': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'assignmentId': ParamValue} }
    'boats.reservations.contract.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'ports.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.pontoons.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'pontoonId': ParamValue} }
    'ports.mouillages.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'mouillageId': ParamValue} }
    'spots.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'ports.marinaStays.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'marinaStayId': ParamValue} }
    'ports.mooringContracts.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'contractId': ParamValue} }
    'settings.two_factor.cancel': { paramsTuple?: []; params?: {} }
    'settings.two_factor.destroy': { paramsTuple?: []; params?: {} }
    'settings.sessions.destroy_others': { paramsTuple?: []; params?: {} }
    'settings.sessions.destroy_remembered': { paramsTuple?: []; params?: {} }
    'settings.sessions.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.account.leave': { paramsTuple: [ParamValue]; params: {'organizationId': ParamValue} }
    'settings.account.destroy': { paramsTuple?: []; params?: {} }
    'settings.org.destroy': { paramsTuple?: []; params?: {} }
    'settings.billing.module.remove': { paramsTuple?: []; params?: {} }
    'settings.billing.module.enterprise.deactivate': { paramsTuple?: []; params?: {} }
    'settings.billing.onlinePayments.disconnect': { paramsTuple?: []; params?: {} }
    'settings.ai.apiKey.remove': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'settings.api.tokens.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.branding.logo.delete': { paramsTuple?: []; params?: {} }
    'settings.tags.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'diagnostic.reset': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.cart.remove': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'itemId': ParamValue} }
    'organization.members.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'organization.invitations.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'notifications.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'crew.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'crew.certifications.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'memberId': ParamValue,'certId': ParamValue} }
    'crew.unavailabilities.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'unavailabilityId': ParamValue} }
    'reservations.calendarFeed.revoke': { paramsTuple?: []; params?: {} }
    'clients.media.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'mediaId': ParamValue} }
    'clients.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'pricingSeasons.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'push.subscriptions.destroyByEndpoint': { paramsTuple?: []; params?: {} }
    'push.subscriptions.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'purchaseOrders.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'suppliers.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'inventory.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.instrumentSource.destroy': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.instrumentAlertRules.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'ruleId': ParamValue} }
    'boats.instrumentIngestToken.destroy': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'admin.organizations.aiQuotaOverride.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.unsuspend': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.users.deletion.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.impersonation.destroy': { paramsTuple?: []; params?: {} }
    'admin.announcements.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin.featureFlags.overrides.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'flag': ParamValue,'organizationId': ParamValue} }
  }
  PATCH: {
    'boats.portStays.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'stayId': ParamValue} }
    'boats.budget.entries.update': { paramsTuple: [ParamValue,ParamValue]; params: {'id': ParamValue,'entryId': ParamValue} }
    'boats.status.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boat_equipment.update_engine_status': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.update_engine_notes': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.increment_engine_hours': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boat_equipment.update_engine_instrument_key': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'boats.batteries.instrumentKey': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'batteryId': ParamValue} }
    'boats.tanks.instrumentKey': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'tankId': ParamValue} }
    'boats.maintenanceTasks.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'taskId': ParamValue} }
    'boats.navigationLogs.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.close': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.crew.sync': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue} }
    'boats.navigationLogs.entries.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'logId': ParamValue,'entryId': ParamValue} }
    'boats.reservations.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.payment.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.securityDeposit.update': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue} }
    'boats.reservations.inspections.items.set': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'reservationId': ParamValue,'inspectionId': ParamValue} }
    'boats.publicBooking.update': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'boats.calendarFeed.update': { paramsTuple: [ParamValue]; params: {'boatId': ParamValue} }
    'ports.pontoons.updatePosition': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'pontoonId': ParamValue} }
    'ports.mouillages.updatePosition': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'mouillageId': ParamValue} }
    'ports.marinaStays.updateStatus': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'marinaStayId': ParamValue} }
    'ports.mooringContracts.terminate': { paramsTuple: [ParamValue,ParamValue]; params: {'portId': ParamValue,'contractId': ParamValue} }
    'boats.assign': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'settings.billing.invoiceReminders.update': { paramsTuple?: []; params?: {} }
    'diagnostic.steps.toggle': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue} }
    'spareParts.cart.update': { paramsTuple: [ParamValue,ParamValue,ParamValue]; params: {'boatId': ParamValue,'engineId': ParamValue,'itemId': ParamValue} }
    'notifications.markAllAsRead': { paramsTuple?: []; params?: {} }
    'notifications.markAsRead': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'reservations.calendarFeed.update': { paramsTuple?: []; params?: {} }
    'invoices.reminders.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'invoices.payment': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'boats.instrumentDevices.updateTags': { paramsTuple: [ParamValue,ParamValue]; params: {'boatId': ParamValue,'deviceId': ParamValue} }
    'admin.contactMessages.status.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}
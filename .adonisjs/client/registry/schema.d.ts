/* eslint-disable prettier/prettier */
/// <reference path="../manifest.d.ts" />

import type { ExtractBody, ExtractErrorResponse, ExtractQuery, ExtractQueryForGet, ExtractResponse } from '@tuyau/core/types'
import type { InferInput, SimpleError } from '@vinejs/vine/types'

export type ParamValue = string | number | bigint | boolean

export interface Registry {
  'event_stream': {
    methods: ["GET","HEAD"]
    pattern: '/__transmit/events'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
    }
  }
  'subscribe': {
    methods: ["POST"]
    pattern: '/__transmit/subscribe'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
    }
  }
  'unsubscribe': {
    methods: ["POST"]
    pattern: '/__transmit/unsubscribe'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
    }
  }
  'health.show': {
    methods: ["GET","HEAD"]
    pattern: '/up'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/health_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/health_controller').default['show']>>>
    }
  }
  'dashboard': {
    methods: ["GET","HEAD"]
    pattern: '/dashboard'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/home_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/home_controller').default['index']>>>
    }
  }
  'dashboard.layout.update': {
    methods: ["PUT"]
    pattern: '/dashboard/layout'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/dashboard_layout').updateDashboardLayoutValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/dashboard_layout').updateDashboardLayoutValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/dashboard_layout_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/dashboard_layout_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'dashboard.layout.destroy': {
    methods: ["DELETE"]
    pattern: '/dashboard/layout'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/dashboard_layout_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/dashboard_layout_controller').default['destroy']>>>
    }
  }
  'design_system': {
    methods: ["GET","HEAD"]
    pattern: '/design-system'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
    }
  }
  'sitemap': {
    methods: ["GET","HEAD"]
    pattern: '/sitemap.xml'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
    }
  }
  'boats.index': {
    methods: ["GET","HEAD"]
    pattern: '/boats'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['index']>>>
    }
  }
  'boats.create': {
    methods: ["GET","HEAD"]
    pattern: '/boats/new'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['create']>>>
    }
  }
  'boats.store': {
    methods: ["POST"]
    pattern: '/boats'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat').createBoatValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/boat').createBoatValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['show']>>>
    }
  }
  'boats.navigation': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:id/navigation'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: unknown
      errorResponse: unknown
    }
  }
  'boats.maintenanceLog.download': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:id/maintenance-log.pdf'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/maintenance_log_pdf_controller').default['download']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/maintenance_log_pdf_controller').default['download']>>>
    }
  }
  'boats.export.maintenance': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:id/export/maintenance.csv'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_export_controller').default['maintenance']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_export_controller').default['maintenance']>>>
    }
  }
  'boats.export.maintenanceTasks': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:id/export/maintenance-tasks.csv'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_export_controller').default['maintenanceTasks']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_export_controller').default['maintenanceTasks']>>>
    }
  }
  'boats.export.fuelLogs': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:id/export/fuel-logs.csv'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_export_controller').default['fuelLogs']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_export_controller').default['fuelLogs']>>>
    }
  }
  'boats.export.navigationLogs': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:id/export/navigation-logs.csv'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_export_controller').default['navigationLogs']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_export_controller').default['navigationLogs']>>>
    }
  }
  'boats.export.budget': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:id/export/budget.csv'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/budget_validator').budgetYearValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_export_controller').default['budget']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_export_controller').default['budget']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.budget': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:id/budget'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/budget_validator').budgetYearValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/budget_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/budget_controller').default['show']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.portStays.store': {
    methods: ["POST"]
    pattern: '/boats/:id/port-stays'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_port_stay_validator').boatPortStayValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_port_stay_validator').boatPortStayValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_port_stay_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_port_stay_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.portStays.update': {
    methods: ["PATCH"]
    pattern: '/boats/:id/port-stays/:stayId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_port_stay_validator').boatPortStayValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; stayId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_port_stay_validator').boatPortStayValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_port_stay_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_port_stay_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.portStays.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:id/port-stays/:stayId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; stayId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_port_stay_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_port_stay_controller').default['destroy']>>>
    }
  }
  'boats.budget.entries.store': {
    methods: ["POST"]
    pattern: '/boats/:id/budget/entries'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/budget_entry_validator').budgetEntryValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/budget_entry_validator').budgetEntryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_budget_entry_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_budget_entry_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.budget.entries.update': {
    methods: ["PATCH"]
    pattern: '/boats/:id/budget/entries/:entryId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/budget_entry_validator').budgetEntryValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; entryId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/budget_entry_validator').budgetEntryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_budget_entry_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_budget_entry_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.budget.entries.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:id/budget/entries/:entryId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; entryId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_budget_entry_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_budget_entry_controller').default['destroy']>>>
    }
  }
  'boats.edit': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['edit']>>>
    }
  }
  'boats.update': {
    methods: ["PUT"]
    pattern: '/boats/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat').updateBoatValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat').updateBoatValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_trash_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_trash_controller').default['destroy']>>>
    }
  }
  'boats.restore': {
    methods: ["POST"]
    pattern: '/boats/:id/restore'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_trash_controller').default['restore']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_trash_controller').default['restore']>>>
    }
  }
  'boats.forceDestroy': {
    methods: ["DELETE"]
    pattern: '/boats/:id/force'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_trash_controller').default['forceDestroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_trash_controller').default['forceDestroy']>>>
    }
  }
  'boats.status.update': {
    methods: ["PATCH"]
    pattern: '/boats/:id/status'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_status').changeBoatStatusValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_status').changeBoatStatusValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_status_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_status_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.pricing.update': {
    methods: ["PUT"]
    pattern: '/boats/:id/pricing'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_pricing').upsertBoatPricingValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_pricing').upsertBoatPricingValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_pricing_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_pricing_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.owners.store': {
    methods: ["POST"]
    pattern: '/boats/:id/owners'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_owner').attachBoatOwnerValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_owner').attachBoatOwnerValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_owners_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_owners_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.owners.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:id/owners/:userId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; userId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_owners_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_owners_controller').default['destroy']>>>
    }
  }
  'boat_equipment.store_engine': {
    methods: ["POST"]
    pattern: '/boats/:boatId/engines'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment').storeBoatEngineValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment').storeBoatEngineValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['storeEngine']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['storeEngine']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.engines.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/engines/:engineId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['showEngine']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['showEngine']>>>
    }
  }
  'boat_equipment.edit_engine': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/engines/:engineId/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['editEngine']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['editEngine']>>>
    }
  }
  'boat_equipment.update_engine': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/engines/:engineId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment').updateBoatEngineValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment').updateBoatEngineValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['updateEngine']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['updateEngine']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_equipment.update_engine_status': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/engines/:engineId/status'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment').updateEquipmentStatusValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment').updateEquipmentStatusValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['updateEngineStatus']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['updateEngineStatus']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_equipment.update_engine_notes': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/engines/:engineId/notes'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment').updateEquipmentNotesValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment').updateEquipmentNotesValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['updateEngineNotes']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['updateEngineNotes']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_equipment.increment_engine_hours': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/engines/:engineId/hours'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment').incrementEngineHoursValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment').incrementEngineHoursValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['incrementEngineHours']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['incrementEngineHours']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_equipment.update_engine_instrument_key': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/engines/:engineId/instrument-key'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment').updateEngineInstrumentKeyValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment').updateEngineInstrumentKeyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['updateEngineInstrumentKey']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['updateEngineInstrumentKey']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_equipment.destroy_engine': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/engines/:engineId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['destroyEngine']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engines_controller').default['destroyEngine']>>>
    }
  }
  'boats.batteries.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/batteries'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_instrument_equipment').boatBatteryValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_instrument_equipment').boatBatteryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_batteries_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_batteries_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.batteries.update': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/batteries/:batteryId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_instrument_equipment').boatBatteryValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; batteryId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_instrument_equipment').boatBatteryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_batteries_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_batteries_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.batteries.instrumentKey': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/batteries/:batteryId/instrument-key'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_instrument_equipment').batteryInstrumentKeyValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; batteryId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_instrument_equipment').batteryInstrumentKeyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_batteries_controller').default['updateInstrumentKey']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_batteries_controller').default['updateInstrumentKey']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.batteries.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/batteries/:batteryId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; batteryId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_batteries_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_batteries_controller').default['destroy']>>>
    }
  }
  'boats.tanks.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/tanks'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_instrument_equipment').boatTankValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_instrument_equipment').boatTankValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_tanks_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_tanks_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.tanks.update': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/tanks/:tankId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_instrument_equipment').boatTankValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; tankId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_instrument_equipment').boatTankValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_tanks_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_tanks_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.tanks.instrumentKey': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/tanks/:tankId/instrument-key'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_instrument_equipment').tankInstrumentKeyValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; tankId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_instrument_equipment').tankInstrumentKeyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_tanks_controller').default['updateInstrumentKey']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_tanks_controller').default['updateInstrumentKey']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.tanks.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/tanks/:tankId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; tankId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_tanks_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_tanks_controller').default['destroy']>>>
    }
  }
  'boats.instrumentMapping.apply': {
    methods: ["POST"]
    pattern: '/boats/:id/instrument-mapping/apply'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_instrument_equipment').instrumentMappingApplyValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_instrument_equipment').instrumentMappingApplyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_mapping_controller').default['apply']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_mapping_controller').default['apply']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_media.store_engine_document': {
    methods: ["POST"]
    pattern: '/boats/:boatId/engines/:engineId/documents'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatDocumentsValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatDocumentsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['storeEngineDocument']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['storeEngineDocument']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_media.destroy_engine_media': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/engines/:engineId/media/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['destroyEngineMedia']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['destroyEngineMedia']>>>
    }
  }
  'boats.engines.photos.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/engines/:engineId/photos'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.engines.photos.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/engines/:engineId/photos/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
    }
  }
  'boat_engine_parts.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/engines/:engineId/parts'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_engine_part').createEnginePartValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_engine_part').createEnginePartValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.engines.parts.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/engines/:engineId/parts/:partId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; partId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['show']>>>
    }
  }
  'boat_engine_parts.update': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/engines/:engineId/parts/:partId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_engine_part').updateEnginePartValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; partId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_engine_part').updateEnginePartValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_engine_parts.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/engines/:engineId/parts/:partId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; partId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['destroy']>>>
    }
  }
  'boat_engine_parts.store_document': {
    methods: ["POST"]
    pattern: '/boats/:boatId/engines/:engineId/parts/:partId/documents'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatDocumentsValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; partId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatDocumentsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['storeDocument']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['storeDocument']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_engine_parts.destroy_media': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/engines/:engineId/parts/:partId/media/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; partId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['destroyMedia']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['destroyMedia']>>>
    }
  }
  'boat_engine_parts.download_media': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/engines/:engineId/parts/:partId/media/:mediaId/download'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; partId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['downloadMedia']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_parts_controller').default['downloadMedia']>>>
    }
  }
  'boats.engines.parts.photos.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/engines/:engineId/parts/:partId/photos'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; partId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.engines.parts.photos.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/engines/:engineId/parts/:partId/photos/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; partId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
    }
  }
  'boat_media.download_media': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/media/:mediaId/download'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['downloadMedia']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['downloadMedia']>>>
    }
  }
  'boat_media.download_engine_media': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/engines/:engineId/media/:mediaId/download'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['downloadEngineMedia']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['downloadEngineMedia']>>>
    }
  }
  'boat_equipment.store_sail': {
    methods: ["POST"]
    pattern: '/boats/:boatId/sails'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment').storeBoatSailValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment').storeBoatSailValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_sails_controller').default['storeSail']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_sails_controller').default['storeSail']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_equipment.edit_sail': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/sails/:sailId/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; sailId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_sails_controller').default['editSail']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_sails_controller').default['editSail']>>>
    }
  }
  'boats.sails.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/sails/:sailId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; sailId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_sails_controller').default['showSail']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_sails_controller').default['showSail']>>>
    }
  }
  'boat_equipment.update_sail': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/sails/:sailId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment').updateBoatSailValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; sailId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment').updateBoatSailValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_sails_controller').default['updateSail']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_sails_controller').default['updateSail']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_equipment.destroy_sail': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/sails/:sailId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; sailId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_sails_controller').default['destroySail']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_sails_controller').default['destroySail']>>>
    }
  }
  'boats.sails.photos.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/sails/:sailId/photos'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; sailId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.sails.photos.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/sails/:sailId/photos/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; sailId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
    }
  }
  'boat_equipment.edit_rig': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/rig/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_rig_controller').default['editRig']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_rig_controller').default['editRig']>>>
    }
  }
  'boats.rig.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/rig'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_rig_controller').default['showRig']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_rig_controller').default['showRig']>>>
    }
  }
  'boat_equipment.upsert_rig': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/rig'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment').upsertBoatRigValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment').upsertBoatRigValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_rig_controller').default['upsertRig']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_rig_controller').default['upsertRig']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_equipment.destroy_rig': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/rig'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_rig_controller').default['destroyRig']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_rig_controller').default['destroyRig']>>>
    }
  }
  'boats.rig.photos.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/rig/photos'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.rig.photos.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/rig/photos/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
    }
  }
  'boat_maintenances.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/maintenance'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_maintenance').createBoatMaintenanceValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_maintenance').createBoatMaintenanceValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_maintenances_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_maintenances_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_maintenances.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/maintenance/:eventId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; eventId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_maintenances_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_maintenances_controller').default['destroy']>>>
    }
  }
  'boats.maintenanceTasks.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/maintenance-tasks'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_maintenance_task').createBoatMaintenanceTaskValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_maintenance_task').createBoatMaintenanceTaskValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_tasks_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_tasks_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.maintenanceTasks.update': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/maintenance-tasks/:taskId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_maintenance_task').updateBoatMaintenanceTaskValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; taskId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_maintenance_task').updateBoatMaintenanceTaskValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_tasks_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_tasks_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.maintenanceTasks.done': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/maintenance-tasks/:taskId/done'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_maintenance_task').markBoatMaintenanceTaskDoneValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; taskId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_maintenance_task').markBoatMaintenanceTaskDoneValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_tasks_controller').default['markDone']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_tasks_controller').default['markDone']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.maintenanceTasks.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/maintenance-tasks/:taskId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; taskId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_tasks_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_tasks_controller').default['destroy']>>>
    }
  }
  'boat_media.store_photo': {
    methods: ["POST"]
    pattern: '/boats/:boatId/photos'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['storePhoto']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['storePhoto']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_media.store_document': {
    methods: ["POST"]
    pattern: '/boats/:boatId/documents'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatDocumentsValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatDocumentsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['storeDocument']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['storeDocument']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_media.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/media/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['destroy']>>>
    }
  }
  'boat_safety_equipment.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/safety-equipment'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_safety_equipment').createSafetyEquipmentValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_safety_equipment').createSafetyEquipmentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_safety_equipment_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_safety_equipment_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.safetyEquipment.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/safety-equipment/:itemId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; itemId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_safety_equipment_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_safety_equipment_controller').default['show']>>>
    }
  }
  'boat_safety_equipment.update': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/safety-equipment/:itemId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_safety_equipment').updateSafetyEquipmentValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; itemId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_safety_equipment').updateSafetyEquipmentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_safety_equipment_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_safety_equipment_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_safety_equipment.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/safety-equipment/:itemId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; itemId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_safety_equipment_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_safety_equipment_controller').default['destroy']>>>
    }
  }
  'boats.safetyEquipment.photos.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/safety-equipment/:safetyId/photos'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; safetyId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.safetyEquipment.photos.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/safety-equipment/:safetyId/photos/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; safetyId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
    }
  }
  'boat_generic_equipment.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/generic-equipment'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_generic_equipment').createGenericEquipmentValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_generic_equipment').createGenericEquipmentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_generic_equipment_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_generic_equipment_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.genericEquipment.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/generic-equipment/:itemId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; itemId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_generic_equipment_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_generic_equipment_controller').default['show']>>>
    }
  }
  'boat_generic_equipment.update': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/generic-equipment/:itemId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_generic_equipment').updateGenericEquipmentValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; itemId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_generic_equipment').updateGenericEquipmentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_generic_equipment_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_generic_equipment_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boat_generic_equipment.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/generic-equipment/:itemId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; itemId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_generic_equipment_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_generic_equipment_controller').default['destroy']>>>
    }
  }
  'boats.genericEquipment.photos.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/generic-equipment/:genericId/photos'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; genericId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.genericEquipment.photos.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/generic-equipment/:genericId/photos/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; genericId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_media_controller').default['destroy']>>>
    }
  }
  'boats.maintenanceSheets.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/maintenance-sheets'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_maintenance_sheet').createBoatMaintenanceSheetValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_maintenance_sheet').createBoatMaintenanceSheetValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_sheets_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_sheets_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.maintenanceSheets.complete': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/maintenance-sheets/:sheetId/complete'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; sheetId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_sheets_controller').default['complete']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_sheets_controller').default['complete']>>>
    }
  }
  'boats.maintenanceSheets.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/maintenance-sheets/:sheetId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; sheetId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_sheets_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_sheets_controller').default['destroy']>>>
    }
  }
  'boats.maintenanceSheetItems.update': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/maintenance-sheets/:sheetId/items/:itemId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_maintenance_sheet').updateSheetItemValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; sheetId: ParamValue; itemId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_maintenance_sheet').updateSheetItemValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_sheet_items_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_maintenance_sheet_items_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.incidents.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/incidents'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_incident').createBoatIncidentValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_incident').createBoatIncidentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_incidents_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_incidents_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.incidents.update': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/incidents/:incidentId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_incident').updateBoatIncidentValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; incidentId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_incident').updateBoatIncidentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_incidents_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_incidents_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.incidents.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/incidents/:incidentId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; incidentId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_incidents_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_incidents_controller').default['destroy']>>>
    }
  }
  'boats.incidents.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/incidents/:incidentId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; incidentId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_incidents_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_incidents_controller').default['show']>>>
    }
  }
  'boats.incidents.photos.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/incidents/:incidentId/photos'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; incidentId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_incident_media_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_incident_media_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.incidents.photos.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/incidents/:incidentId/photos/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; incidentId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_incident_media_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_incident_media_controller').default['destroy']>>>
    }
  }
  'boats.equipmentActions.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/equipment-actions'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment_action').createBoatEquipmentActionValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment_action').createBoatEquipmentActionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_actions_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_actions_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.equipmentActions.update': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/equipment-actions/:actionId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment_action').updateBoatEquipmentActionValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; actionId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment_action').updateBoatEquipmentActionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_actions_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_actions_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.equipmentActions.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/equipment-actions/:actionId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; actionId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_equipment_actions_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_equipment_actions_controller').default['destroy']>>>
    }
  }
  'boats.simulator': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:id/simulator'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_simulator_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_simulator_controller').default['show']>>>
    }
  }
  'boats.fuelLogs.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/fuel-logs'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_fuel_log').createBoatFuelLogValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_fuel_log').createBoatFuelLogValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_fuel_logs_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_fuel_logs_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.fuelLogs.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/fuel-logs/:logId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; logId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_fuel_logs_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_fuel_logs_controller').default['destroy']>>>
    }
  }
  'boats.navigationLogs.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/navigation-logs'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/navigation_log').createNavigationLogValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/navigation_log').createNavigationLogValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_logs_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_logs_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.navigationLogs.update': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/navigation-logs/:logId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/navigation_log').updateNavigationLogValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; logId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/navigation_log').updateNavigationLogValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_logs_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_logs_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.navigationLogs.close': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/navigation-logs/:logId/close'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/navigation_log').closeNavigationLogValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; logId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/navigation_log').closeNavigationLogValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_logs_controller').default['close']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_logs_controller').default['close']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.navigationLogs.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/navigation-logs/:logId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; logId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_logs_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_logs_controller').default['destroy']>>>
    }
  }
  'boats.navigationLogs.crew.sync': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/navigation-logs/:logId/crew'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/crew').syncNavigationLogCrewValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; logId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/crew').syncNavigationLogCrewValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_log_crew_controller').default['sync']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_log_crew_controller').default['sync']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.navigationLogs.crewRole.download': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/navigation-logs/:logId/crew-role.pdf'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; logId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/crew_role_pdf_controller').default['download']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/crew_role_pdf_controller').default['download']>>>
    }
  }
  'boats.navigationLogs.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/navigation-logs/:logId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; logId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_logs_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_logs_controller').default['show']>>>
    }
  }
  'boats.navigationLogs.entries.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/navigation-logs/:logId/entries'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/navigation_log').createNavigationLogEntryValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; logId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/navigation_log').createNavigationLogEntryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_log_entries_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_log_entries_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.navigationLogs.entries.update': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/navigation-logs/:logId/entries/:entryId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/navigation_log').updateNavigationLogEntryValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; logId: ParamValue; entryId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/navigation_log').updateNavigationLogEntryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_log_entries_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_log_entries_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.navigationLogs.entries.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/navigation-logs/:logId/entries/:entryId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; logId: ParamValue; entryId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_log_entries_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_log_entries_controller').default['destroy']>>>
    }
  }
  'boats.adminDocuments.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/admin-documents'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_document').createBoatDocumentValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_document').createBoatDocumentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_documents_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_documents_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.adminDocuments.update': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/admin-documents/:documentId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_document').updateBoatDocumentValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; documentId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_document').updateBoatDocumentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_documents_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_documents_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.adminDocuments.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/admin-documents/:documentId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; documentId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_documents_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_documents_controller').default['destroy']>>>
    }
  }
  'boats.position.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/position'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat').updateBoatPositionValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat').updateBoatPositionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_position_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_position_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.index': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/reservations'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_reservations_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_reservations_controller').default['index']>>>
    }
  }
  'boats.reservations.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/reservations'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_reservation_validator').createBoatReservationValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_reservation_validator').createBoatReservationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_reservations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_reservations_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.update': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/reservations/:reservationId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_reservation_validator').updateBoatReservationValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_reservation_validator').updateBoatReservationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_reservations_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_reservations_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/reservations/:reservationId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_reservations_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_reservations_controller').default['destroy']>>>
    }
  }
  'boats.reservations.payment.update': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/reservations/:reservationId/payment'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/reservation_payment').recordReservationPaymentValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/reservation_payment').recordReservationPaymentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/reservation_payments_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/reservation_payments_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.securityDeposit.update': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/reservations/:reservationId/security-deposit'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/reservation_payment').settleSecurityDepositValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/reservation_payment').settleSecurityDepositValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/reservation_payments_controller').default['securityDeposit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/reservation_payments_controller').default['securityDeposit']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.inspection.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspection'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['show']>>>
    }
  }
  'boats.reservations.inspections.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_inspection').createBoatInspectionValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_inspection').createBoatInspectionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.inspections.update': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections/:inspectionId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_inspection').updateBoatInspectionValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; inspectionId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_inspection').updateBoatInspectionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.inspections.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections/:inspectionId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; inspectionId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['destroy']>>>
    }
  }
  'boats.reservations.inspections.items.set': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections/:inspectionId/items'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_inspection').setBoatInspectionItemValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; inspectionId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_inspection').setBoatInspectionItemValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['setItem']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['setItem']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.inspections.items.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections/:inspectionId/items'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_inspection').clearBoatInspectionItemValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; inspectionId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_inspection').clearBoatInspectionItemValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['destroyItem']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['destroyItem']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.inspections.equipmentActions.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections/:inspectionId/equipment-actions'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_equipment_action').createBoatEquipmentActionValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; inspectionId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_equipment_action').createBoatEquipmentActionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['storeEquipmentAction']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['storeEquipmentAction']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.inspections.equipmentActions.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections/:inspectionId/equipment-actions/:actionId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; inspectionId: ParamValue; actionId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['destroyEquipmentAction']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_inspections_controller').default['destroyEquipmentAction']>>>
    }
  }
  'boats.reservations.inspections.pdf': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections/:inspectionId/pdf'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; inspectionId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inspection_documents_controller').default['pdf']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inspection_documents_controller').default['pdf']>>>
    }
  }
  'boats.reservations.inspections.sign': {
    methods: ["POST"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections/:inspectionId/sign'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_inspection').signBoatInspectionValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; inspectionId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_inspection').signBoatInspectionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inspection_documents_controller').default['sign']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inspection_documents_controller').default['sign']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.inspections.send': {
    methods: ["POST"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections/:inspectionId/send'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; inspectionId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inspection_documents_controller').default['send']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inspection_documents_controller').default['send']>>>
    }
  }
  'boats.publicBooking.update': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/public-booking'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/public_booking').publicBookingSettingsValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/public_booking').publicBookingSettingsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_public_booking_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_public_booking_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.calendarFeed.regenerate': {
    methods: ["POST"]
    pattern: '/boats/:boatId/calendar-feed'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['regenerateForBoat']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['regenerateForBoat']>>>
    }
  }
  'boats.calendarFeed.update': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/calendar-feed'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['updateForBoat']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['updateForBoat']>>>
    }
  }
  'boats.calendarFeed.revoke': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/calendar-feed'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['revokeForBoat']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['revokeForBoat']>>>
    }
  }
  'boats.externalCalendars.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/external-calendars'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/calendar_sync').addExternalCalendarValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/calendar_sync').addExternalCalendarValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/external_calendars_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/external_calendars_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.externalCalendars.sync': {
    methods: ["POST"]
    pattern: '/boats/:boatId/external-calendars/:calendarId/sync'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; calendarId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/external_calendars_controller').default['sync']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/external_calendars_controller').default['sync']>>>
    }
  }
  'boats.externalCalendars.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/external-calendars/:calendarId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; calendarId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/external_calendars_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/external_calendars_controller').default['destroy']>>>
    }
  }
  'boats.reservations.inspections.photos.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections/:inspectionId/photos'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; inspectionId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatPhotosValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['storeInspectionPhoto']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['storeInspectionPhoto']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.inspections.photos.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/reservations/:reservationId/inspections/:inspectionId/photos/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; inspectionId: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['destroyInspectionMedia']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_media_controller').default['destroyInspectionMedia']>>>
    }
  }
  'boats.reservations.crew.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/reservations/:reservationId/crew'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/reservation_crew_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/reservation_crew_controller').default['show']>>>
    }
  }
  'boats.reservations.crew.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/reservations/:reservationId/crew'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/crew').assignReservationCrewValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/crew').assignReservationCrewValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/reservation_crew_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/reservation_crew_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.crew.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/reservations/:reservationId/crew/:assignmentId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue; assignmentId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/reservation_crew_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/reservation_crew_controller').default['destroy']>>>
    }
  }
  'boats.reservations.crew.pdf': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/reservations/:reservationId/crew/pdf'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/reservation_crew_controller').default['pdf']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/reservation_crew_controller').default['pdf']>>>
    }
  }
  'boats.reservations.contract.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/reservations/:reservationId/contract'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['show']>>>
    }
  }
  'boats.reservations.contract.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/reservations/:reservationId/contract'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['store']>>>
    }
  }
  'boats.reservations.contract.pdf': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/reservations/:reservationId/contract/pdf'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['downloadPdf']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['downloadPdf']>>>
    }
  }
  'boats.reservations.contract.signedDocument': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/reservations/:reservationId/contract/signed-document'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['downloadSignedDocument']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['downloadSignedDocument']>>>
    }
  }
  'boats.reservations.contract.send': {
    methods: ["POST"]
    pattern: '/boats/:boatId/reservations/:reservationId/contract/send'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['send']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['send']>>>
    }
  }
  'boats.reservations.contract.sign': {
    methods: ["POST"]
    pattern: '/boats/:boatId/reservations/:reservationId/contract/sign'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/rental_contract').storeSignedRentalContractValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/rental_contract').storeSignedRentalContractValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['sign']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['sign']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.reservations.contract.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/reservations/:reservationId/contract'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; reservationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/rental_contracts_controller').default['destroy']>>>
    }
  }
  'engines.index': {
    methods: ["GET","HEAD"]
    pattern: '/engines'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/engines_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/engines_controller').default['index']>>>
    }
  }
  'owner.boats.index': {
    methods: ["GET","HEAD"]
    pattern: '/owner/boats'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_owner_portal_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_owner_portal_controller').default['index']>>>
    }
  }
  'owner.boats.show': {
    methods: ["GET","HEAD"]
    pattern: '/owner/boats/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_owner_portal_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_owner_portal_controller').default['show']>>>
    }
  }
  'owner.boats.requests.store': {
    methods: ["POST"]
    pattern: '/owner/boats/:id/requests'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/owner_portal').createOwnerRequestValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/owner_portal').createOwnerRequestValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_owner_portal_controller').default['storeRequest']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_owner_portal_controller').default['storeRequest']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'owner.boats.tasks.approve': {
    methods: ["POST"]
    pattern: '/owner/boats/:id/tasks/:taskId/approve'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; taskId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_owner_portal_controller').default['approve']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_owner_portal_controller').default['approve']>>>
    }
  }
  'owner.boats.tasks.reject': {
    methods: ["POST"]
    pattern: '/owner/boats/:id/tasks/:taskId/reject'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; taskId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_owner_portal_controller').default['reject']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_owner_portal_controller').default['reject']>>>
    }
  }
  'ports.index': {
    methods: ["GET","HEAD"]
    pattern: '/ports'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['index']>>>
    }
  }
  'ports.create': {
    methods: ["GET","HEAD"]
    pattern: '/ports/new'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['create']>>>
    }
  }
  'ports.store': {
    methods: ["POST"]
    pattern: '/ports'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/port').createPortValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/port').createPortValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.show': {
    methods: ["GET","HEAD"]
    pattern: '/ports/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['show']>>>
    }
  }
  'ports.edit': {
    methods: ["GET","HEAD"]
    pattern: '/ports/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['edit']>>>
    }
  }
  'ports.update': {
    methods: ["PUT"]
    pattern: '/ports/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/port').updatePortValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/port').updatePortValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.destroy': {
    methods: ["DELETE"]
    pattern: '/ports/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ports_controller').default['destroy']>>>
    }
  }
  'ports.pontoons.store': {
    methods: ["POST"]
    pattern: '/ports/:portId/pontoons'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/pontoon').createPontoonValidator)>>
      paramsTuple: [ParamValue]
      params: { portId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/pontoon').createPontoonValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/pontoons_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/pontoons_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.pontoons.update': {
    methods: ["PUT"]
    pattern: '/ports/:portId/pontoons/:pontoonId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/pontoon').updatePontoonValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; pontoonId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/pontoon').updatePontoonValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/pontoons_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/pontoons_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.pontoons.destroy': {
    methods: ["DELETE"]
    pattern: '/ports/:portId/pontoons/:pontoonId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; pontoonId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/pontoons_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/pontoons_controller').default['destroy']>>>
    }
  }
  'ports.mouillages.store': {
    methods: ["POST"]
    pattern: '/ports/:portId/mouillages'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/mouillage').createMouillageValidator)>>
      paramsTuple: [ParamValue]
      params: { portId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/mouillage').createMouillageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/mouillages_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/mouillages_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.mouillages.update': {
    methods: ["PUT"]
    pattern: '/ports/:portId/mouillages/:mouillageId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/mouillage').updateMouillageValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; mouillageId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/mouillage').updateMouillageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/mouillages_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/mouillages_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.mouillages.destroy': {
    methods: ["DELETE"]
    pattern: '/ports/:portId/mouillages/:mouillageId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; mouillageId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/mouillages_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/mouillages_controller').default['destroy']>>>
    }
  }
  'ports.pontoons.updatePosition': {
    methods: ["PATCH"]
    pattern: '/ports/:portId/pontoons/:pontoonId/position'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/marina_layout').updatePositionValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; pontoonId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/marina_layout').updatePositionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/pontoons_controller').default['updatePosition']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/pontoons_controller').default['updatePosition']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.mouillages.updatePosition': {
    methods: ["PATCH"]
    pattern: '/ports/:portId/mouillages/:mouillageId/position'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/marina_layout').updatePositionValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; mouillageId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/marina_layout').updatePositionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/mouillages_controller').default['updatePosition']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/mouillages_controller').default['updatePosition']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.pontoons.spots.store': {
    methods: ["POST"]
    pattern: '/ports/:portId/pontoons/:pontoonId/spots'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/spot').createSpotValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; pontoonId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/spot').createSpotValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/spots_controller').default['storeForPontoon']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/spots_controller').default['storeForPontoon']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.mouillages.spots.store': {
    methods: ["POST"]
    pattern: '/ports/:portId/mouillages/:mouillageId/spots'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/spot').createSpotValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; mouillageId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/spot').createSpotValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/spots_controller').default['storeForMouillage']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/spots_controller').default['storeForMouillage']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'spots.update': {
    methods: ["PUT"]
    pattern: '/spots/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/spot').updateSpotValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/spot').updateSpotValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/spots_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/spots_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'spots.destroy': {
    methods: ["DELETE"]
    pattern: '/spots/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/spots_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/spots_controller').default['destroy']>>>
    }
  }
  'ports.marinaStays.store': {
    methods: ["POST"]
    pattern: '/ports/:portId/marina-stays'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/marina').marinaStayValidator)>>
      paramsTuple: [ParamValue]
      params: { portId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/marina').marinaStayValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marina_stays_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marina_stays_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.marinaStays.updateStatus': {
    methods: ["PATCH"]
    pattern: '/ports/:portId/marina-stays/:marinaStayId/status'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/marina').marinaStayStatusValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; marinaStayId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/marina').marinaStayStatusValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marina_stays_controller').default['updateStatus']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marina_stays_controller').default['updateStatus']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.marinaStays.invoice': {
    methods: ["POST"]
    pattern: '/ports/:portId/marina-stays/:marinaStayId/invoice'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; marinaStayId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marina_stays_controller').default['invoice']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marina_stays_controller').default['invoice']>>>
    }
  }
  'ports.marinaStays.destroy': {
    methods: ["DELETE"]
    pattern: '/ports/:portId/marina-stays/:marinaStayId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; marinaStayId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marina_stays_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marina_stays_controller').default['destroy']>>>
    }
  }
  'ports.mooringContracts.store': {
    methods: ["POST"]
    pattern: '/ports/:portId/mooring-contracts'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/marina').mooringContractValidator)>>
      paramsTuple: [ParamValue]
      params: { portId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/marina').mooringContractValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/mooring_contracts_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/mooring_contracts_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ports.mooringContracts.terminate': {
    methods: ["PATCH"]
    pattern: '/ports/:portId/mooring-contracts/:contractId/terminate'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; contractId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/mooring_contracts_controller').default['terminate']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/mooring_contracts_controller').default['terminate']>>>
    }
  }
  'ports.mooringContracts.destroy': {
    methods: ["DELETE"]
    pattern: '/ports/:portId/mooring-contracts/:contractId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { portId: ParamValue; contractId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/mooring_contracts_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/mooring_contracts_controller').default['destroy']>>>
    }
  }
  'boats.assign': {
    methods: ["PATCH"]
    pattern: '/boats/:id/assignment'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/marina_layout').assignBoatValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/marina_layout').assignBoatValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['assign']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boats_controller').default['assign']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'new_account.create': {
    methods: ["GET","HEAD"]
    pattern: '/signup'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['create']>>>
    }
  }
  'signup.store': {
    methods: ["POST"]
    pattern: '/signup'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').signupValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').signupValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/new_account_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'session.create': {
    methods: ["GET","HEAD"]
    pattern: '/login'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/session_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/session_controller').default['create']>>>
    }
  }
  'login.store': {
    methods: ["POST"]
    pattern: '/login'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').loginValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').loginValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/session_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/session_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'login.two_factor.create': {
    methods: ["GET","HEAD"]
    pattern: '/login/2fa'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/two_factor_challenge_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/two_factor_challenge_controller').default['create']>>>
    }
  }
  'login.two_factor.store': {
    methods: ["POST"]
    pattern: '/login/2fa'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/two_factor').twoFactorCodeValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/two_factor').twoFactorCodeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/two_factor_challenge_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/two_factor_challenge_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'sso.redirect': {
    methods: ["GET","HEAD"]
    pattern: '/auth/sso/:provider/redirect'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { provider: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/sso_controller').default['redirect']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/sso_controller').default['redirect']>>>
    }
  }
  'sso.callback': {
    methods: ["GET","HEAD"]
    pattern: '/auth/sso/:provider/callback'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { provider: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/sso_controller').default['callback']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/sso_controller').default['callback']>>>
    }
  }
  'password.forgot': {
    methods: ["GET","HEAD"]
    pattern: '/forgot-password'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['create']>>>
    }
  }
  'password_reset.store': {
    methods: ["POST"]
    pattern: '/forgot-password'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').forgotPasswordValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').forgotPasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'password.reset': {
    methods: ["GET","HEAD"]
    pattern: '/reset-password'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['edit']>>>
    }
  }
  'password_reset.update': {
    methods: ["POST"]
    pattern: '/reset-password'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').resetPasswordValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').resetPasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/password_reset_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'session.destroy': {
    methods: ["POST"]
    pattern: '/logout'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/session_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/session_controller').default['destroy']>>>
    }
  }
  'email_verification.show': {
    methods: ["GET","HEAD"]
    pattern: '/verify-email'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['show']>>>
    }
  }
  'email_verification.resend': {
    methods: ["POST"]
    pattern: '/verify-email/resend'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['resend']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['resend']>>>
    }
  }
  'email_verification.confirm': {
    methods: ["GET","HEAD"]
    pattern: '/verify-email/confirm'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['confirm']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/email_verification_controller').default['confirm']>>>
    }
  }
  'ai.chat': {
    methods: ["POST"]
    pattern: '/ai/chat'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/ai').aiChatValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/ai').aiChatValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ai_controller').default['chat']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ai_controller').default['chat']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'ai.fleetAnalysis': {
    methods: ["POST"]
    pattern: '/ai/fleet-analysis'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ai_controller').default['fleetAnalysis']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ai_controller').default['fleetAnalysis']>>>
    }
  }
  'ai.boatSuggestions': {
    methods: ["POST"]
    pattern: '/ai/boats/:id/suggestions'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ai_controller').default['boatSuggestions']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ai_controller').default['boatSuggestions']>>>
    }
  }
  'ai.engineSuggestions': {
    methods: ["POST"]
    pattern: '/ai/boats/:boatId/engines/:engineId/suggestions'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ai_controller').default['engineSuggestions']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ai_controller').default['engineSuggestions']>>>
    }
  }
  'ai.engineDiagnosis': {
    methods: ["POST"]
    pattern: '/ai/boats/:boatId/engines/:engineId/diagnosis'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/ai').engineDiagnosisValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/ai').engineDiagnosisValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/ai_controller').default['engineDiagnosis']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/ai_controller').default['engineDiagnosis']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'assistant.start': {
    methods: ["POST"]
    pattern: '/assistant/conversations'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/assistant').assistantMessageValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/assistant').assistantMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/assistant_controller').default['start']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/assistant_controller').default['start']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'assistant.message': {
    methods: ["POST"]
    pattern: '/assistant/conversations/:token/messages'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/assistant').assistantMessageValidator)>>
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/assistant').assistantMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/assistant_controller').default['message']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/assistant_controller').default['message']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'assistant.action.confirm': {
    methods: ["POST"]
    pattern: '/assistant/conversations/:token/action/confirm'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/assistant_controller').default['confirmAction']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/assistant_controller').default['confirmAction']>>>
    }
  }
  'assistant.action.dismiss': {
    methods: ["POST"]
    pattern: '/assistant/conversations/:token/action/dismiss'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/assistant_controller').default['dismissAction']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/assistant_controller').default['dismissAction']>>>
    }
  }
  'assistant.archive': {
    methods: ["POST"]
    pattern: '/assistant/conversations/:token/archive'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/assistant_controller').default['archive']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/assistant_controller').default['archive']>>>
    }
  }
  'home': {
    methods: ["GET","HEAD"]
    pattern: '/'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
    }
  }
  'marketing.en.home': {
    methods: ["GET","HEAD"]
    pattern: '/en'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['home']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['home']>>>
    }
  }
  'marketing.en.pricing': {
    methods: ["GET","HEAD"]
    pattern: '/en/pricing'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['pricing']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['pricing']>>>
    }
  }
  'marketing.en.pricing_legacy': {
    methods: ["GET","HEAD"]
    pattern: '/en/tarifs'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
    }
  }
  'marketing.en.maintenance': {
    methods: ["GET","HEAD"]
    pattern: '/en/boat-maintenance-log'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['maintenance']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['maintenance']>>>
    }
  }
  'marketing.en.fleet': {
    methods: ["GET","HEAD"]
    pattern: '/en/boat-fleet-management'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['fleet']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['fleet']>>>
    }
  }
  'marketing.en.aiAssistant': {
    methods: ["GET","HEAD"]
    pattern: '/en/ai-boat-assistant'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['aiAssistant']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['aiAssistant']>>>
    }
  }
  'marketing.en.instruments': {
    methods: ["GET","HEAD"]
    pattern: '/en/connected-boat-instruments'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['instruments']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['instruments']>>>
    }
  }
  'marketing.en.installSignalK': {
    methods: ["GET","HEAD"]
    pattern: '/en/install-signal-k-on-board'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['installSignalK']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['installSignalK']>>>
    }
  }
  'marketing.en.simulator': {
    methods: ["GET","HEAD"]
    pattern: '/en/maintenance-cost-simulator'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['simulator']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['simulator']>>>
    }
  }
  'marketing.en.guide': {
    methods: ["GET","HEAD"]
    pattern: '/en/boat-maintenance-cost'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['guide']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['guide']>>>
    }
  }
  'marketing.en.diagnosisAi': {
    methods: ["GET","HEAD"]
    pattern: '/en/engine-diagnosis-ai'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_diagnosis_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_diagnosis_controller').default['show']>>>
    }
  }
  'marketing.en.partsAi': {
    methods: ["GET","HEAD"]
    pattern: '/en/engine-part-finder-ai'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_part_search_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_part_search_controller').default['show']>>>
    }
  }
  'marketing.en.help': {
    methods: ["GET","HEAD"]
    pattern: '/en/help'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['help']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['help']>>>
    }
  }
  'marketing.en.privacy': {
    methods: ["GET","HEAD"]
    pattern: '/en/privacy'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['privacy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['privacy']>>>
    }
  }
  'marketing.en.terms': {
    methods: ["GET","HEAD"]
    pattern: '/en/terms'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['terms']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['terms']>>>
    }
  }
  'marketing.en.sales_terms': {
    methods: ["GET","HEAD"]
    pattern: '/en/sales-terms'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['salesTerms']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['salesTerms']>>>
    }
  }
  'marketing.en.legal_notice': {
    methods: ["GET","HEAD"]
    pattern: '/en/legal-notice'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['legalNotice']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['legalNotice']>>>
    }
  }
  'marketing.fr.home': {
    methods: ["GET","HEAD"]
    pattern: '/fr'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['home']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['home']>>>
    }
  }
  'marketing.fr.pricing': {
    methods: ["GET","HEAD"]
    pattern: '/fr/tarifs'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['pricing']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['pricing']>>>
    }
  }
  'marketing.fr.maintenance': {
    methods: ["GET","HEAD"]
    pattern: '/fr/carnet-entretien-bateau'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['maintenance']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['maintenance']>>>
    }
  }
  'marketing.fr.fleet': {
    methods: ["GET","HEAD"]
    pattern: '/fr/gestion-flotte-bateaux'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['fleet']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['fleet']>>>
    }
  }
  'marketing.fr.aiAssistant': {
    methods: ["GET","HEAD"]
    pattern: '/fr/assistant-ia-bateau'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['aiAssistant']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['aiAssistant']>>>
    }
  }
  'marketing.fr.instruments': {
    methods: ["GET","HEAD"]
    pattern: '/fr/instruments-bateau-connectes'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['instruments']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['instruments']>>>
    }
  }
  'marketing.fr.installSignalK': {
    methods: ["GET","HEAD"]
    pattern: '/fr/installer-signal-k-a-bord'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['installSignalK']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_features_controller').default['installSignalK']>>>
    }
  }
  'marketing.fr.simulator': {
    methods: ["GET","HEAD"]
    pattern: '/fr/simulateur-cout-entretien'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['simulator']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['simulator']>>>
    }
  }
  'marketing.fr.guide': {
    methods: ["GET","HEAD"]
    pattern: '/fr/cout-entretien-bateau'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['guide']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['guide']>>>
    }
  }
  'marketing.fr.diagnosisAi': {
    methods: ["GET","HEAD"]
    pattern: '/fr/diagnostic-panne-ia'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_diagnosis_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_diagnosis_controller').default['show']>>>
    }
  }
  'marketing.fr.partsAi': {
    methods: ["GET","HEAD"]
    pattern: '/fr/reference-piece-moteur-ia'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_part_search_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_part_search_controller').default['show']>>>
    }
  }
  'marketing.fr.help': {
    methods: ["GET","HEAD"]
    pattern: '/fr/aide'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['help']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['help']>>>
    }
  }
  'marketing.fr.privacy': {
    methods: ["GET","HEAD"]
    pattern: '/fr/confidentialite'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['privacy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['privacy']>>>
    }
  }
  'marketing.fr.terms': {
    methods: ["GET","HEAD"]
    pattern: '/fr/cgu'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['terms']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['terms']>>>
    }
  }
  'marketing.fr.sales_terms': {
    methods: ["GET","HEAD"]
    pattern: '/fr/cgv'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['salesTerms']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['salesTerms']>>>
    }
  }
  'marketing.fr.legal_notice': {
    methods: ["GET","HEAD"]
    pattern: '/fr/mentions-legales'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['legalNotice']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['legalNotice']>>>
    }
  }
  'marketing.en.about': {
    methods: ["GET","HEAD"]
    pattern: '/en/about'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['about']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['about']>>>
    }
  }
  'marketing.fr.about': {
    methods: ["GET","HEAD"]
    pattern: '/fr/a-propos'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['about']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['about']>>>
    }
  }
  'marketing.en.contact': {
    methods: ["GET","HEAD"]
    pattern: '/en/contact'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['contact']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['contact']>>>
    }
  }
  'marketing.fr.contact': {
    methods: ["GET","HEAD"]
    pattern: '/fr/contact'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['contact']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['contact']>>>
    }
  }
  'marketing.contact': {
    methods: ["GET","HEAD"]
    pattern: '/contact'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['contact']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/marketing_controller').default['contact']>>>
    }
  }
  'marketing.contact.store': {
    methods: ["POST"]
    pattern: '/contact'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/contact').contactMessageValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/contact').contactMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/contact_messages_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/contact_messages_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'simulator.session': {
    methods: ["POST"]
    pattern: '/simulator/session'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/simulator').simulatorValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/simulator').simulatorValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_controller').default['saveSession']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_controller').default['saveSession']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'simulator.create_boat': {
    methods: ["POST"]
    pattern: '/boats/from-simulator'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/simulator').simulatorValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/simulator').simulatorValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_controller').default['createBoat']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_controller').default['createBoat']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'simulator.add_boat': {
    methods: ["GET","HEAD"]
    pattern: '/simulator/add-boat'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_controller').default['addBoat']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_controller').default['addBoat']>>>
    }
  }
  'simulator.lead': {
    methods: ["POST"]
    pattern: '/simulator/lead'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/simulator_lead').simulatorLeadValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/simulator_lead').simulatorLeadValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_lead_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_lead_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'simulator.email_signup': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/simulator/signup/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_controller').default['signupFromEmail']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_controller').default['signupFromEmail']>>>
    }
  }
  'simulator.follow_up': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/simulator/confirm/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_follow_up_controller').default['showConfirm']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_follow_up_controller').default['showConfirm']>>>
    }
  }
  'simulator.follow_up.confirm': {
    methods: ["POST"]
    pattern: '/:locale/simulator/confirm/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_follow_up_controller').default['confirm']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_follow_up_controller').default['confirm']>>>
    }
  }
  'simulator.unsubscribe': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/simulator/unsubscribe/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_follow_up_controller').default['showUnsubscribe']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_follow_up_controller').default['showUnsubscribe']>>>
    }
  }
  'simulator.unsubscribe.confirm': {
    methods: ["POST"]
    pattern: '/:locale/simulator/unsubscribe/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_follow_up_controller').default['unsubscribe']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_follow_up_controller').default['unsubscribe']>>>
    }
  }
  'public_diagnosis.start': {
    methods: ["POST"]
    pattern: '/diagnosis-ai/conversations'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/public_diagnosis').publicDiagnosisStartValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/public_diagnosis').publicDiagnosisStartValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_diagnosis_controller').default['start']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_diagnosis_controller').default['start']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'public_diagnosis.message': {
    methods: ["POST"]
    pattern: '/diagnosis-ai/conversations/:token/messages'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/public_diagnosis').publicDiagnosisMessageValidator)>>
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/public_diagnosis').publicDiagnosisMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_diagnosis_controller').default['message']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_diagnosis_controller').default['message']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'public_part_search.start': {
    methods: ["POST"]
    pattern: '/parts-ai/conversations'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/spare_part_chat').publicPartSearchStartValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/spare_part_chat').publicPartSearchStartValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_part_search_controller').default['start']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_part_search_controller').default['start']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'public_part_search.message': {
    methods: ["POST"]
    pattern: '/parts-ai/conversations/:token/messages'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/spare_part_chat').publicPartSearchMessageValidator)>>
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/spare_part_chat').publicPartSearchMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_part_search_controller').default['message']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_part_search_controller').default['message']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'simulator.share.store': {
    methods: ["POST"]
    pattern: '/simulator/share'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/simulator_share').simulatorShareValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/simulator_share').simulatorShareValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_share_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_share_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'simulator.share.show.fr': {
    methods: ["GET","HEAD"]
    pattern: '/simulateur/r/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_share_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_share_controller').default['show']>>>
    }
  }
  'simulator.share.show.en': {
    methods: ["GET","HEAD"]
    pattern: '/simulator/r/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/simulator_share_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/simulator_share_controller').default['show']>>>
    }
  }
  'planning.index': {
    methods: ["GET","HEAD"]
    pattern: '/planning'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/planning_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/planning_controller').default['index']>>>
    }
  }
  'locale.set': {
    methods: ["POST"]
    pattern: '/locale'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['setLocale']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['setLocale']>>>
    }
  }
  'theme.set': {
    methods: ["POST"]
    pattern: '/theme'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['setTheme']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['setTheme']>>>
    }
  }
  'settings.index': {
    methods: ["GET","HEAD"]
    pattern: '/settings'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
    }
  }
  'settings.me': {
    methods: ["GET","HEAD"]
    pattern: '/settings/me'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['me']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['me']>>>
    }
  }
  'settings.two_factor.store': {
    methods: ["POST"]
    pattern: '/settings/two-factor'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['store']>>>
    }
  }
  'settings.two_factor.confirm': {
    methods: ["POST"]
    pattern: '/settings/two-factor/confirm'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/two_factor').twoFactorCodeValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/two_factor').twoFactorCodeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['confirm']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['confirm']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.two_factor.cancel': {
    methods: ["DELETE"]
    pattern: '/settings/two-factor/setup'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['cancel']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['cancel']>>>
    }
  }
  'settings.two_factor.destroy': {
    methods: ["DELETE"]
    pattern: '/settings/two-factor'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/two_factor').disableTwoFactorValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/two_factor').disableTwoFactorValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.two_factor.recovery_codes': {
    methods: ["POST"]
    pattern: '/settings/two-factor/recovery-codes'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/two_factor').twoFactorCodeValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/two_factor').twoFactorCodeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['regenerateRecoveryCodes']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['regenerateRecoveryCodes']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.sessions.destroy_others': {
    methods: ["DELETE"]
    pattern: '/settings/sessions/others'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/user_sessions_controller').default['destroyOthers']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/user_sessions_controller').default['destroyOthers']>>>
    }
  }
  'settings.sessions.destroy_remembered': {
    methods: ["DELETE"]
    pattern: '/settings/sessions/remembered'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/user_sessions_controller').default['destroyRemembered']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/user_sessions_controller').default['destroyRemembered']>>>
    }
  }
  'settings.sessions.notifications': {
    methods: ["PUT"]
    pattern: '/settings/sessions/notifications'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user_session').newLoginNotificationValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user_session').newLoginNotificationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/user_sessions_controller').default['updateNotifications']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/user_sessions_controller').default['updateNotifications']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.sessions.destroy': {
    methods: ["DELETE"]
    pattern: '/settings/sessions/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/user_sessions_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/user_sessions_controller').default['destroy']>>>
    }
  }
  'settings.account.export': {
    methods: ["GET","HEAD"]
    pattern: '/settings/me/export'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/account_controller').default['export']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/account_controller').default['export']>>>
    }
  }
  'settings.account.leave': {
    methods: ["DELETE"]
    pattern: '/settings/me/memberships/:organizationId'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { organizationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/account_controller').default['leave']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/account_controller').default['leave']>>>
    }
  }
  'settings.account.destroy': {
    methods: ["DELETE"]
    pattern: '/settings/me'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/account').deleteAccountValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/account').deleteAccountValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/account_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/account_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.notifications': {
    methods: ["GET","HEAD"]
    pattern: '/settings/notifications'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['notifications']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['notifications']>>>
    }
  }
  'settings.notifications.preferences': {
    methods: ["PUT"]
    pattern: '/settings/notifications/preferences'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/notification_preferences').updateNotificationPreferencesValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/notification_preferences').updateNotificationPreferencesValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/notification_preferences_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/notification_preferences_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.profile.update': {
    methods: ["PUT"]
    pattern: '/settings/profile'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').updateProfileValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').updateProfileValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateProfile']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateProfile']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.password.update': {
    methods: ["PUT"]
    pattern: '/settings/password'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').changePasswordValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').changePasswordValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['changePassword']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['changePassword']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.locale.update': {
    methods: ["PUT"]
    pattern: '/settings/locale'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').updateLocaleValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').updateLocaleValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateLocale']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateLocale']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.theme.update': {
    methods: ["PUT"]
    pattern: '/settings/theme'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').updateThemeValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').updateThemeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateTheme']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateTheme']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'exports.download': {
    methods: ["GET","HEAD"]
    pattern: '/exports/:id/download'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/data_exports_controller').default['download']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/data_exports_controller').default['download']>>>
    }
  }
  'settings.org.destroy': {
    methods: ["DELETE"]
    pattern: '/settings/org'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/account').deleteOrganizationValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/account').deleteOrganizationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization_deletion_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization_deletion_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.org.restore': {
    methods: ["POST"]
    pattern: '/settings/org/restore'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization_deletion_controller').default['cancel']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization_deletion_controller').default['cancel']>>>
    }
  }
  'settings.org.two_factor': {
    methods: ["PUT"]
    pattern: '/settings/org/two-factor'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/two_factor').organizationTwoFactorPolicyValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/two_factor').organizationTwoFactorPolicyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['updateOrganizationPolicy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/two_factor_settings_controller').default['updateOrganizationPolicy']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.org.sso': {
    methods: ["PUT"]
    pattern: '/settings/org/sso'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/sso').organizationSsoSettingsValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/sso').organizationSsoSettingsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/sso_settings_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/sso_settings_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.org': {
    methods: ["GET","HEAD"]
    pattern: '/settings/org'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['org']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['org']>>>
    }
  }
  'settings.members': {
    methods: ["GET","HEAD"]
    pattern: '/settings/members'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['members']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['members']>>>
    }
  }
  'settings.billing': {
    methods: ["GET","HEAD"]
    pattern: '/settings/billing'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['billing']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['billing']>>>
    }
  }
  'settings.billing.checkout': {
    methods: ["POST"]
    pattern: '/settings/billing/checkout'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/billing').checkoutValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/billing').checkoutValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['checkout']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['checkout']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.billing.portal': {
    methods: ["POST"]
    pattern: '/settings/billing/portal'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['portal']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['portal']>>>
    }
  }
  'settings.billing.module.add': {
    methods: ["POST"]
    pattern: '/settings/billing/module'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/billing').moduleActionValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/billing').moduleActionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['addModule']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['addModule']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.billing.module.remove': {
    methods: ["DELETE"]
    pattern: '/settings/billing/module'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/billing').moduleActionValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/billing').moduleActionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['removeModule']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['removeModule']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.billing.module.enterprise.activate': {
    methods: ["POST"]
    pattern: '/settings/billing/module/enterprise'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/billing').moduleActionValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/billing').moduleActionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['activateEnterpriseModule']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['activateEnterpriseModule']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.billing.module.enterprise.deactivate': {
    methods: ["DELETE"]
    pattern: '/settings/billing/module/enterprise'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/billing').moduleActionValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/billing').moduleActionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['deactivateEnterpriseModule']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['deactivateEnterpriseModule']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.billing.addon.set': {
    methods: ["POST"]
    pattern: '/settings/billing/addon'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/billing').addonActionValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/billing').addonActionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['setAddon']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['setAddon']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.billing.onlinePayments.connect': {
    methods: ["POST"]
    pattern: '/settings/billing/online-payments'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/online_payments_controller').default['connect']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/online_payments_controller').default['connect']>>>
    }
  }
  'settings.billing.onlinePayments.refresh': {
    methods: ["GET","HEAD"]
    pattern: '/settings/billing/online-payments/refresh'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/online_payments_controller').default['refresh']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/online_payments_controller').default['refresh']>>>
    }
  }
  'settings.billing.onlinePayments.return': {
    methods: ["GET","HEAD"]
    pattern: '/settings/billing/online-payments/return'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/online_payments_controller').default['return']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/online_payments_controller').default['return']>>>
    }
  }
  'settings.billing.onlinePayments.disconnect': {
    methods: ["DELETE"]
    pattern: '/settings/billing/online-payments'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/online_payments_controller').default['disconnect']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/online_payments_controller').default['disconnect']>>>
    }
  }
  'settings.billing.invoiceReminders.update': {
    methods: ["PATCH"]
    pattern: '/settings/billing/invoice-reminders'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/invoice').updateInvoiceRemindersSettingsValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/invoice').updateInvoiceRemindersSettingsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoice_reminders_controller').default['updateSettings']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoice_reminders_controller').default['updateSettings']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.org.update': {
    methods: ["PUT"]
    pattern: '/settings/org'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').updateOrganizationValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').updateOrganizationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateOrganization']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateOrganization']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.ai': {
    methods: ["GET","HEAD"]
    pattern: '/settings/ai'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['ai']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['ai']>>>
    }
  }
  'settings.ai.update': {
    methods: ["PUT"]
    pattern: '/settings/ai'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').updateAiSettingsValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').updateAiSettingsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateAiSettings']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateAiSettings']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.ai.provider.update': {
    methods: ["PUT"]
    pattern: '/settings/ai/provider'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').updateAiProviderValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/user').updateAiProviderValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateAiProvider']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateAiProvider']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.ai.apiKey.update': {
    methods: ["PUT"]
    pattern: '/settings/ai/api-key/:provider'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/user').updateAiApiKeyValidator)>>
      paramsTuple: [ParamValue]
      params: { provider: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/user').updateAiApiKeyValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateAiApiKey']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateAiApiKey']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.ai.apiKey.remove': {
    methods: ["DELETE"]
    pattern: '/settings/ai/api-key/:provider'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { provider: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['removeAiApiKey']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['removeAiApiKey']>>>
    }
  }
  'settings.auditLog': {
    methods: ["GET","HEAD"]
    pattern: '/settings/audit-log'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/audit_log').auditLogFiltersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/audit_logs_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/audit_logs_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.api': {
    methods: ["GET","HEAD"]
    pattern: '/settings/api'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/api_tokens_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/api_tokens_controller').default['index']>>>
    }
  }
  'settings.api.tokens.store': {
    methods: ["POST"]
    pattern: '/settings/api/tokens'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/api_token').createApiTokenValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/api_token').createApiTokenValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/api_tokens_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/api_tokens_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.api.tokens.destroy': {
    methods: ["DELETE"]
    pattern: '/settings/api/tokens/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/api_tokens_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/api_tokens_controller').default['destroy']>>>
    }
  }
  'settings.branding': {
    methods: ["GET","HEAD"]
    pattern: '/settings/branding'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['branding']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['branding']>>>
    }
  }
  'settings.branding.update': {
    methods: ["PUT"]
    pattern: '/settings/branding'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/branding').updateBrandingValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/branding').updateBrandingValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateBranding']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['updateBranding']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.branding.logo.upload': {
    methods: ["POST"]
    pattern: '/settings/branding/logo'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/branding').uploadLogoValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/branding').uploadLogoValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['uploadLogo']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['uploadLogo']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.branding.logo.delete': {
    methods: ["DELETE"]
    pattern: '/settings/branding/logo'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['deleteLogo']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/settings_controller').default['deleteLogo']>>>
    }
  }
  'settings.billing.accounting.update': {
    methods: ["PUT"]
    pattern: '/settings/billing/accounting'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/export').accountingSettingsValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/export').accountingSettingsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/accounting_settings_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/accounting_settings_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.exports': {
    methods: ["GET","HEAD"]
    pattern: '/settings/exports'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/data_exports_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/data_exports_controller').default['index']>>>
    }
  }
  'settings.import': {
    methods: ["GET","HEAD"]
    pattern: '/settings/import'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_import_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_import_controller').default['show']>>>
    }
  }
  'settings.import.guide': {
    methods: ["GET","HEAD"]
    pattern: '/settings/import/guide'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_import_controller').default['guide']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_import_controller').default['guide']>>>
    }
  }
  'settings.import.preview': {
    methods: ["POST"]
    pattern: '/settings/import/preview'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/csv_import').csvPreviewValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/csv_import').csvPreviewValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_import_controller').default['preview']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_import_controller').default['preview']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.import.confirm': {
    methods: ["POST"]
    pattern: '/settings/import/confirm'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/csv_import').csvConfirmValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/csv_import').csvConfirmValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_import_controller').default['confirm']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_import_controller').default['confirm']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.import.cancel': {
    methods: ["POST"]
    pattern: '/settings/import/cancel'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_import_controller').default['cancel']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_import_controller').default['cancel']>>>
    }
  }
  'settings.tags': {
    methods: ["GET","HEAD"]
    pattern: '/settings/tags'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tags_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tags_controller').default['index']>>>
    }
  }
  'settings.tags.store': {
    methods: ["POST"]
    pattern: '/settings/tags'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/tag').tagValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/tag').tagValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tags_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tags_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.tags.update': {
    methods: ["PUT"]
    pattern: '/settings/tags/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/tag').tagValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/tag').tagValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tags_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tags_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'settings.tags.destroy': {
    methods: ["DELETE"]
    pattern: '/settings/tags/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/tags_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/tags_controller').default['destroy']>>>
    }
  }
  'settings.import.template': {
    methods: ["GET","HEAD"]
    pattern: '/settings/import/template/:type'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { type: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/csv_import_templates_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/csv_import_templates_controller').default['show']>>>
    }
  }
  'maintenance.history': {
    methods: ["GET","HEAD"]
    pattern: '/maintenance/history'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/maintenance_history_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/maintenance_history_controller').default['index']>>>
    }
  }
  'maintenance.history.pdf': {
    methods: ["GET","HEAD"]
    pattern: '/maintenance/history.pdf'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/maintenance_history_pdf_controller').default['download']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/maintenance_history_pdf_controller').default['download']>>>
    }
  }
  'maintenance.history.csv': {
    methods: ["GET","HEAD"]
    pattern: '/maintenance/history.csv'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_exports_controller').default['maintenanceHistory']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_exports_controller').default['maintenanceHistory']>>>
    }
  }
  'diagnostic.index': {
    methods: ["GET","HEAD"]
    pattern: '/diagnostic'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['index']>>>
    }
  }
  'diagnostic.firstContact': {
    methods: ["GET","HEAD"]
    pattern: '/diagnostic/first-contact'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['firstContact']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['firstContact']>>>
    }
  }
  'diagnostic.checklist': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/engines/:engineId/diagnostic'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['checklist']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['checklist']>>>
    }
  }
  'diagnostic.sheet': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/engines/:engineId/diagnostic/sheets/:sheetSlug'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; sheetSlug: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['sheet']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['sheet']>>>
    }
  }
  'diagnostic.steps.toggle': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/engines/:engineId/diagnostic/steps'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_engine_diagnostic').toggleDiagnosticStepValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_engine_diagnostic').toggleDiagnosticStepValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['toggleStep']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['toggleStep']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'diagnostic.reset': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/engines/:engineId/diagnostic/checks'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/boat_engine_diagnostic').resetDiagnosticValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/boat_engine_diagnostic').resetDiagnosticValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['reset']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_diagnostic_controller').default['reset']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'spareParts.index': {
    methods: ["GET","HEAD"]
    pattern: '/spare-parts'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['index']>>>
    }
  }
  'spareParts.identify': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/engines/:engineId/spare-parts'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['identify']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['identify']>>>
    }
  }
  'spareParts.assembly': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/engines/:engineId/spare-parts/assemblies/:assemblySlug'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; assemblySlug: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['assembly']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['assembly']>>>
    }
  }
  'spareParts.chat.show': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/engines/:engineId/spare-parts/chat'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/spare_part_chat_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/spare_part_chat_controller').default['show']>>>
    }
  }
  'spareParts.chat.start': {
    methods: ["POST"]
    pattern: '/boats/:boatId/engines/:engineId/spare-parts/chat/conversations'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/spare_part_chat').sparePartChatMessageValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/spare_part_chat').sparePartChatMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/spare_part_chat_controller').default['start']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/spare_part_chat_controller').default['start']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'spareParts.chat.message': {
    methods: ["POST"]
    pattern: '/boats/:boatId/engines/:engineId/spare-parts/chat/conversations/:token/messages'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/spare_part_chat').sparePartChatMessageValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; token: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/spare_part_chat').sparePartChatMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/spare_part_chat_controller').default['message']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/spare_part_chat_controller').default['message']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'spareParts.cart.add': {
    methods: ["POST"]
    pattern: '/boats/:boatId/engines/:engineId/spare-parts/cart'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/spare_parts').addRepairCartItemValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/spare_parts').addRepairCartItemValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['addCartItem']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['addCartItem']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'spareParts.cart.update': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/engines/:engineId/spare-parts/cart/:itemId'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/spare_parts').updateRepairCartItemValidator)>>
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; itemId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/spare_parts').updateRepairCartItemValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['updateCartItem']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['updateCartItem']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'spareParts.cart.remove': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/engines/:engineId/spare-parts/cart/:itemId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue; itemId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['removeCartItem']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['removeCartItem']>>>
    }
  }
  'spareParts.cart.export': {
    methods: ["GET","HEAD"]
    pattern: '/boats/:boatId/engines/:engineId/spare-parts/cart/export'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; engineId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['exportCart']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_engine_spare_parts_controller').default['exportCart']>>>
    }
  }
  'organization.members.index': {
    methods: ["GET","HEAD"]
    pattern: '/organization/members'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization_members_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization_members_controller').default['index']>>>
    }
  }
  'organization.members.update': {
    methods: ["PUT"]
    pattern: '/organization/members/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/organization_member').updateMemberRoleValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/organization_member').updateMemberRoleValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization_members_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization_members_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'organization.members.destroy': {
    methods: ["DELETE"]
    pattern: '/organization/members/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization_members_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization_members_controller').default['destroy']>>>
    }
  }
  'organization.invitations.store': {
    methods: ["POST"]
    pattern: '/organization/invitations'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/organization_member').inviteMemberValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/organization_member').inviteMemberValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'organization.invitations.destroy': {
    methods: ["DELETE"]
    pattern: '/organization/invitations/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['destroy']>>>
    }
  }
  'invitations.show': {
    methods: ["GET","HEAD"]
    pattern: '/invitations/accept'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['show']>>>
    }
  }
  'invitations.accept': {
    methods: ["POST"]
    pattern: '/invitations/accept'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/organization_member').acceptInvitationValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/organization_member').acceptInvitationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['accept']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['accept']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'invitations.register': {
    methods: ["POST"]
    pattern: '/invitations/register'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/organization_member').registerFromInvitationValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/organization_member').registerFromInvitationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['register']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['register']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'invitations.decline': {
    methods: ["POST"]
    pattern: '/invitations/decline'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/organization_member').declineInvitationValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/organization_member').declineInvitationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['decline']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/organization_invitations_controller').default['decline']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'webhooks.stripe': {
    methods: ["POST"]
    pattern: '/webhooks/stripe'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['webhook']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['webhook']>>>
    }
  }
  'webhooks.stripe.connect': {
    methods: ["POST"]
    pattern: '/webhooks/stripe/connect'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['connectWebhook']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_controller').default['connectWebhook']>>>
    }
  }
  'mail_previews.index': {
    methods: ["GET","HEAD"]
    pattern: '/dev/mails'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/dev/mail_previews_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/dev/mail_previews_controller').default['index']>>>
    }
  }
  'mail_previews.show': {
    methods: ["GET","HEAD"]
    pattern: '/dev/mails/:name'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { name: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/dev/mail_previews_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/dev/mail_previews_controller').default['show']>>>
    }
  }
  'pdf_previews.index': {
    methods: ["GET","HEAD"]
    pattern: '/dev/pdfs'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/dev/pdf_previews_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/dev/pdf_previews_controller').default['index']>>>
    }
  }
  'pdf_previews.show': {
    methods: ["GET","HEAD"]
    pattern: '/dev/pdfs/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/dev/pdf_previews_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/dev/pdf_previews_controller').default['show']>>>
    }
  }
  'signalk_probe.show': {
    methods: ["GET","HEAD"]
    pattern: '/dev/signalk-probe'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/dev/signalk_probe_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/dev/signalk_probe_controller').default['show']>>>
    }
  }
  'demo.login': {
    methods: ["POST"]
    pattern: '/demo'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/demo_controller').default['login']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/demo_controller').default['login']>>>
    }
  }
  'notifications.index': {
    methods: ["GET","HEAD"]
    pattern: '/notifications'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/notification').notificationPageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'notifications.markAllAsRead': {
    methods: ["PATCH"]
    pattern: '/notifications/read-all'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['markAllAsRead']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['markAllAsRead']>>>
    }
  }
  'notifications.markAsRead': {
    methods: ["PATCH"]
    pattern: '/notifications/:id/read'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['markAsRead']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['markAsRead']>>>
    }
  }
  'notifications.destroy': {
    methods: ["DELETE"]
    pattern: '/notifications/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/notifications_controller').default['destroy']>>>
    }
  }
  'notifications.unsubscribe': {
    methods: ["GET","HEAD"]
    pattern: '/notifications/unsubscribe/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/notification_preferences_controller').default['confirmUnsubscribe']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/notification_preferences_controller').default['confirmUnsubscribe']>>>
    }
  }
  'notifications.unsubscribe.confirm': {
    methods: ["POST"]
    pattern: '/notifications/unsubscribe/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/notification_preferences_controller').default['unsubscribe']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/notification_preferences_controller').default['unsubscribe']>>>
    }
  }
  'emails.lifecycle.unsubscribe': {
    methods: ["GET","HEAD"]
    pattern: '/emails/lifecycle/unsubscribe/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/lifecycle_unsubscribe_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/lifecycle_unsubscribe_controller').default['show']>>>
    }
  }
  'emails.lifecycle.unsubscribe.confirm': {
    methods: ["POST"]
    pattern: '/emails/lifecycle/unsubscribe/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/lifecycle_unsubscribe_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/lifecycle_unsubscribe_controller').default['store']>>>
    }
  }
  'crew.index': {
    methods: ["GET","HEAD"]
    pattern: '/crew'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/crew_members_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/crew_members_controller').default['index']>>>
    }
  }
  'crew.store': {
    methods: ["POST"]
    pattern: '/crew'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/crew').createCrewMemberValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/crew').createCrewMemberValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/crew_members_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/crew_members_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'crew.show': {
    methods: ["GET","HEAD"]
    pattern: '/crew/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/crew_members_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/crew_members_controller').default['show']>>>
    }
  }
  'crew.update': {
    methods: ["PUT"]
    pattern: '/crew/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/crew').updateCrewMemberValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/crew').updateCrewMemberValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/crew_members_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/crew_members_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'crew.destroy': {
    methods: ["DELETE"]
    pattern: '/crew/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/crew_members_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/crew_members_controller').default['destroy']>>>
    }
  }
  'crew.certifications.store': {
    methods: ["POST"]
    pattern: '/crew/:memberId/certifications'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/crew').createCrewCertificationValidator)>>
      paramsTuple: [ParamValue]
      params: { memberId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/crew').createCrewCertificationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/crew_certifications_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/crew_certifications_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'crew.certifications.destroy': {
    methods: ["DELETE"]
    pattern: '/crew/:memberId/certifications/:certId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { memberId: ParamValue; certId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/crew_certifications_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/crew_certifications_controller').default['destroy']>>>
    }
  }
  'crew.planning.index': {
    methods: ["GET","HEAD"]
    pattern: '/crew/planning'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/crew').crewPlanningQueryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/crew_planning_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/crew_planning_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'crew.unavailabilities.store': {
    methods: ["POST"]
    pattern: '/crew/:id/unavailabilities'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/crew').createCrewUnavailabilityValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/crew').createCrewUnavailabilityValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/crew_planning_controller').default['storeUnavailability']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/crew_planning_controller').default['storeUnavailability']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'crew.unavailabilities.destroy': {
    methods: ["DELETE"]
    pattern: '/crew/:id/unavailabilities/:unavailabilityId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; unavailabilityId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/crew_planning_controller').default['destroyUnavailability']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/crew_planning_controller').default['destroyUnavailability']>>>
    }
  }
  'navigation.logbook': {
    methods: ["GET","HEAD"]
    pattern: '/navigation/logbook'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_controller').default['logbook']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_controller').default['logbook']>>>
    }
  }
  'navigation.fuel': {
    methods: ["GET","HEAD"]
    pattern: '/navigation/fuel'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_controller').default['fuel']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_controller').default['fuel']>>>
    }
  }
  'navigation.incidents': {
    methods: ["GET","HEAD"]
    pattern: '/navigation/incidents'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/navigation_controller').default['incidents']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/navigation_controller').default['incidents']>>>
    }
  }
  'calendar.feed': {
    methods: ["GET","HEAD"]
    pattern: '/calendar/:file'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { file: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['show']>>>
    }
  }
  'book.fleet': {
    methods: ["GET","HEAD"]
    pattern: '/book/:orgSlug'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { orgSlug: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_bookings_controller').default['fleet']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_bookings_controller').default['fleet']>>>
    }
  }
  'book.show': {
    methods: ["GET","HEAD"]
    pattern: '/book/:orgSlug/:boatSlug'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { orgSlug: ParamValue; boatSlug: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_bookings_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_bookings_controller').default['show']>>>
    }
  }
  'book.request': {
    methods: ["POST"]
    pattern: '/book/:orgSlug/:boatSlug/request'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/public_booking').publicBookingRequestValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { orgSlug: ParamValue; boatSlug: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/public_booking').publicBookingRequestValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/public_bookings_controller').default['request']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/public_bookings_controller').default['request']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'reservations.index': {
    methods: ["GET","HEAD"]
    pattern: '/reservations'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/reservations_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/reservations_controller').default['index']>>>
    }
  }
  'reservations.export': {
    methods: ["GET","HEAD"]
    pattern: '/reservations/export.csv'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/export').reservationExportValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_exports_controller').default['reservations']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_exports_controller').default['reservations']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'reservations.calendarFeed.regenerate': {
    methods: ["POST"]
    pattern: '/reservations/calendar-feed'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['regenerateForFleet']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['regenerateForFleet']>>>
    }
  }
  'reservations.calendarFeed.update': {
    methods: ["PATCH"]
    pattern: '/reservations/calendar-feed'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['updateForFleet']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['updateForFleet']>>>
    }
  }
  'reservations.calendarFeed.revoke': {
    methods: ["DELETE"]
    pattern: '/reservations/calendar-feed'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['revokeForFleet']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/calendar_feeds_controller').default['revokeForFleet']>>>
    }
  }
  'clients.index': {
    methods: ["GET","HEAD"]
    pattern: '/clients'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['index']>>>
    }
  }
  'clients.exportCsv': {
    methods: ["GET","HEAD"]
    pattern: '/clients/export.csv'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/export').clientExportValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_exports_controller').default['clients']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_exports_controller').default['clients']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'clients.show': {
    methods: ["GET","HEAD"]
    pattern: '/clients/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['show']>>>
    }
  }
  'clients.export': {
    methods: ["GET","HEAD"]
    pattern: '/clients/:id/export'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['exportData']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['exportData']>>>
    }
  }
  'clients.documents.store': {
    methods: ["POST"]
    pattern: '/clients/:id/documents'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/media').storeBoatDocumentsValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/media').storeBoatDocumentsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/client_media_controller').default['storeDocument']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/client_media_controller').default['storeDocument']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'clients.media.destroy': {
    methods: ["DELETE"]
    pattern: '/clients/:id/media/:mediaId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/client_media_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/client_media_controller').default['destroy']>>>
    }
  }
  'clients.media.download': {
    methods: ["GET","HEAD"]
    pattern: '/clients/:id/media/:mediaId/download'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { id: ParamValue; mediaId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/client_media_controller').default['downloadMedia']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/client_media_controller').default['downloadMedia']>>>
    }
  }
  'clients.store': {
    methods: ["POST"]
    pattern: '/clients'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/client').createClientValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/client').createClientValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'clients.update': {
    methods: ["PUT"]
    pattern: '/clients/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/client').updateClientValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/client').updateClientValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'clients.destroy': {
    methods: ["DELETE"]
    pattern: '/clients/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['destroy']>>>
    }
  }
  'clients.anonymize': {
    methods: ["POST"]
    pattern: '/clients/:id/anonymize'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['anonymize']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/clients_controller').default['anonymize']>>>
    }
  }
  'pricingSeasons.index': {
    methods: ["GET","HEAD"]
    pattern: '/pricing/seasons'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/pricing_seasons_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/pricing_seasons_controller').default['index']>>>
    }
  }
  'pricingSeasons.store': {
    methods: ["POST"]
    pattern: '/pricing/seasons'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/pricing_season').createPricingSeasonValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/pricing_season').createPricingSeasonValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/pricing_seasons_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/pricing_seasons_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'pricingSeasons.update': {
    methods: ["PUT"]
    pattern: '/pricing/seasons/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/pricing_season').updatePricingSeasonValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/pricing_season').updatePricingSeasonValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/pricing_seasons_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/pricing_seasons_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'pricingSeasons.destroy': {
    methods: ["DELETE"]
    pattern: '/pricing/seasons/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/pricing_seasons_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/pricing_seasons_controller').default['destroy']>>>
    }
  }
  'invoices.index': {
    methods: ["GET","HEAD"]
    pattern: '/invoices'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['index']>>>
    }
  }
  'invoices.export': {
    methods: ["GET","HEAD"]
    pattern: '/invoices/export.csv'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/export').invoiceExportValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_exports_controller').default['invoices']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_exports_controller').default['invoices']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'invoices.export.fec': {
    methods: ["GET","HEAD"]
    pattern: '/invoices/export/fec'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/export').fecExportValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_exports_controller').default['fec']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_exports_controller').default['fec']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'invoices.show': {
    methods: ["GET","HEAD"]
    pattern: '/invoices/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['show']>>>
    }
  }
  'invoices.pdf': {
    methods: ["GET","HEAD"]
    pattern: '/invoices/:id/pdf'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['downloadPdf']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['downloadPdf']>>>
    }
  }
  'invoices.create': {
    methods: ["GET","HEAD"]
    pattern: '/invoices/new'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['create']>>>
    }
  }
  'invoices.store': {
    methods: ["POST"]
    pattern: '/invoices'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/invoice').createInvoiceValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/invoice').createInvoiceValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'invoices.fromReservation': {
    methods: ["POST"]
    pattern: '/invoices/from-reservation/:reservationId'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { reservationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['createFromReservation']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['createFromReservation']>>>
    }
  }
  'invoices.edit': {
    methods: ["GET","HEAD"]
    pattern: '/invoices/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['edit']>>>
    }
  }
  'invoices.send': {
    methods: ["POST"]
    pattern: '/invoices/:id/send'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['send']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['send']>>>
    }
  }
  'invoices.convert': {
    methods: ["POST"]
    pattern: '/invoices/:id/convert'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['convert']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['convert']>>>
    }
  }
  'invoices.pay': {
    methods: ["POST"]
    pattern: '/invoices/:id/pay'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['markPaid']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['markPaid']>>>
    }
  }
  'invoices.markSent': {
    methods: ["POST"]
    pattern: '/invoices/:id/mark-sent'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['markSent']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['markSent']>>>
    }
  }
  'invoices.paymentLink': {
    methods: ["POST"]
    pattern: '/invoices/:id/payment-link'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['createPaymentLink']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['createPaymentLink']>>>
    }
  }
  'invoices.creditNotes.create': {
    methods: ["GET","HEAD"]
    pattern: '/invoices/:id/credit-note'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/credit_notes_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/credit_notes_controller').default['create']>>>
    }
  }
  'invoices.creditNotes.store': {
    methods: ["POST"]
    pattern: '/invoices/:id/credit-notes'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/invoice').createCreditNoteValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/invoice').createCreditNoteValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/credit_notes_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/credit_notes_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'invoices.reminders.store': {
    methods: ["POST"]
    pattern: '/invoices/:id/reminders'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoice_reminders_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoice_reminders_controller').default['store']>>>
    }
  }
  'invoices.reminders.update': {
    methods: ["PATCH"]
    pattern: '/invoices/:id/reminders'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/invoice').updateInvoiceRemindersValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/invoice').updateInvoiceRemindersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoice_reminders_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoice_reminders_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'invoices.payment': {
    methods: ["PATCH"]
    pattern: '/invoices/:id/payment'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/invoice').updateInvoicePaymentValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/invoice').updateInvoicePaymentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['updatePayment']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['updatePayment']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'invoices.update': {
    methods: ["PUT"]
    pattern: '/invoices/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/invoice').updateInvoiceValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/invoice').updateInvoiceValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'invoices.destroy': {
    methods: ["DELETE"]
    pattern: '/invoices/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoices_controller').default['destroy']>>>
    }
  }
  'invoices.pay.public.show': {
    methods: ["GET","HEAD"]
    pattern: '/pay/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoice_payment_links_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoice_payment_links_controller').default['show']>>>
    }
  }
  'invoices.pay.public.checkout': {
    methods: ["POST"]
    pattern: '/pay/:token/checkout'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/invoice_payment_links_controller').default['checkout']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/invoice_payment_links_controller').default['checkout']>>>
    }
  }
  'push.subscriptions.store': {
    methods: ["POST"]
    pattern: '/push/subscriptions'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/push_subscription_validator').subscribePushValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/push_subscription_validator').subscribePushValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/push_subscriptions_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/push_subscriptions_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'push.subscriptions.destroyByEndpoint': {
    methods: ["DELETE"]
    pattern: '/push/subscriptions'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/push_subscription_validator').unsubscribePushValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/push_subscription_validator').unsubscribePushValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/push_subscriptions_controller').default['destroyByEndpoint']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/push_subscriptions_controller').default['destroyByEndpoint']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'push.subscriptions.destroy': {
    methods: ["DELETE"]
    pattern: '/push/subscriptions/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/push_subscriptions_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/push_subscriptions_controller').default['destroy']>>>
    }
  }
  'pwa.manifest': {
    methods: ["GET","HEAD"]
    pattern: '/site.webmanifest'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/pwa_manifest_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/pwa_manifest_controller').default['show']>>>
    }
  }
  'reports.index': {
    methods: ["GET","HEAD"]
    pattern: '/reports'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/reports_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/reports_controller').default['index']>>>
    }
  }
  'reports.export': {
    methods: ["GET","HEAD"]
    pattern: '/reports/export.csv'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/reports_controller').default['export']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/reports_controller').default['export']>>>
    }
  }
  'reports.digest.unsubscribe': {
    methods: ["GET","HEAD"]
    pattern: '/reports/digest/unsubscribe/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_digest_unsubscribe_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_digest_unsubscribe_controller').default['show']>>>
    }
  }
  'reports.digest.unsubscribe.confirm': {
    methods: ["POST"]
    pattern: '/reports/digest/unsubscribe/:token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { token: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/fleet_digest_unsubscribe_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/fleet_digest_unsubscribe_controller').default['store']>>>
    }
  }
  'inventory.index': {
    methods: ["GET","HEAD"]
    pattern: '/inventory'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/inventory').inventoryQueryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'inventory.importEngineParts': {
    methods: ["POST"]
    pattern: '/inventory/import-engine-parts'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['importEngineParts']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['importEngineParts']>>>
    }
  }
  'purchaseOrders.index': {
    methods: ["GET","HEAD"]
    pattern: '/inventory/orders'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['index']>>>
    }
  }
  'purchaseOrders.store': {
    methods: ["POST"]
    pattern: '/inventory/orders'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/inventory').purchaseOrderValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/inventory').purchaseOrderValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'purchaseOrders.reorder': {
    methods: ["POST"]
    pattern: '/inventory/orders/reorder'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/inventory').reorderValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/inventory').reorderValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['reorder']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['reorder']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'purchaseOrders.update': {
    methods: ["PUT"]
    pattern: '/inventory/orders/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/inventory').purchaseOrderValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/inventory').purchaseOrderValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'purchaseOrders.send': {
    methods: ["POST"]
    pattern: '/inventory/orders/:id/send'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['send']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['send']>>>
    }
  }
  'purchaseOrders.receive': {
    methods: ["POST"]
    pattern: '/inventory/orders/:id/receive'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['receive']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['receive']>>>
    }
  }
  'purchaseOrders.cancel': {
    methods: ["POST"]
    pattern: '/inventory/orders/:id/cancel'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['cancel']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['cancel']>>>
    }
  }
  'purchaseOrders.destroy': {
    methods: ["DELETE"]
    pattern: '/inventory/orders/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/purchase_orders_controller').default['destroy']>>>
    }
  }
  'suppliers.store': {
    methods: ["POST"]
    pattern: '/inventory/suppliers'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/inventory').supplierValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/inventory').supplierValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'suppliers.update': {
    methods: ["PUT"]
    pattern: '/inventory/suppliers/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/inventory').supplierValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/inventory').supplierValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'suppliers.destroy': {
    methods: ["DELETE"]
    pattern: '/inventory/suppliers/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/suppliers_controller').default['destroy']>>>
    }
  }
  'inventory.store': {
    methods: ["POST"]
    pattern: '/inventory'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['store']>>>
    }
  }
  'inventory.show': {
    methods: ["GET","HEAD"]
    pattern: '/inventory/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['show']>>>
    }
  }
  'inventory.update': {
    methods: ["PUT"]
    pattern: '/inventory/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['update']>>>
    }
  }
  'inventory.destroy': {
    methods: ["DELETE"]
    pattern: '/inventory/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['destroy']>>>
    }
  }
  'inventory.adjust': {
    methods: ["POST"]
    pattern: '/inventory/:id/adjust'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/inventory').inventoryAdjustmentValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/inventory').inventoryAdjustmentValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['adjust']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/inventory_controller').default['adjust']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.instrumentSource.upsert': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/instrument-source'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/instruments').upsertInstrumentSourceValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/instruments').upsertInstrumentSourceValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_sources_controller').default['upsert']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_sources_controller').default['upsert']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.instrumentSource.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/instrument-source'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_sources_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_sources_controller').default['destroy']>>>
    }
  }
  'boats.instrumentAlertRules.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/instrument-alert-rules'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_alert_rules_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_alert_rules_controller').default['store']>>>
    }
  }
  'boats.instrumentAlertRules.update': {
    methods: ["PUT"]
    pattern: '/boats/:boatId/instrument-alert-rules/:ruleId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; ruleId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_alert_rules_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_alert_rules_controller').default['update']>>>
    }
  }
  'boats.instrumentAlertRules.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/instrument-alert-rules/:ruleId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; ruleId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_alert_rules_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_alert_rules_controller').default['destroy']>>>
    }
  }
  'boats.instrumentIngestToken.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/instrument-source/ingest-token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_ingest_tokens_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_ingest_tokens_controller').default['store']>>>
    }
  }
  'boats.instrumentIngestToken.destroy': {
    methods: ["DELETE"]
    pattern: '/boats/:boatId/instrument-source/ingest-token'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_ingest_tokens_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_ingest_tokens_controller').default['destroy']>>>
    }
  }
  'boats.instrumentPairing.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/instrument-source/pairing'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/instruments').attachInstrumentPairingValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/instruments').attachInstrumentPairingValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_pairings_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_pairings_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.instrumentDevices.updateTags': {
    methods: ["PATCH"]
    pattern: '/boats/:boatId/instrument-devices/:deviceId/tags'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/instruments').instrumentDeviceTagsValidator)>>
      paramsTuple: [ParamValue, ParamValue]
      params: { boatId: ParamValue; deviceId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/instruments').instrumentDeviceTagsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_devices_controller').default['updateTags']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_devices_controller').default['updateTags']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'boats.telemetry.store': {
    methods: ["POST"]
    pattern: '/boats/:boatId/telemetry'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/instruments').ingestTelemetryValidator)>>
      paramsTuple: [ParamValue]
      params: { boatId: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/instruments').ingestTelemetryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/boat_telemetry_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/boat_telemetry_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'install.signalkPlugin': {
    methods: ["GET","HEAD"]
    pattern: '/install/signalk-plugin.sh'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/install_scripts_controller').default['signalkPlugin']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/install_scripts_controller').default['signalkPlugin']>>>
    }
  }
  'admin.dashboard': {
    methods: ["GET","HEAD"]
    pattern: '/admin'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_dashboard_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_dashboard_controller').default['index']>>>
    }
  }
  'admin.organizations.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/organizations'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['index']>>>
    }
  }
  'admin.organizations.create': {
    methods: ["GET","HEAD"]
    pattern: '/admin/organizations/create'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['create']>>>
    }
  }
  'admin.organizations.store': {
    methods: ["POST"]
    pattern: '/admin/organizations'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_organization').adminOrganizationCreateValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_organization').adminOrganizationCreateValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.ownerInvitation.store': {
    methods: ["POST"]
    pattern: '/admin/organizations/:id/owner-invitation'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_organization').adminOwnerInvitationValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_organization').adminOwnerInvitationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['inviteOwner']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['inviteOwner']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.show': {
    methods: ["GET","HEAD"]
    pattern: '/admin/organizations/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['show']>>>
    }
  }
  'admin.organizations.ownership.transfer': {
    methods: ["POST"]
    pattern: '/admin/organizations/:id/ownership'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_organization').adminOwnershipTransferValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_organization').adminOwnershipTransferValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['transferOwnership']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['transferOwnership']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.aiQuotaOverride.update': {
    methods: ["PUT"]
    pattern: '/admin/organizations/:id/ai-quota-override'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_organization').adminAiQuotaOverrideValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_organization').adminAiQuotaOverrideValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['setAiQuotaOverride']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['setAiQuotaOverride']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.aiQuotaOverride.destroy': {
    methods: ["DELETE"]
    pattern: '/admin/organizations/:id/ai-quota-override'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['removeAiQuotaOverride']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organizations_controller').default['removeAiQuotaOverride']>>>
    }
  }
  'admin.organizations.subscription.offer': {
    methods: ["POST"]
    pattern: '/admin/organizations/:id/subscription'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_organization').adminSubscriptionOfferValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_organization').adminSubscriptionOfferValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organization_subscriptions_controller').default['offer']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organization_subscriptions_controller').default['offer']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.subscription.plan': {
    methods: ["PUT"]
    pattern: '/admin/organizations/:id/subscription/plan'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_organization').adminPlanChangeValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_organization').adminPlanChangeValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organization_subscriptions_controller').default['changePlan']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organization_subscriptions_controller').default['changePlan']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.subscription.freePeriod': {
    methods: ["POST"]
    pattern: '/admin/organizations/:id/subscription/free-period'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_organization').adminFreePeriodValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_organization').adminFreePeriodValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organization_subscriptions_controller').default['grantFreePeriod']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organization_subscriptions_controller').default['grantFreePeriod']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.organizations.grantedModule.update': {
    methods: ["PUT"]
    pattern: '/admin/organizations/:id/granted-module'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_organization').adminGrantedModuleValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_organization').adminGrantedModuleValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_organization_subscriptions_controller').default['setGrantedModule']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_organization_subscriptions_controller').default['setGrantedModule']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.users.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/users'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['index']>>>
    }
  }
  'admin.users.show': {
    methods: ["GET","HEAD"]
    pattern: '/admin/users/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['show']>>>
    }
  }
  'admin.users.revokeAccess': {
    methods: ["POST"]
    pattern: '/admin/users/:id/revoke-access'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['revokeAccess']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['revokeAccess']>>>
    }
  }
  'admin.users.verificationEmail': {
    methods: ["POST"]
    pattern: '/admin/users/:id/verification-email'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['sendVerificationEmail']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['sendVerificationEmail']>>>
    }
  }
  'admin.users.passwordReset': {
    methods: ["POST"]
    pattern: '/admin/users/:id/password-reset'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['sendPasswordReset']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['sendPasswordReset']>>>
    }
  }
  'admin.users.suspend': {
    methods: ["POST"]
    pattern: '/admin/users/:id/suspension'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['suspend']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['suspend']>>>
    }
  }
  'admin.users.unsuspend': {
    methods: ["DELETE"]
    pattern: '/admin/users/:id/suspension'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['unsuspend']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['unsuspend']>>>
    }
  }
  'admin.users.deletion.store': {
    methods: ["POST"]
    pattern: '/admin/users/:id/deletion'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_user_deletion').adminUserDeletionValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_user_deletion').adminUserDeletionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['requestDeletion']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['requestDeletion']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.users.deletion.destroy': {
    methods: ["DELETE"]
    pattern: '/admin/users/:id/deletion'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['cancelDeletion']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['cancelDeletion']>>>
    }
  }
  'admin.impersonation.store': {
    methods: ["POST"]
    pattern: '/admin/users/:id/impersonation'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_impersonations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_impersonations_controller').default['store']>>>
    }
  }
  'admin.impersonation.destroy': {
    methods: ["DELETE"]
    pattern: '/admin/impersonation'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_impersonations_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_impersonations_controller').default['destroy']>>>
    }
  }
  'admin.contactMessages.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/contact-messages'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_contact_messages_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_contact_messages_controller').default['index']>>>
    }
  }
  'admin.contactMessages.show': {
    methods: ["GET","HEAD"]
    pattern: '/admin/contact-messages/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_contact_messages_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_contact_messages_controller').default['show']>>>
    }
  }
  'admin.contactMessages.status.update': {
    methods: ["PATCH"]
    pattern: '/admin/contact-messages/:id/status'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_contact_message').adminContactMessageActionValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_contact_message').adminContactMessageActionValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_contact_messages_controller').default['updateStatus']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_contact_messages_controller').default['updateStatus']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.simulatorLeads.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/simulator-leads'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_simulator_leads_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_simulator_leads_controller').default['index']>>>
    }
  }
  'admin.simulatorLeads.export': {
    methods: ["GET","HEAD"]
    pattern: '/admin/simulator-leads/export'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_simulator_leads_controller').default['export']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_simulator_leads_controller').default['export']>>>
    }
  }
  'admin.catalogs.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/catalogs/:kind?'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_catalogs_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_catalogs_controller').default['index']>>>
    }
  }
  'admin.catalogs.create': {
    methods: ["GET","HEAD"]
    pattern: '/admin/catalogs/:kind/create'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { kind: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_catalogs_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_catalogs_controller').default['create']>>>
    }
  }
  'admin.catalogs.store': {
    methods: ["POST"]
    pattern: '/admin/catalogs/:kind'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { kind: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_catalogs_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_catalogs_controller').default['store']>>>
    }
  }
  'admin.catalogs.edit': {
    methods: ["GET","HEAD"]
    pattern: '/admin/catalogs/:kind/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { kind: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_catalogs_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_catalogs_controller').default['edit']>>>
    }
  }
  'admin.catalogs.update': {
    methods: ["PUT"]
    pattern: '/admin/catalogs/:kind/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { kind: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_catalogs_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_catalogs_controller').default['update']>>>
    }
  }
  'admin.announcements.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/announcements'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['index']>>>
    }
  }
  'admin.announcements.create': {
    methods: ["GET","HEAD"]
    pattern: '/admin/announcements/create'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['create']>>>
    }
  }
  'admin.announcements.store': {
    methods: ["POST"]
    pattern: '/admin/announcements'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_announcement').adminAnnouncementCreateValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_announcement').adminAnnouncementCreateValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.announcements.edit': {
    methods: ["GET","HEAD"]
    pattern: '/admin/announcements/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['edit']>>>
    }
  }
  'admin.announcements.update': {
    methods: ["PUT"]
    pattern: '/admin/announcements/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/admin_announcement').adminAnnouncementUpdateValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/admin_announcement').adminAnnouncementUpdateValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.announcements.destroy': {
    methods: ["DELETE"]
    pattern: '/admin/announcements/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_announcements_controller').default['destroy']>>>
    }
  }
  'admin.aiUsage.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/ai-usage'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_ai_usage_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_ai_usage_controller').default['index']>>>
    }
  }
  'admin.jobs.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/jobs'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_jobs_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_jobs_controller').default['index']>>>
    }
  }
  'admin.dataTransfers.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/data-transfers'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_data_transfers_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_data_transfers_controller').default['index']>>>
    }
  }
  'admin.dataTransfers.imports.retry': {
    methods: ["POST"]
    pattern: '/admin/data-transfers/imports/:id/retry'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_data_transfers_controller').default['retryImport']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_data_transfers_controller').default['retryImport']>>>
    }
  }
  'admin.dataTransfers.exports.retry': {
    methods: ["POST"]
    pattern: '/admin/data-transfers/exports/:id/retry'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_data_transfers_controller').default['retryExport']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_data_transfers_controller').default['retryExport']>>>
    }
  }
  'admin.subscriptions.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/subscriptions'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_subscriptions_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_subscriptions_controller').default['index']>>>
    }
  }
  'admin.actions.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/actions'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_actions_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_actions_controller').default['index']>>>
    }
  }
  'admin.featureFlags.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/feature-flags'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_feature_flags_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_feature_flags_controller').default['index']>>>
    }
  }
  'admin.featureFlags.show': {
    methods: ["GET","HEAD"]
    pattern: '/admin/feature-flags/:flag'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { flag: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_feature_flags_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_feature_flags_controller').default['show']>>>
    }
  }
  'admin.featureFlags.update': {
    methods: ["PUT"]
    pattern: '/admin/feature-flags/:flag'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/feature_flag').featureFlagStateValidator)>>
      paramsTuple: [ParamValue]
      params: { flag: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/feature_flag').featureFlagStateValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_feature_flags_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_feature_flags_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.featureFlags.overrides.store': {
    methods: ["PUT"]
    pattern: '/admin/feature-flags/:flag/overrides'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/feature_flag').featureFlagOverrideValidator)>>
      paramsTuple: [ParamValue]
      params: { flag: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/feature_flag').featureFlagOverrideValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_feature_flags_controller').default['storeOverride']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_feature_flags_controller').default['storeOverride']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin.featureFlags.overrides.destroy': {
    methods: ["DELETE"]
    pattern: '/admin/feature-flags/:flag/overrides/:organizationId'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { flag: ParamValue; organizationId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_feature_flags_controller').default['destroyOverride']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_feature_flags_controller').default['destroyOverride']>>>
    }
  }
  'api.instruments.ingest': {
    methods: ["POST"]
    pattern: '/api/instruments/ingest'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/instruments').ingestTelemetryApiValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/instruments').ingestTelemetryApiValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_ingest_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_ingest_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'api.instruments.inventory': {
    methods: ["POST"]
    pattern: '/api/instruments/inventory'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/instruments').ingestInventoryApiValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/instruments').ingestInventoryApiValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_inventory_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_inventory_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'api.instruments.pairing.store': {
    methods: ["POST"]
    pattern: '/api/instruments/pairing'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/instruments').createInstrumentPairingValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/instruments').createInstrumentPairingValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_pairing_api_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_pairing_api_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'api.instruments.pairing.poll': {
    methods: ["POST"]
    pattern: '/api/instruments/pairing/poll'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/instruments').pollInstrumentPairingValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/instruments').pollInstrumentPairingValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/instrument_pairing_api_controller').default['poll']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/instrument_pairing_api_controller').default['poll']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'api.v1.boats.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/boats'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/api_v1/boats_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/api_v1/boats_controller').default['index']>>>
    }
  }
  'api.v1.boats.show': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/boats/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/api_v1/boats_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/api_v1/boats_controller').default['show']>>>
    }
  }
  'api.v1.boats.maintenance_tasks': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/boats/:id/maintenance-tasks'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/api_v1/boats_controller').default['maintenanceTasks']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/api_v1/boats_controller').default['maintenanceTasks']>>>
    }
  }
  'api.v1.reservations.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/reservations'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/api_v1/reservations_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/api_v1/reservations_controller').default['index']>>>
    }
  }
  'api.v1.invoices.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/invoices'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/api_v1/invoices_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/api_v1/invoices_controller').default['index']>>>
    }
  }
  'api.v1.clients.index': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/clients'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/api_v1/clients_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/api_v1/clients_controller').default['index']>>>
    }
  }
}

import type BoatBattery from '#models/boat_battery'
import type BoatTank from '#models/boat_tank'
import type { BoatBatteryRow, BoatTankRow } from '#shared/types/boat'
import type { TagSummary } from '#shared/types/tag'

export function toBoatBatteryRow(battery: BoatBattery, tags: TagSummary[] = []): BoatBatteryRow {
  return {
    id: battery.id,
    name: battery.name,
    chemistry: battery.chemistry,
    capacityAh: battery.capacityAh,
    nominalVoltage: toNumberOrNull(battery.nominalVoltage),
    lowVoltageV: toNumberOrNull(battery.lowVoltageV),
    position: battery.position,
    instrumentKey: battery.instrumentKey,
    tags,
  }
}

export function toBoatTankRow(tank: BoatTank, tags: TagSummary[] = []): BoatTankRow {
  return {
    id: tank.id,
    name: tank.name,
    type: tank.type,
    capacityL: tank.capacityL,
    lowLevelPct: tank.lowLevelPct,
    instrumentKey: tank.instrumentKey,
    tags,
  }
}

function toNumberOrNull(value: string | null): number | null {
  return value === null ? null : Number(value)
}

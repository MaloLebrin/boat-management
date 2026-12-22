import type {
  BoatMaintenanceValidationErrorCode,
  ConflictSheetItemSnapshot,
} from '#shared/types/maintenance'

export class BoatMaintenanceNotFoundError extends Error {
  name = 'BoatMaintenanceNotFoundError'
}

export class BoatMaintenanceValidationError extends Error {
  name = 'BoatMaintenanceValidationError'
  constructor(
    message: string,
    readonly errorCode: BoatMaintenanceValidationErrorCode
  ) {
    super(message)
  }
}

export class BoatMaintenanceTaskNotFoundError extends Error {
  name = 'BoatMaintenanceTaskNotFoundError'
}

export class BoatMaintenanceTaskValidationError extends Error {
  name = 'BoatMaintenanceTaskValidationError'
  constructor(
    message: string,
    readonly errorCode: string,
    readonly details: { currentHours?: number } = {}
  ) {
    super(message)
  }
}

export class BoatMaintenanceSheetNotFoundError extends Error {
  name = 'BoatMaintenanceSheetNotFoundError'
}

export class BoatMaintenanceSheetItemNotFoundError extends Error {
  name = 'BoatMaintenanceSheetItemNotFoundError'
}

export class BoatMaintenanceSheetIncompleteError extends Error {
  name = 'BoatMaintenanceSheetIncompleteError'
}

export class BoatMaintenanceSheetValidationError extends Error {
  name = 'BoatMaintenanceSheetValidationError'
  constructor(
    message: string,
    readonly errorCode: string
  ) {
    super(message)
  }
}

export class BoatMaintenanceSheetItemConflictError extends Error {
  name = 'BoatMaintenanceSheetItemConflictError'
  constructor(public readonly currentItem: ConflictSheetItemSnapshot) {
    super('Conflict detected')
  }
}

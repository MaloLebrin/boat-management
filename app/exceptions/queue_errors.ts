/**
 * Une distribution par organisation n'a pas pu mettre en file tous ses jobs
 * unitaires (#1068). Levée **après** la boucle, pour que le job de
 * distribution soit rejoué : les organisations déjà en file sont alors
 * sautées par leur clé de déduplication, seules les autres repartent.
 */
export class OrganizationFanOutIncompleteError extends Error {
  constructor(
    readonly jobName: string,
    readonly failedOrganizationIds: number[]
  ) {
    super(
      `${jobName}: ${failedOrganizationIds.length} organization job(s) could not be enqueued (${failedOrganizationIds.join(', ')})`
    )
    this.name = 'OrganizationFanOutIncompleteError'
  }
}

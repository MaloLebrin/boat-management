export const routes = {
  spots: {
    destroy: (id: number) => `/spots/${id}`,
  },
  boats: {
    assignment: (id: number) => `/boats/${id}/assignment`,
  },
  branding: {
    update: () => '/settings/branding',
    logoUpload: () => '/settings/branding/logo',
    logoDelete: () => '/settings/branding/logo',
  },
  csv: {
    importPreview: () => '/settings/import/preview',
    importConfirm: () => '/settings/import/confirm',
    importCancel: () => '/settings/import/cancel',
    /** Modèle `.xlsx` d'un type d'import (#872). */
    importTemplate: (type: string) => `/settings/import/template/${type}`,
    /** Raccourci de la page budget : formulaire présélectionné sur les dépenses du bateau. */
    importExpenses: (boatId: number) => `/settings/import?type=expenses&boatId=${boatId}`,
    exportMaintenance: (boatId: number) => `/boats/${boatId}/export/maintenance.csv`,
    exportMaintenanceTasks: (boatId: number) => `/boats/${boatId}/export/maintenance-tasks.csv`,
    exportFuelLogs: (boatId: number) => `/boats/${boatId}/export/fuel-logs.csv`,
    exportNavigationLogs: (boatId: number) => `/boats/${boatId}/export/navigation-logs.csv`,
  },
}

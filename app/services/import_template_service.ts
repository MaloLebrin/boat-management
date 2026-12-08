import { CSV_IMPORT_TEMPLATES } from '#shared/constants/csv_import_templates'
import type { AppLocale } from '#shared/helpers/locale_path'
import type { CsvImportType } from '#shared/types/csv'
import ExcelJS from 'exceljs'

/**
 * Modèles téléchargeables de `/settings/import` (#872) : un classeur par
 * type, avec la ligne d'en-têtes (en gras) et une ligne d'exemple. C'est ce
 * qui transforme « importe ton Excel » en geste concret — l'utilisateur part
 * d'un fichier que le parse accepte à coup sûr.
 *
 * Avec `table_file_parser_service`, le seul module à importer `exceljs` —
 * jamais `shared/` ni `inertia/`.
 */
export default class ImportTemplateService {
  async build(type: CsvImportType, locale: AppLocale): Promise<Buffer> {
    const template = CSV_IMPORT_TEMPLATES[type][locale]
    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'FleetAi'
    const sheet = workbook.addWorksheet(type)

    sheet.addRow([...template.headers]).font = { bold: true }
    sheet.addRow([...template.example])
    sheet.columns.forEach((column, index) => {
      const header = template.headers[index] ?? ''
      column.width = Math.max(14, header.length + 4)
    })

    return Buffer.from(await workbook.xlsx.writeBuffer())
  }

  filename(type: CsvImportType): string {
    return `fleetai-import-${type}.xlsx`
  }
}

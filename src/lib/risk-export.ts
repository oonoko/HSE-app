import ExcelJS from 'exceljs'
import { answerShort, riskStatusLabel, type RiskCheckRow, type RiskItem, type RiskReport } from '@/lib/risk'
import { shiftLabelShort } from '@/lib/shifts'
import { addChartsToWorkbook, type ChartSpec } from '@/lib/xlsx-charts'

const HEADER_FILL = 'FF141414'
const ORANGE = 'FFFF7A00'
const NO_FILL = 'FFFFC7CE'

const stamp = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ulaanbaatar', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))
const who = (check: RiskCheckRow) => [check.user?.name ?? '—', check.user?.sap_id ?? '']

function header(sheet: ExcelJS.Worksheet, titles: string[]) {
  const row = sheet.addRow(titles)
  row.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
  row.height = 28
  row.eachCell(cell => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } }; cell.font = { bold: true, color: { argb: ORANGE } } })
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
}

export async function buildRiskWorkbook(input: { title: string; scopeLabel: string; from: string; to: string; today: string; items: RiskItem[]; report: RiskReport; checks: RiskCheckRow[] }): Promise<Buffer> {
  const { report, items, checks } = input
  const wb = new ExcelJS.Workbook()
  wb.creator = 'HSE Safety'

  const summary = wb.addWorksheet('Хураангуй')
  summary.columns = [{ width: 40 }, { width: 14 }, { width: 14 }]
  summary.getCell('A1').value = `${input.title} — ${input.scopeLabel}`
  summary.getCell('A1').font = { bold: true, size: 14 }
  ;[['Хугацаа', `${input.from} – ${input.to}`], ['Бөглөсөн хуудас', report.total_checks], ['«Үгүй» хариулттай', report.issue_checks], ['Шийдвэрлээгүй', report.open_issues], [`Өнөөдөр бөглөсөн (${input.today})`, `${report.filled_today} / ${report.assigned}`]]
    .forEach(([label, value]) => { const row = summary.addRow([label, value]); row.getCell(1).font = { bold: true } })
  summary.addRow([])
  summary.addRow(['Огноо', 'Бөглөсөн хүн', '«Үгүй» тоо']).font = { bold: true }
  const first = summary.rowCount + 1
  report.daily.forEach(day => summary.addRow([day.date, day.filled, day.issues]))
  const last = summary.rowCount

  const issues = wb.addWorksheet('Үгүй хариулт')
  issues.columns = [12, 8, 26, 12, 12, 24, 6, 70, 40, 16, 40].map(width => ({ width }))
  header(issues, ['Огноо', 'Цаг', 'Нэр', 'SAP', 'Ээлж', 'Байршил', '№', 'Дүрэм', 'Жолоочийн тайлбар', 'Төлөв', 'HSE-ийн тайлбар'])
  for (const check of report.issues) {
    for (const issue of check.issues) {
      issues.addRow([check.check_date, stamp(check.created_at), ...who(check), shiftLabelShort(check.shift_number), check.location, issue.no, issue.text, issue.comment, riskStatusLabel(check.status), check.admin_note ?? ''])
        .alignment = { vertical: 'top', wrapText: true }
    }
  }

  const all = wb.addWorksheet('Бүх бөглөлт')
  all.columns = [...[12, 8, 26, 12, 12, 24, 24, 18, 14].map(width => ({ width })), ...items.map(() => ({ width: 5 }))]
  header(all, ['Огноо', 'Цаг', 'Нэр', 'SAP', 'Ээлж', 'Ажил', 'Байршил', 'Уурхайн талбар', 'Төлөвлөгдөөгүй', ...items.map(item => String(item.no))])
  for (const check of checks) {
    const row = all.addRow([check.check_date, stamp(check.created_at), ...who(check), shiftLabelShort(check.shift_number), check.job, check.location, check.pit_area, check.unplanned ? 'Тийм' : '', ...check.answers.map(answerShort)])
    check.answers.forEach((answer, index) => { if (answer === 'no') row.getCell(10 + index).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NO_FILL } } })
  }

  const missing = wb.addWorksheet('Өнөөдөр бөглөөгүй')
  missing.columns = [30, 14, 16].map(width => ({ width }))
  header(missing, ['Нэр', 'SAP', 'Ээлж'])
  report.missing_today.forEach(driver => missing.addRow([driver.name, driver.sap_id, shiftLabelShort(driver.shift_number)]))

  const rules = wb.addWorksheet('Дүрэм')
  rules.columns = [{ width: 6 }, { width: 34 }, { width: 110 }]
  header(rules, ['№', 'Бүлэг', 'Дүрэм'])
  items.forEach(item => { rules.addRow([item.no, item.section, item.text]).alignment = { vertical: 'top', wrapText: true } })

  const raw = await wb.xlsx.writeBuffer()
  const charts: ChartSpec[] = report.daily.length ? [{
    type: 'bar', title: 'Өдөр бүр бөглөсөн хүн', seriesName: 'Хүн', sheet: 'Хураангуй',
    categoryRange: `$A$${first}:$A$${last}`, valueRange: `$B$${first}:$B$${last}`,
    categories: report.daily.map(day => day.date), values: report.daily.map(day => day.filled),
    colors: ['FF7A00'], anchor: { col: 4, row: 1, cols: 10, rows: 18 },
  }] : []
  return addChartsToWorkbook(Buffer.from(raw as ArrayBuffer), 'Хураангуй', charts)
}

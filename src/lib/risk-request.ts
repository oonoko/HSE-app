import 'server-only'
import { mongoliaDate } from '@/lib/date'
import type { SessionUser } from '@/lib/session'
import { scopedShift } from '@/lib/risk-data'

const DATE = /^\d{4}-\d{2}-\d{2}$/

// Query parameters shared by the report page and the Excel export. Defaults to the last 7 days.
export function riskReportOptions(url: string, admin: SessionUser) {
  const params = new URL(url).searchParams
  const today = mongoliaDate()
  const pick = (name: string, fallback: string) => { const value = params.get(name) ?? ''; return DATE.test(value) && !Number.isNaN(Date.parse(value)) ? value : fallback }
  const to = pick('to', today)
  const earliest = mongoliaDate(Date.parse(`${to}T00:00:00+08:00`) - 92 * 86_400_000)
  let from = pick('from', mongoliaDate(Date.parse(`${to}T00:00:00+08:00`) - 6 * 86_400_000))
  if (from > to) from = to
  if (from < earliest) from = earliest
  return { checklistId: params.get('checklist'), from, to, today, shift: scopedShift(admin) ?? (Number(params.get('shift')) || null) }
}

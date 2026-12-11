export const RISK_ANSWERS = [
  { value: 'yes', label: 'Тийм', short: 'Т' },
  { value: 'no', label: 'Үгүй', short: 'Ү' },
  { value: 'na', label: 'N/A', short: 'N/A' },
] as const

export type RiskAnswer = typeof RISK_ANSWERS[number]['value']
export type RiskSection = { title: string; items: string[] }
export type RiskChecklist = { id: string; title: string; motto: string | null; notices: string[]; sections: RiskSection[]; version: number; active: boolean; sort_order: number }
export type RiskIssue = { no: number; section: string; text: string; comment: string }
export type RiskStatus = 'ok' | 'open' | 'resolved'
export type RiskCheckRow = {
  id: string; checklist_id: string; user_id: string | null; shift_number: number | null; check_date: string
  job: string; location: string; pit_area: string; unplanned: boolean; answers: RiskAnswer[]; issues: RiskIssue[]
  issue_count: number; status: RiskStatus; admin_note: string | null; handled_at: string | null; created_at: string
  user?: { name: string; sap_id: string; department?: string | null } | null
}
export type RiskDriver = { id: string; name: string; sap_id: string; shift_number: number | null }

export const MAX_CHECKS_PER_DAY = 10
export const STOP_WARNING = 'Ажлаа зогсоож, ахлах ажилтандаа мэдэгдэнэ үү.'

export const riskStatusLabel = (status: RiskStatus) => status === 'open' ? 'Шийдвэрлээгүй' : status === 'resolved' ? 'Шийдвэрлэсэн' : 'Хэвийн'
export const answerShort = (value?: RiskAnswer) => RISK_ANSWERS.find(item => item.value === value)?.short ?? ''

export type RiskItem = { no: number; section: string; text: string }
export function flattenItems(sections: RiskSection[]): RiskItem[] {
  let no = 0
  return sections.flatMap(section => section.items.map(text => ({ no: ++no, section: section.title, text })))
}

const squash = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim()

// Editor format: a line starting with "#" opens a section, every other non-empty line is one rule.
export function parseSectionsText(input: string): RiskSection[] {
  const sections: RiskSection[] = []
  for (const raw of input.split('\n')) {
    const line = squash(raw)
    if (!line) continue
    if (line.startsWith('#')) { sections.push({ title: squash(line.replace(/^#+/, '')), items: [] }); continue }
    if (!sections.length) sections.push({ title: 'Ерөнхий', items: [] })
    sections[sections.length - 1].items.push(line.replace(/^\d{1,3}[.)]\s*/, ''))
  }
  return sections.filter(section => section.items.length > 0)
}

export function sectionsToText(sections: RiskSection[]): string {
  return sections.map(section => [`# ${section.title}`, ...section.items].join('\n')).join('\n\n')
}

export type ChecklistInput = { title: string; motto: string; notices: string[]; sections: RiskSection[] }
export function validateChecklistInput(raw: Record<string, unknown>): { ok: true; value: ChecklistInput } | { ok: false; error: string } {
  const title = squash(raw.title)
  if (title.length < 2 || title.length > 200) return { ok: false, error: 'Хуудасны нэрээ бичнэ үү (2–200 тэмдэгт)' }
  const motto = squash(raw.motto).slice(0, 200)
  const notices = String(raw.notices_text ?? '').split('\n').map(squash).filter(Boolean)
  const sections = parseSectionsText(String(raw.sections_text ?? ''))
  const total = flattenItems(sections).length
  if (total === 0) return { ok: false, error: 'Дор хаяж нэг дүрэм оруулна уу' }
  if (total > 100 || notices.length > 50) return { ok: false, error: 'Дүрэм 100, анхааруулга 50-аас хэтрэхгүй байх ёстой' }
  return { ok: true, value: { title, motto, notices, sections } }
}

export type RiskCheckInput = { job: string; location: string; pit_area: string; unplanned: boolean; answers: RiskAnswer[]; issues: RiskIssue[] }

// Returns the cleaned submission, or an error message in Mongolian.
export function validateRiskCheck(raw: Record<string, unknown>, sections: RiskSection[]): { ok: true; value: RiskCheckInput } | { ok: false; error: string } {
  const job = squash(raw.job)
  if (job.length < 2 || job.length > 200) return { ok: false, error: 'Ажлаа бичнэ үү' }
  const place = squash(raw.location).replace(/^OT[-\s]*/i, '')
  if (place.length < 2 || place.length > 190) return { ok: false, error: 'Байршлаа бичнэ үү' }
  const pitArea = squash(raw.pit_area).slice(0, 200)

  const items = flattenItems(sections)
  const answers = Array.isArray(raw.answers) ? raw.answers : []
  const comments = (raw.comments && typeof raw.comments === 'object' ? raw.comments : {}) as Record<string, unknown>
  const missing = items.find(item => !RISK_ANSWERS.some(option => option.value === answers[item.no - 1]))
  if (missing || answers.length !== items.length) return { ok: false, error: missing ? `${missing.no}-р асуултад хариулна уу` : 'Хариултын тоо зөрж байна' }

  const issues: RiskIssue[] = []
  for (const item of items) {
    if (answers[item.no - 1] !== 'no') continue
    const comment = squash(comments[String(item.no)])
    if (comment.length < 3) return { ok: false, error: `${item.no}-р асуултад «Үгүй» гэсэн тул тайлбар бичнэ үү` }
    issues.push({ ...item, comment: comment.slice(0, 500) })
  }
  return { ok: true, value: { job, location: `OT-${place}`, pit_area: pitArea, unplanned: raw.unplanned === true, answers: answers as RiskAnswer[], issues } }
}

export function dateRange(from: string, to: string): string[] {
  const days: string[] = []
  for (let time = Date.parse(`${from}T00:00:00Z`); time <= Date.parse(`${to}T00:00:00Z`) && days.length < 93; time += 86_400_000) days.push(new Date(time).toISOString().slice(0, 10))
  return days
}

// Statistics for one checklist. `drivers` are the official (non-guest) drivers in scope; guests only show up in the issue list.
export function buildRiskReport(checks: RiskCheckRow[], drivers: RiskDriver[], from: string, to: string, today: string) {
  const official = new Set(drivers.map(driver => driver.id))
  const counted = checks.filter(check => check.user_id && official.has(check.user_id))
  const inRange = checks.filter(check => check.check_date >= from && check.check_date <= to)
  const filledToday = new Set(counted.filter(check => check.check_date === today).map(check => check.user_id as string))

  const daily = dateRange(from, to).map(date => ({
    date,
    filled: new Set(counted.filter(check => check.check_date === date).map(check => check.user_id)).size,
    issues: inRange.filter(check => check.check_date === date).reduce((sum, check) => sum + check.issue_count, 0),
  }))

  const itemMap = new Map<string, { no: number; section: string; text: string; count: number }>()
  for (const check of inRange) {
    for (const issue of check.issues) {
      const entry = itemMap.get(issue.text) ?? { no: issue.no, section: issue.section, text: issue.text, count: 0 }
      entry.count += 1
      itemMap.set(issue.text, entry)
    }
  }

  const shiftMap = new Map<number | null, { shift: number | null; assigned: number; filled: number }>()
  for (const driver of drivers) {
    const entry = shiftMap.get(driver.shift_number) ?? { shift: driver.shift_number, assigned: 0, filled: 0 }
    entry.assigned += 1
    if (filledToday.has(driver.id)) entry.filled += 1
    shiftMap.set(driver.shift_number, entry)
  }

  const issueChecks = inRange.filter(check => check.issue_count > 0)
  return {
    assigned: drivers.length,
    filled_today: filledToday.size,
    total_checks: inRange.length,
    issue_checks: issueChecks.length,
    open_issues: issueChecks.filter(check => check.status === 'open').length,
    unplanned: inRange.filter(check => check.unplanned).length,
    daily,
    by_shift: [...shiftMap.values()].sort((a, b) => (a.shift ?? 99) - (b.shift ?? 99)),
    top_items: [...itemMap.values()].sort((a, b) => b.count - a.count || a.no - b.no),
    issues: issueChecks.sort((a, b) => b.created_at.localeCompare(a.created_at)),
    missing_today: drivers.filter(driver => !filledToday.has(driver.id)).sort((a, b) => (a.shift_number ?? 99) - (b.shift_number ?? 99) || a.name.localeCompare(b.name, 'mn')),
  }
}

export type RiskReport = ReturnType<typeof buildRiskReport>

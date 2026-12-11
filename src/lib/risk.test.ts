import { describe, expect, it } from 'vitest'
import { buildRiskReport, flattenItems, parseSectionsText, sectionsToText, validateRiskCheck, type RiskCheckRow } from '@/lib/risk'

const sections = parseSectionsText('# Нэг\n1. Эхний дүрэм\nХоёр дахь дүрэм\n\n# Хоёр\nГурав дахь дүрэм\n# Хоосон')

const check = (patch: Partial<RiskCheckRow>): RiskCheckRow => ({
  id: 'c', checklist_id: 'l', user_id: 'a', shift_number: 1, check_date: '2026-12-11', job: 'ж', location: 'OT-б', pit_area: '', unplanned: false,
  answers: [], issues: [], issue_count: 0, status: 'ok', admin_note: null, handled_at: null, created_at: '2026-12-11T00:00:00Z', ...patch,
})

describe('risk checklist', () => {
  it('parses sections, drops numbering and empty sections, and round-trips', () => {
    expect(sections.map(section => section.title)).toEqual(['Нэг', 'Хоёр'])
    expect(flattenItems(sections).map(item => [item.no, item.text])).toEqual([[1, 'Эхний дүрэм'], [2, 'Хоёр дахь дүрэм'], [3, 'Гурав дахь дүрэм']])
    expect(parseSectionsText(sectionsToText(sections))).toEqual(sections)
  })

  it('needs every answer and a comment for each "no"', () => {
    const base = { job: 'Тээвэр', location: 'Мазаалай', answers: ['yes', 'no', 'na'] }
    expect(validateRiskCheck({ ...base, answers: ['yes'] }, sections).ok).toBe(false)
    expect(validateRiskCheck(base, sections).ok).toBe(false)
    const result = validateRiskCheck({ ...base, comments: { 2: 'Хаалт алга' } }, sections)
    expect(result.ok && result.value.location).toBe('OT-Мазаалай')
    expect(result.ok && result.value.issues).toEqual([{ no: 2, section: 'Нэг', text: 'Хоёр дахь дүрэм', comment: 'Хаалт алга' }])
  })

  it('counts each driver once a day and leaves guests out of completion', () => {
    const drivers = [{ id: 'a', name: 'А', sap_id: '1', shift_number: 1 }, { id: 'b', name: 'Б', sap_id: '2', shift_number: 2 }]
    const issue = { no: 2, section: 'Нэг', text: 'Хоёр дахь дүрэм', comment: 'x' }
    const report = buildRiskReport([
      check({}), check({ id: 'd', issues: [issue], issue_count: 1, status: 'open' }), check({ id: 'guest', user_id: 'g', issues: [issue], issue_count: 1, status: 'open' }),
    ], drivers, '2026-12-10', '2026-12-11', '2026-12-11')
    expect(report.filled_today).toBe(1)
    expect(report.missing_today.map(driver => driver.id)).toEqual(['b'])
    expect(report.daily.map(day => day.filled)).toEqual([0, 1])
    expect(report.top_items[0].count).toBe(2)
    expect(report.open_issues).toBe(2)
  })
})

import 'server-only'
import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { GUEST_DEPARTMENT } from '@/lib/guest'
import type { RiskCheckRow, RiskChecklist, RiskDriver } from '@/lib/risk'
import type { SessionUser } from '@/lib/session'

export const CHECK_WITH_USER = '*, user:users!risk_checks_user_id_fkey(name, sap_id, department)'
const TABLE_HINT = 'Эрсдэлийн хуудасны хүснэгт үүсээгүй байна. supabase/migrate_risk_checks.sql файлыг Supabase SQL Editor дээр ажиллуулна уу.'

export function riskError(error: unknown, context: string, message: string) {
  if (!!error && typeof error === 'object' && ['42P01', 'PGRST205'].includes((error as { code?: string }).code ?? '')) {
    return NextResponse.json({ error: TABLE_HINT, setup_required: true }, { status: 503 })
  }
  console.error(`${context}:`, error instanceof Error ? error.message : (error as { message?: string })?.message ?? error)
  return NextResponse.json({ error: message }, { status: 500 })
}

export const scopedShift = (admin: SessionUser) => !admin.is_super_admin && admin.shift_number ? admin.shift_number : null

// PostgREST returns at most 1000 rows per request, which a month of daily checks exceeds.
async function fetchChecks(supabase: SupabaseClient, checklistId: string, from: string, to: string, shift: number | null) {
  const rows: RiskCheckRow[] = []
  for (let start = 0; ; start += 1000) {
    let query = supabase.from('risk_checks').select(CHECK_WITH_USER).eq('checklist_id', checklistId).gte('check_date', from).lte('check_date', to)
      .order('created_at', { ascending: false }).order('id').range(start, start + 999)
    if (shift) query = query.or(`shift_number.eq.${shift},shift_number.is.null`)
    const { data, error } = await query
    if (error) throw error
    rows.push(...((data ?? []) as unknown as RiskCheckRow[]))
    if ((data ?? []).length < 1000) return rows
  }
}

export async function loadRiskReportData(supabase: SupabaseClient, options: { checklistId: string | null; from: string; to: string; today: string; shift: number | null }) {
  const { data: lists, error: listError } = await supabase.from('risk_checklists').select('*').order('sort_order').order('created_at')
  if (listError) throw listError
  const checklists = (lists ?? []) as RiskChecklist[]
  const checklist = checklists.find(item => item.id === options.checklistId) ?? checklists.find(item => item.active) ?? checklists[0] ?? null

  let driverQuery = supabase.from('users').select('id, name, sap_id, shift_number').eq('role', 'driver').neq('department', GUEST_DEPARTMENT)
  if (options.shift) driverQuery = driverQuery.eq('shift_number', options.shift)
  const { data: drivers, error: driverError } = await driverQuery
  if (driverError) throw driverError

  const from = options.from < options.today ? options.from : options.today
  const to = options.to > options.today ? options.to : options.today
  const checks = checklist ? await fetchChecks(supabase, checklist.id, from, to, options.shift) : []
  return { checklists, checklist, drivers: (drivers ?? []) as RiskDriver[], checks }
}

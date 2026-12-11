import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSession, requireSuperAdmin } from '@/lib/session'
import { validateChecklistInput } from '@/lib/risk'
import { riskError } from '@/lib/risk-data'
import { mongoliaDate } from '@/lib/date'

export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Нэвтрэх шаардлагатай' }, { status: 401 })
    const all = new URL(req.url).searchParams.get('all') === 'true' && session.role === 'admin'
    const supabase = createAdminClient()
    let query = supabase.from('risk_checklists').select('*').order('sort_order').order('created_at')
    if (!all) query = query.eq('active', true)
    const { data: lists, error } = await query
    if (error) throw error
    const { data: today, error: todayError } = await supabase.from('risk_checks').select('checklist_id, created_at, issue_count').eq('user_id', session.id).eq('check_date', mongoliaDate()).order('created_at', { ascending: false })
    if (todayError) throw todayError
    return NextResponse.json({ data: (lists ?? []).map(list => ({ ...list, today: (today ?? []).find(check => check.checklist_id === list.id) ?? null })) })
  } catch (error) {
    return riskError(error, 'Risk checklists GET failed', 'Хуудас авч чадсангүй')
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!await requireSuperAdmin()) return NextResponse.json({ error: 'Ерөнхий админы эрх шаардлагатай' }, { status: 403 })
    const checked = validateChecklistInput(await req.json())
    if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 })
    const supabase = createAdminClient()
    const { count, error: countError } = await supabase.from('risk_checklists').select('id', { count: 'exact', head: true })
    if (countError) throw countError
    const { data, error } = await supabase.from('risk_checklists').insert({ ...checked.value, sort_order: count ?? 0 }).select('id').single()
    if (error) throw error
    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    return riskError(error, 'Risk checklist POST failed', 'Хуудас нэмж чадсангүй')
  }
}

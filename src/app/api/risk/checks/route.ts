import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSession } from '@/lib/session'
import { MAX_CHECKS_PER_DAY, validateRiskCheck } from '@/lib/risk'
import { riskError } from '@/lib/risk-data'
import { mongoliaDate } from '@/lib/date'
import { isGoneError, sendPush } from '@/lib/push'

export async function GET() {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Нэвтрэх шаардлагатай' }, { status: 401 })
    const supabase = createAdminClient()
    const { data, error } = await supabase.from('risk_checks')
      .select('id, checklist_id, check_date, job, location, issue_count, issues, status, admin_note, created_at')
      .eq('user_id', session.id).order('created_at', { ascending: false }).limit(30)
    if (error) throw error
    return NextResponse.json({ data: data ?? [] })
  } catch (error) {
    return riskError(error, 'Risk checks GET failed', 'Мэдээлэл авч чадсангүй')
  }
}

// Tells the shift's HSE admins (and the head admins) that a driver answered "no". A failed push never fails the submission.
async function notifyAdmins(supabase: ReturnType<typeof createAdminClient>, shift: number | null, body: string) {
  try {
    const { data: admins, error } = await supabase.from('users').select('id, shift_number, is_super_admin').eq('role', 'admin')
    if (error) throw error
    const ids = (admins ?? []).filter(admin => admin.is_super_admin || !admin.shift_number || admin.shift_number === shift).map(admin => admin.id)
    if (!ids.length) return
    const { data: subs, error: subsError } = await supabase.from('push_subscriptions').select('*').in('user_id', ids)
    if (subsError) throw subsError
    await Promise.all((subs ?? []).map(async sub => {
      try { await sendPush(sub, { title: 'Ноцтой эрсдэл: «Үгүй» хариулт', body, url: '/admin/risk' }) } catch (err) {
        if (isGoneError(err)) await supabase.from('push_subscriptions').delete().eq('id', sub.id)
        else console.error('Risk push failed:', err instanceof Error ? err.message : err)
      }
    }))
  } catch (err) {
    console.error('Risk notify failed:', err instanceof Error ? err.message : err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Нэвтрэх шаардлагатай' }, { status: 401 })
    const body = await req.json()
    const supabase = createAdminClient()
    const { data: checklist, error: listError } = await supabase.from('risk_checklists').select('id, sections, version').eq('id', String(body.checklist_id ?? '')).eq('active', true).maybeSingle()
    if (listError) throw listError
    if (!checklist) return NextResponse.json({ error: 'Хуудас олдсонгүй' }, { status: 404 })
    if (body.version !== checklist.version) return NextResponse.json({ error: 'Хуудас шинэчлэгдсэн байна. Дахин нээж бөглөнө үү.' }, { status: 409 })
    const checked = validateRiskCheck(body, checklist.sections)
    if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 })

    const today = mongoliaDate()
    const { count, error: countError } = await supabase.from('risk_checks').select('id', { count: 'exact', head: true }).eq('user_id', session.id).eq('check_date', today)
    if (countError) throw countError
    if ((count ?? 0) >= MAX_CHECKS_PER_DAY) return NextResponse.json({ error: `Өдөрт ${MAX_CHECKS_PER_DAY}-аас олон удаа бөглөх боломжгүй` }, { status: 429 })

    const { data: user, error: userError } = await supabase.from('users').select('name, sap_id, shift_number').eq('id', session.id).maybeSingle()
    if (userError) throw userError
    const issueCount = checked.value.issues.length
    const { data, error } = await supabase.from('risk_checks').insert({
      ...checked.value, checklist_id: checklist.id, checklist_version: checklist.version, user_id: session.id,
      shift_number: user?.shift_number ?? null, check_date: today, issue_count: issueCount, status: issueCount ? 'open' : 'ok',
    }).select('id, issue_count, created_at').single()
    if (error) throw error
    if (issueCount) await notifyAdmins(supabase, user?.shift_number ?? null, `${user?.name ?? ''} (${user?.sap_id ?? ''}): ${issueCount} асуултад «Үгүй» · ${checked.value.location}`)
    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    return riskError(error, 'Risk check POST failed', 'Илгээж чадсангүй')
  }
}

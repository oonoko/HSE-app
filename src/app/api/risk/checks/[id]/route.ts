import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/session'
import { riskError, scopedShift } from '@/lib/risk-data'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin()
    if (!admin) return NextResponse.json({ error: 'HSE-ийн эрх шаардлагатай' }, { status: 403 })
    const { id } = await params
    const body = await req.json()
    if (body.status !== 'open' && body.status !== 'resolved') return NextResponse.json({ error: 'Төлөв буруу байна' }, { status: 400 })
    const supabase = createAdminClient()
    const { data: check, error: checkError } = await supabase.from('risk_checks').select('shift_number, issue_count').eq('id', id).maybeSingle()
    if (checkError) throw checkError
    if (!check || !check.issue_count) return NextResponse.json({ error: 'Мэдээлэл олдсонгүй' }, { status: 404 })
    const shift = scopedShift(admin)
    if (shift && check.shift_number && check.shift_number !== shift) return NextResponse.json({ error: 'Өөр ээлжийн мэдээлэл' }, { status: 403 })
    const { error } = await supabase.from('risk_checks').update({
      status: body.status, admin_note: String(body.admin_note ?? '').trim().slice(0, 1000) || null,
      handled_by: admin.id, handled_at: new Date().toISOString(),
    }).eq('id', id)
    if (error) throw error
    return NextResponse.json({ data: { id } })
  } catch (error) {
    return riskError(error, 'Risk check PATCH failed', 'Хадгалж чадсангүй')
  }
}

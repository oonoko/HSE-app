import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireSuperAdmin } from '@/lib/session'
import { validateChecklistInput } from '@/lib/risk'
import { riskError } from '@/lib/risk-data'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!await requireSuperAdmin()) return NextResponse.json({ error: 'Ерөнхий админы эрх шаардлагатай' }, { status: 403 })
    const { id } = await params
    const body = await req.json()
    const supabase = createAdminClient()
    const { data: current, error: currentError } = await supabase.from('risk_checklists').select('version, sections').eq('id', id).maybeSingle()
    if (currentError) throw currentError
    if (!current) return NextResponse.json({ error: 'Хуудас олдсонгүй' }, { status: 404 })

    let patch: Record<string, unknown>
    if (typeof body.active === 'boolean') patch = { active: body.active }
    else {
      const checked = validateChecklistInput(body)
      if (!checked.ok) return NextResponse.json({ error: checked.error }, { status: 400 })
      // A new version makes forms that are already open reload before they can be submitted.
      const changed = JSON.stringify(checked.value.sections) !== JSON.stringify(current.sections)
      patch = { ...checked.value, version: current.version + (changed ? 1 : 0) }
    }
    const { error } = await supabase.from('risk_checklists').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) throw error
    return NextResponse.json({ data: { id } })
  } catch (error) {
    return riskError(error, 'Risk checklist PATCH failed', 'Хадгалж чадсангүй')
  }
}

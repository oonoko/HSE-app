import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/session'
import { buildRiskReport } from '@/lib/risk'
import { loadRiskReportData, riskError } from '@/lib/risk-data'
import { riskReportOptions } from '@/lib/risk-request'

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdmin()
    if (!admin) return NextResponse.json({ error: 'HSE-ийн эрх шаардлагатай' }, { status: 403 })
    const options = riskReportOptions(req.url, admin)
    const { checklists, checklist, drivers, checks } = await loadRiskReportData(createAdminClient(), options)
    return NextResponse.json({ data: {
      from: options.from, to: options.to, today: options.today,
      checklists: checklists.map(item => ({ id: item.id, title: item.title, active: item.active })),
      checklist_id: checklist?.id ?? null,
      ...buildRiskReport(checks, drivers, options.from, options.to, options.today),
    } })
  } catch (error) {
    return riskError(error, 'Risk report failed', 'Тайлан гаргаж чадсангүй')
  }
}

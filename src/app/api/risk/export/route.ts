import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/session'
import { buildRiskReport, flattenItems } from '@/lib/risk'
import { loadRiskReportData, riskError } from '@/lib/risk-data'
import { riskReportOptions } from '@/lib/risk-request'
import { buildRiskWorkbook } from '@/lib/risk-export'
import { shiftLabel } from '@/lib/shifts'

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdmin()
    if (!admin) return NextResponse.json({ error: 'HSE-ийн эрх шаардлагатай' }, { status: 403 })
    const options = riskReportOptions(req.url, admin)
    const { checklist, drivers, checks } = await loadRiskReportData(createAdminClient(), options)
    if (!checklist) return NextResponse.json({ error: 'Хуудас үүсгээгүй байна' }, { status: 404 })
    const buffer = await buildRiskWorkbook({
      title: checklist.title, scopeLabel: options.shift ? shiftLabel(options.shift) : 'Бүх ээлж', from: options.from, to: options.to, today: options.today,
      items: flattenItems(checklist.sections), report: buildRiskReport(checks, drivers, options.from, options.to, options.today),
      checks: checks.filter(check => check.check_date >= options.from && check.check_date <= options.to),
    })
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="risk-checks-${options.from}-${options.to}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    return riskError(error, 'Risk export failed', 'Тайлан татаж чадсангүй')
  }
}

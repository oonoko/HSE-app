'use client'

import { useCallback, useEffect, useState } from 'react'
import RiskLogo from '@/components/ui/RiskLogo'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useApp } from '@/lib/context'
import Icon from '@/components/ui/Icon'
import { mongoliaDate } from '@/lib/date'
import { shiftLabel, shiftLabelShort, SHIFT_NUMBERS } from '@/lib/shifts'
import { riskStatusLabel, type RiskCheckRow, type RiskReport } from '@/lib/risk'

type Data = RiskReport & { from: string; to: string; today: string; checklist_id: string | null; checklists: Array<{ id: string; title: string; active: boolean }> }

const clock = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ulaanbaatar', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))
const percent = (part: number, whole: number) => whole ? Math.round(part / whole * 100) : 0

export default function AdminRiskPage() {
  const { user, ready, isAdmin } = useApp()
  const router = useRouter()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [from, setFrom] = useState(mongoliaDate(Date.now() - 6 * 86_400_000))
  const [to, setTo] = useState(mongoliaDate())
  const [shift, setShift] = useState('')
  const [checklist, setChecklist] = useState('')
  const [openOnly, setOpenOnly] = useState(true)
  const [showMissing, setShowMissing] = useState(false)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)

  const query = new URLSearchParams({ from, to, ...(shift ? { shift } : {}), ...(checklist ? { checklist } : {}) }).toString()
  const load = useCallback(() => {
    fetch(`/api/risk/report?${query}`).then(async response => { const body = await response.json(); if (!response.ok) throw new Error(body.error); setData(body.data); setError('') }).catch(err => setError(err.message))
  }, [query])
  useEffect(() => { if (!ready) return; if (!user) { router.push('/login'); return } if (!isAdmin) { router.push('/'); return } load() }, [ready, user, isAdmin, router, load])

  if (!user || !isAdmin) return null

  async function setStatus(check: RiskCheckRow, status: 'open' | 'resolved') {
    setSaving(check.id); setError('')
    try {
      const response = await fetch(`/api/risk/checks/${check.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, admin_note: notes[check.id] ?? check.admin_note ?? '' }) })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Хадгалж чадсангүй') } finally { setSaving(null) }
  }

  const issues = data ? data.issues.filter(check => !openOnly || check.status === 'open') : []
  const peak = Math.max(1, ...(data?.daily.map(day => day.filled) ?? []))
  const topCount = data?.top_items[0]?.count ?? 1

  return <div className="app-container admin-page page-enter risk-page">
    <header className="risk-hero"><span className="risk-stripe" /><RiskLogo /><small>НОЦТОЙ ЭРСДЭЛ</small><h1>Шинжилгээ ба хяналт</h1><p>Өдөр бүрийн шалгах хуудасны бөглөлт, «Үгүй» хариултууд.</p></header>
    <div className="risk-tools">
      {data && data.checklists.length > 1 && <label>Хуудас<select className="input-field" value={checklist || data.checklist_id || ''} onChange={e => setChecklist(e.target.value)}>{data.checklists.map(item => <option key={item.id} value={item.id}>{item.title}{item.active ? '' : ' (идэвхгүй)'}</option>)}</select></label>}
      <label>Эхлэх<input type="date" className="input-field" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} /></label>
      <label>Дуусах<input type="date" className="input-field" value={to} min={from} onChange={e => e.target.value && setTo(e.target.value)} /></label>
      {user.is_super_admin && <label>Ээлж<select className="input-field" value={shift} onChange={e => setShift(e.target.value)}><option value="">Бүх ээлж</option>{SHIFT_NUMBERS.map(n => <option key={n} value={n}>{shiftLabel(n)}</option>)}</select></label>}
      <div className="list-actions"><a className="risk-button" href={`/api/risk/export?${query}`}>Excel татах</a>{user.is_super_admin && <Link className="btn-secondary" href="/admin/risk/checklists">Хуудас засах</Link>}</div>
    </div>
    {error && <div className="form-error">{error}</div>}
    {!data ? !error && <div className="empty-state"><span className="spinner" /></div> : !data.checklist_id ? <div className="empty-state card"><Icon name="helmet" size={40} /><h2>Шалгах хуудас алга</h2><p>«Хуудас засах» хэсгээс эхний хуудсаа оруулна уу.</p></div> : <>
      <div className="risk-kpis">
        <div><small>Өнөөдөр бөглөсөн</small><strong>{data.filled_today}<i>/{data.assigned}</i></strong><span>{percent(data.filled_today, data.assigned)}%</span></div>
        <div><small>Сонгосон хугацаанд</small><strong>{data.total_checks}</strong><span>хуудас</span></div>
        <div className="hot"><small>«Үгүй»-тэй хуудас</small><strong>{data.issue_checks}</strong><span>{data.unplanned} төлөвлөгдөөгүй ажил</span></div>
        <div className="hot"><small>Шийдвэрлээгүй</small><strong>{data.open_issues}</strong><span>анхаарах</span></div>
      </div>

      <div className="risk-grid">
        <section className="risk-card"><h3>Өдөр бүрийн бөглөлт</h3>
          <div className="risk-chart">{data.daily.map(day => <div key={day.date} title={`${day.date}: ${day.filled} хүн, ${day.issues} «Үгүй»`}>
            <b>{data.daily.length <= 14 ? day.filled : ''}</b><span style={{ height: `${day.filled / peak * 100}%` }} className={day.issues ? 'has-issue' : ''} /><small>{data.daily.length <= 14 ? day.date.slice(5) : ''}</small>
          </div>)}</div>
          {data.daily.length > 14 && <p className="risk-axis"><span>{data.from}</span><span>{data.to}</span></p>}
        </section>
        <section className="risk-card"><h3>Өнөөдөр ээлжээр</h3>
          {data.by_shift.map(row => <div key={row.shift ?? 'none'} className="risk-meter"><div><strong>{shiftLabelShort(row.shift)}</strong><small>{row.filled}/{row.assigned}</small></div><div className="risk-bar"><span style={{ width: `${percent(row.filled, row.assigned)}%` }} /></div></div>)}
        </section>
      </div>

      <section className="risk-card"><h3>Хамгийн их «Үгүй» гарсан дүрэм</h3>
        {data.top_items.length === 0 ? <p className="muted">Сонгосон хугацаанд «Үгүй» хариулт алга.</p> : data.top_items.slice(0, 7).map(item => <div key={item.text} className="risk-meter">
          <div><strong>{item.no}. {item.section}</strong><small>{item.count} удаа</small></div><p>{item.text}</p><div className="risk-bar"><span style={{ width: `${item.count / topCount * 100}%` }} /></div>
        </div>)}
      </section>

      <section className="risk-card"><div className="risk-card-title"><h3>«Үгүй» хариултууд</h3><div className="segmented"><button className={openOnly ? 'active' : ''} onClick={() => setOpenOnly(true)}>Шийдвэрлээгүй</button><button className={openOnly ? '' : 'active'} onClick={() => setOpenOnly(false)}>Бүгд</button></div></div>
        {issues.length === 0 ? <p className="muted">Жагсаалт хоосон.</p> : issues.map(check => <article key={check.id} className="risk-issue">
          <div className="risk-issue-top"><strong>{check.user?.name ?? '—'} <i>{check.user?.sap_id}</i></strong><span className={`risk-pill ${check.status}`}>{riskStatusLabel(check.status)}</span></div>
          <small>{check.check_date} · {clock(check.created_at)} · {shiftLabelShort(check.shift_number)} · {check.location} · {check.job}</small>
          <ul>{check.issues.map(issue => <li key={issue.no}><b>{issue.no}. {issue.section}</b><span>{issue.comment}</span></li>)}</ul>
          <textarea className="input-field" rows={2} maxLength={1000} placeholder="Авсан арга хэмжээ (жолооч харна)" value={notes[check.id] ?? check.admin_note ?? ''} onChange={e => setNotes(current => ({ ...current, [check.id]: e.target.value }))} />
          <button className="btn-secondary" disabled={saving === check.id} onClick={() => setStatus(check, check.status === 'open' ? 'resolved' : 'open')}>{check.status === 'open' ? 'Шийдвэрлэсэн болгох' : 'Дахин нээх'}</button>
        </article>)}
      </section>

      <section className="risk-card"><div className="risk-card-title"><h3>Өнөөдөр бөглөөгүй ({data.missing_today.length})</h3><button className="btn-secondary" onClick={() => setShowMissing(!showMissing)}>{showMissing ? 'Хураах' : 'Нэрсийг харах'}</button></div>
        {showMissing && <div className="risk-missing">{data.missing_today.map(driver => <div key={driver.id}><span>{driver.name}</span><small>SAP {driver.sap_id} · {shiftLabelShort(driver.shift_number)}</small></div>)}</div>}
      </section>
    </>}
  </div>
}

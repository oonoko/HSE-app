'use client'

import { useEffect, useState } from 'react'
import RiskLogo from '@/components/ui/RiskLogo'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useApp } from '@/lib/context'
import Icon from '@/components/ui/Icon'
import { riskStatusLabel, STOP_WARNING, type RiskIssue, type RiskStatus } from '@/lib/risk'

type Checklist = { id: string; title: string; motto: string | null; notices: string[]; today: { created_at: string; issue_count: number } | null }
type History = { id: string; checklist_id: string; check_date: string; location: string; issue_count: number; issues: RiskIssue[]; status: RiskStatus; admin_note: string | null; created_at: string }

const clock = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ulaanbaatar', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))

export default function RiskPage() {
  const { user, ready } = useApp()
  const router = useRouter()
  const [lists, setLists] = useState<Checklist[]>([])
  const [history, setHistory] = useState<History[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!ready) return
    if (!user) { router.push('/login'); return }
    const read = async (url: string) => { const response = await fetch(url); const body = await response.json(); if (!response.ok) throw new Error(body.error); return body.data }
    Promise.all([read('/api/risk/checklists'), read('/api/risk/checks')])
      .then(([checklists, checks]) => { setLists(checklists); setHistory(checks) })
      .catch(err => setError(err.message)).finally(() => setLoading(false))
  }, [ready, user, router])

  if (!user) return null
  return <div className="app-container page-enter risk-page">
    <header className="risk-hero"><span className="risk-stripe" /><RiskLogo /><small>НОЦТОЙ ЭРСДЭЛ</small><h1>Эрсдэлийн шалгах хуудас</h1><p>Ээлж эхлэхийн өмнө өдөр бүр бөглөнө.</p></header>
    {error && <div className="form-error">{error}</div>}
    {loading ? <div className="empty-state"><span className="spinner" /></div> : <>
      {!error && lists.length === 0 && <div className="empty-state card"><Icon name="helmet" size={40} /><h2>Хуудас алга</h2><p>HSE одоогоор шалгах хуудас оруулаагүй байна.</p></div>}
      <div className="stack-lg">{lists.map(list => <section key={list.id} className="risk-card">
        <div className="risk-card-head"><span className={`risk-state ${list.today ? 'done' : ''}`}>{list.today ? `✓ Өнөөдөр ${clock(list.today.created_at)}-д бөглөсөн` : 'Өнөөдөр бөглөөгүй'}</span></div>
        <h2>{list.title}</h2>
        {list.motto && <p className="risk-motto">{list.motto}</p>}
        {!!list.today?.issue_count && <p className="risk-stop">«Үгүй» хариулт {list.today.issue_count}. {STOP_WARNING}</p>}
        {list.notices.length > 0 && <details className="risk-notices" open={!list.today}>
          <summary>Анхаарах зүйлс ({list.notices.length})</summary>
          <ol>{list.notices.map((notice, index) => <li key={index}>{notice}</li>)}</ol>
        </details>}
        <Link href={`/risk/${list.id}`} className="risk-button">{list.today ? 'Дахин бөглөх (нөхцөл өөрчлөгдсөн)' : 'Бөглөх'}</Link>
      </section>)}</div>

      {history.length > 0 && <section className="risk-history"><h3>Миний бөглөсөн хуудас</h3>
        {history.map(item => <article key={item.id} className="risk-row">
          <div><strong>{item.check_date} · {clock(item.created_at)}</strong><small>{item.location}</small></div>
          <span className={`risk-pill ${item.status}`}>{item.issue_count ? `${item.issue_count} «Үгүй» · ${riskStatusLabel(item.status)}` : 'Хэвийн'}</span>
          {item.admin_note && <p>HSE: {item.admin_note}</p>}
        </article>)}
      </section>}
    </>}
  </div>
}

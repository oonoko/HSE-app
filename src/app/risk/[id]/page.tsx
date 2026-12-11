'use client'

import { use, useEffect, useState } from 'react'
import RiskLogo from '@/components/ui/RiskLogo'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useApp } from '@/lib/context'
import { flattenItems, RISK_ANSWERS, STOP_WARNING, type RiskAnswer, type RiskChecklist } from '@/lib/risk'
import { haptics } from '@/lib/motion'

const SAVED_KEY = 'hse_risk_place'

export default function RiskFormPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { user, ready } = useApp()
  const router = useRouter()
  const [list, setList] = useState<RiskChecklist | null>(null)
  const [job, setJob] = useState('')
  const [location, setLocation] = useState('')
  const [pitArea, setPitArea] = useState('')
  const [unplanned, setUnplanned] = useState(false)
  const [answers, setAnswers] = useState<Record<number, RiskAnswer>>({})
  const [comments, setComments] = useState<Record<number, string>>({})
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [sentIssues, setSentIssues] = useState<number | null>(null)

  useEffect(() => {
    if (!ready) return
    if (!user) { router.push('/login'); return }
    try { const saved = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '{}'); setJob(saved.job ?? ''); setLocation(saved.location ?? ''); setPitArea(saved.pitArea ?? '') } catch {}
    fetch('/api/risk/checklists').then(async response => {
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      const found = (body.data as RiskChecklist[]).find(item => item.id === id)
      if (!found) throw new Error('Хуудас олдсонгүй')
      setList(found)
    }).catch(err => setError(err.message))
  }, [ready, user, router, id])

  if (!user) return null
  if (!list) return <div className="app-container page-enter">{error ? <div className="form-error">{error}</div> : <div className="empty-state"><span className="spinner" /></div>}</div>

  const items = flattenItems(list.sections)
  const answered = items.filter(item => answers[item.no]).length
  const noCount = items.filter(item => answers[item.no] === 'no').length

  if (sentIssues !== null) return <div className="app-container page-enter risk-page">
    <section className={`risk-result ${sentIssues ? 'bad' : ''}`}>
      <span className="risk-stripe" />
      <RiskLogo size={150} />
      <h1>{sentIssues ? 'АЖЛАА ЗОГСОО' : 'Хуудас илгээгдлээ'}</h1>
      <p>{sentIssues ? `${sentIssues} асуултад «Үгүй» гэж хариуллаа. ${STOP_WARNING} HSE админд мэдээлэл очсон.` : 'Бүх хяналт хэвийн. Аюулгүй ажиллаарай.'}</p>
      <Link href="/risk" className="risk-button">Буцах</Link>
    </section>
  </div>

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const missing = items.find(item => !answers[item.no]) ?? items.find(item => answers[item.no] === 'no' && (comments[item.no] ?? '').trim().length < 3)
    if (missing) {
      setError(answers[missing.no] ? `${missing.no}-р асуултын тайлбарыг бичнэ үү` : `${missing.no}-р асуултад хариулна уу`)
      document.getElementById(`rule-${missing.no}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setSending(true); setError('')
    try {
      const response = await fetch('/api/risk/checks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ checklist_id: id, version: list!.version, job, location, pit_area: pitArea, unplanned, answers: items.map(item => answers[item.no]), comments }) })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error)
      try { localStorage.setItem(SAVED_KEY, JSON.stringify({ job, location: location.replace(/^OT[-\s]*/i, ''), pitArea })) } catch {}
      if (body.data.issue_count) haptics.error(); else haptics.success()
      setSentIssues(body.data.issue_count)
      window.scrollTo({ top: 0 })
    } catch (err) { setError(err instanceof Error ? err.message : 'Илгээж чадсангүй') } finally { setSending(false) }
  }

  let number = 0
  return <div className="app-container page-enter risk-page">
    <header className="risk-hero"><span className="risk-stripe" /><RiskLogo /><small>ОПЕРАТОРЫН БАТАЛГААЖУУЛАЛТ</small><h1>{list.title}</h1>{list.motto && <p>{list.motto}</p>}</header>
    <form onSubmit={submit} noValidate>
      <section className="risk-card">
        <div className="risk-who"><span><small>Нэр</small>{user.name}</span><span><small>Огноо</small>{new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar' }).format(new Date())}</span></div>
        <label className="field-label">Ажил</label>
        <input className="input-field" value={job} onChange={e => setJob(e.target.value)} placeholder="Жишээ: Ажилчид тээвэрлэх" maxLength={200} />
        <label className="field-label">Байршил</label>
        <div className="location-input"><span className="location-prefix">OT-</span><input className="input-field" value={location} onChange={e => setLocation(e.target.value)} placeholder="Жишээ: Мазаалай" maxLength={190} /></div>
        <label className="field-label">Уурхайн талбар (заавал биш)</label>
        <input className="input-field" value={pitArea} onChange={e => setPitArea(e.target.value)} maxLength={200} />
        <label className="risk-check"><input type="checkbox" checked={unplanned} onChange={e => setUnplanned(e.target.checked)} />Төлөвлөгдөөгүй (эвдрэл, хуваарийн бус) ажил</label>
      </section>

      {list.sections.map((section, sectionIndex) => <section key={sectionIndex} className="risk-section">
        <h2>{section.title}</h2>
        {section.items.map(text => {
          const no = ++number
          const answer = answers[no]
          return <div key={no} id={`rule-${no}`} className={`risk-rule ${answer ? `is-${answer}` : ''}`}>
            <p><b>{no}.</b> {text}</p>
            <div className="risk-answers">{RISK_ANSWERS.map(option => <button type="button" key={option.value} aria-pressed={answer === option.value} className={answer === option.value ? `on ${option.value}` : ''} onClick={() => { setAnswers(current => ({ ...current, [no]: option.value })); haptics.tap() }}>{option.label}</button>)}</div>
            {answer === 'no' && <>
              <p className="risk-stop">{STOP_WARNING}</p>
              <textarea className="input-field" rows={2} value={comments[no] ?? ''} onChange={e => setComments(current => ({ ...current, [no]: e.target.value }))} placeholder="Юу дутуу, буруу байгааг бичнэ үү" maxLength={500} />
            </>}
          </div>
        })}
      </section>)}

      <div className="risk-submit">
        {error && <div className="form-error">{error}</div>}
        <div className="risk-count"><span>Хариулсан {answered}/{items.length}</span>{noCount > 0 && <b>{noCount} «Үгүй»</b>}</div>
        <div className="risk-bar"><span style={{ width: `${items.length ? answered / items.length * 100 : 0}%` }} /></div>
        <button className="risk-button" disabled={sending}>{sending ? 'Илгээж байна...' : 'Баталгаажуулж илгээх'}</button>
      </div>
    </form>
  </div>
}

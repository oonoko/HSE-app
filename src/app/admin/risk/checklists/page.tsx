'use client'

import { useCallback, useEffect, useState } from 'react'
import RiskLogo from '@/components/ui/RiskLogo'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useApp } from '@/lib/context'
import { flattenItems, parseSectionsText, sectionsToText, type RiskChecklist } from '@/lib/risk'

type Draft = { id: string | null; title: string; motto: string; notices_text: string; sections_text: string }
const EMPTY: Draft = { id: null, title: '', motto: '', notices_text: '', sections_text: '' }

export default function RiskChecklistsPage() {
  const { user, ready } = useApp()
  const router = useRouter()
  const [lists, setLists] = useState<RiskChecklist[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    fetch('/api/risk/checklists?all=true').then(async response => { const body = await response.json(); if (!response.ok) throw new Error(body.error); setLists(body.data); setError('') }).catch(err => setError(err.message))
  }, [])
  useEffect(() => { if (!ready) return; if (!user) { router.push('/login'); return } if (!user.is_super_admin) { router.push('/admin/risk'); return } load() }, [ready, user, router, load])

  if (!user?.is_super_admin) return null

  async function send(url: string, method: string, body: unknown) {
    setSaving(true); setError('')
    try {
      const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      setDraft(null); load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Хадгалж чадсангүй') } finally { setSaving(false) }
  }
  function save(e: React.FormEvent) {
    e.preventDefault()
    if (!draft) return
    void send(draft.id ? `/api/risk/checklists/${draft.id}` : '/api/risk/checklists', draft.id ? 'PATCH' : 'POST', draft)
  }
  const field = (key: keyof Draft) => ({ value: draft?.[key] ?? '', onChange: (e: { target: { value: string } }) => setDraft(current => current && { ...current, [key]: e.target.value }) })

  return <div className="app-container admin-page page-enter risk-page">
    <header className="risk-hero"><span className="risk-stripe" /><RiskLogo /><small>НОЦТОЙ ЭРСДЭЛ</small><h1>Шалгах хуудсууд</h1><p>Жолоочид харагдах хуудсуудыг нэмэх, засах.</p></header>
    <div className="list-actions"><Link className="btn-secondary" href="/admin/risk">← Шинжилгээ</Link>{!draft && <button className="risk-button" onClick={() => setDraft(EMPTY)}>Шинэ хуудас</button>}</div>
    {error && <div className="form-error">{error}</div>}

    {draft ? <form className="risk-card" onSubmit={save}>
      <label className="field-label">Хуудасны нэр</label><input className="input-field" maxLength={200} required {...field('title')} />
      <label className="field-label">Уриа (заавал биш)</label><input className="input-field" maxLength={200} {...field('motto')} />
      <label className="field-label">Анхаарах зүйлс (мөр бүрт нэг)</label><textarea className="input-field" rows={6} {...field('notices_text')} />
      <label className="field-label">Дүрмүүд — бүлгийн нэрийг # тэмдгээр эхэлж, дүрэм бүрийг шинэ мөрөнд бичнэ</label>
      <textarea className="input-field" rows={16} placeholder={'# Бүлгийн нэр\nБи ... баталгаажуулсан.\nБи ... шалгасан.'} {...field('sections_text')} />
      <p className="muted">Танигдсан: {parseSectionsText(draft.sections_text).length} бүлэг, {flattenItems(parseSectionsText(draft.sections_text)).length} дүрэм</p>
      <div className="list-actions"><button className="risk-button" disabled={saving}>{saving ? 'Хадгалж байна...' : 'Хадгалах'}</button><button type="button" className="btn-secondary" onClick={() => setDraft(null)}>Болих</button></div>
    </form> : <div className="stack-lg">{lists.map(list => <section key={list.id} className="risk-card">
      <div className="risk-card-title"><h3>{list.title}</h3><span className={`risk-pill ${list.active ? 'ok' : 'open'}`}>{list.active ? 'Идэвхтэй' : 'Идэвхгүй'}</span></div>
      <p className="muted">{list.sections.length} бүлэг · {flattenItems(list.sections).length} дүрэм · {list.notices.length} анхааруулга</p>
      <div className="list-actions">
        <button className="btn-secondary" onClick={() => setDraft({ id: list.id, title: list.title, motto: list.motto ?? '', notices_text: list.notices.join('\n'), sections_text: sectionsToText(list.sections) })}>Засах</button>
        <button className="btn-secondary" disabled={saving} onClick={() => send(`/api/risk/checklists/${list.id}`, 'PATCH', { active: !list.active })}>{list.active ? 'Идэвхгүй болгох' : 'Идэвхжүүлэх'}</button>
      </div>
    </section>)}</div>}
  </div>
}

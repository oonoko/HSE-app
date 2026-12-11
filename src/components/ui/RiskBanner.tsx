'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Icon from '@/components/ui/Icon'

// Shown on the driver's home page until every active critical risk checklist has been filled today.
export default function RiskBanner() {
  const [pending, setPending] = useState(0)
  useEffect(() => {
    fetch('/api/risk/checklists').then(response => response.ok ? response.json() : null)
      .then(body => setPending((body?.data ?? []).filter((list: { today: unknown }) => !list.today).length)).catch(() => {})
  }, [])
  if (!pending) return null
  return <Link href="/risk" className="risk-banner">
    <Icon name="helmet" size={30} />
    <div><strong>Эрсдэлийн хуудас бөглөөгүй байна</strong><small>Ээлж эхлэхийн өмнө бөглөнө үү</small></div>
    <b>Бөглөх</b>
  </Link>
}

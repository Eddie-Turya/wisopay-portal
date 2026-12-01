import { useState, useEffect, useMemo } from 'react'
import { Layout } from '../components/Layout'
import { api } from '../api'
import { Link2, Trash2, Copy, Check, ExternalLink, Plus, Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

type Filter = 'all' | 'active' | 'expired'

export function PaymentLinksPage() {
  const [links, setLinks] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const navigate = useNavigate()

  const load = () => {
    setLoading(true)
    api.paymentLinks().then(r => setLinks(r.data)).catch(console.error).finally(() => setLoading(false))
  }
  useEffect(load, [])

  const copy = (url: string, id: string) => {
    navigator.clipboard.writeText(url)
    setCopied(id)
    setTimeout(() => setCopied(null), 2000)
  }

  const remove = async (id: string) => {
    if (!confirm('Delete this payment link?')) return
    await api.deletePaymentLink(id)
    setLinks(prev => prev.filter(l => l.id !== id))
  }

  const active = links.filter(l => l.link_status === 'active')
  const expired = links.filter(l => l.link_status === 'expired')
  const shown = useMemo(() => {
    const base = filter === 'active' ? active : filter === 'expired' ? expired : links
    const s = q.trim().toLowerCase()
    return s ? base.filter(l => `${l.description ?? ''} ${l.url ?? ''} ${l.amount_minor ?? ''}`.toLowerCase().includes(s)) : base
  }, [links, filter, q]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Layout>
      <div className="px-4 sm:px-8 pt-8 pb-2">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em] text-p-fg">Payment links</h1>
            <p className="mt-1.5 text-[15px] text-p-muted">Share a link on WhatsApp, SMS or social — customers pay by mobile money or card.</p>
          </div>
          <button onClick={() => navigate('/collect')}
            className="flex items-center gap-2 rounded-full bg-p-accent px-5 py-2.5 text-sm font-semibold text-p-accent-ink shadow-[0_2px_8px_rgba(14,186,129,0.25)] transition hover:opacity-90 min-h-[40px]">
            <Plus size={15} /> New link
          </button>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Link status" className="flex gap-1 rounded-full bg-p-soft p-1">
            {([
              ['all', 'All', links.length],
              ['active', 'Active', active.length],
              ['expired', 'Expired', expired.length],
            ] as [Filter, string, number][]).map(([v, label, n]) => (
              <button key={v} role="tab" aria-selected={filter === v} onClick={() => setFilter(v)}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${filter === v ? 'bg-p-surface text-p-fg shadow-[0_1px_2px_rgba(10,20,15,0.08)]' : 'text-p-muted hover:text-p-fg'}`}>
                {label}
                <span className="rounded-full bg-p-soft px-1.5 text-xs tabular-nums text-p-muted">{n}</span>
              </button>
            ))}
          </div>
          <label className="relative flex w-full items-center sm:w-72">
            <Search size={15} className="pointer-events-none absolute left-4 text-p-faint" />
            <input aria-label="Search links" value={q} onChange={e => setQ(e.target.value)} placeholder="Search links"
              className="h-10 w-full rounded-full border border-p-line bg-p-surface pl-10 pr-4 text-sm outline-none placeholder:text-p-faint focus:border-p-accent focus:ring-4 focus:ring-p-accent/15" />
          </label>
        </div>
      </div>

      <div className="px-4 sm:px-8 py-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map(i => <div key={i} className="h-48 animate-pulse rounded-2xl border border-p-line bg-p-panel" />)}
          </div>
        ) : links.length === 0 ? (
          <div className="rounded-2xl border border-p-line bg-p-panel p-14 text-center shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
            <Link2 size={32} className="mx-auto mb-3 text-p-faint" />
            <p className="text-sm font-medium text-p-fg">No payment links yet</p>
            <p className="mt-1 mb-5 text-xs text-p-muted">Create shareable links that customers use to pay you</p>
            <button onClick={() => navigate('/collect')} className="rounded-full bg-p-accent px-5 py-2.5 text-sm font-semibold text-p-accent-ink transition hover:opacity-90">
              Create your first link
            </button>
          </div>
        ) : shown.length === 0 ? (
          <p className="py-16 text-center text-sm text-p-muted">No links match.</p>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {shown.map(link => <LinkCard key={link.id} link={link} copied={copied} onCopy={copy} onDelete={remove} />)}
          </div>
        )}
      </div>
    </Layout>
  )
}

function LinkCard({ link, copied, onCopy, onDelete }: any) {
  const isActive = link.link_status === 'active'
  const amount = Number(link.amount_minor)
  return (
    <article className="flex flex-col rounded-2xl border border-p-line bg-p-panel p-6 shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[22px] font-semibold tracking-tight tabular-nums text-p-fg">{amount ? `TZS ${amount.toLocaleString()}` : 'Any amount'}</p>
          {link.description && <p className="mt-1 truncate text-sm text-p-muted">{link.description}</p>}
        </div>
        <span className={`inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${isActive ? 'bg-p-good/10 text-p-good' : 'bg-p-soft text-p-muted'}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {isActive ? 'Active' : 'Expired'}
        </span>
      </div>

      {link.test_mode && <span className="mt-3 w-fit rounded-full bg-p-warn/15 px-2.5 py-1 text-[11px] font-semibold text-p-warn">Test link · no real money</span>}

      <div className="mt-5 flex items-center gap-2 rounded-xl bg-p-soft px-3 py-2.5">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-p-muted">{link.url}</code>
        <button onClick={() => onCopy(link.url, link.id)} title="Copy link" aria-label="Copy link"
          className="rounded-lg p-1.5 text-p-muted transition hover:bg-p-surface hover:text-p-fg">
          {copied === link.id ? <Check size={14} className="text-p-good" /> : <Copy size={14} />}
        </button>
      </div>

      <p className="mt-3 text-xs text-p-faint">
        Created {new Date(link.created_at).toLocaleDateString()}
        {link.expires_at ? ` · ${isActive ? 'expires' : 'expired'} ${new Date(link.expires_at).toLocaleDateString()}` : ' · never expires'}
      </p>

      <div className="mt-auto flex items-center justify-end gap-1 pt-5">
        <a href={link.url} target="_blank" rel="noopener noreferrer" title="Open link" aria-label="Open link"
          className="rounded-lg p-2 text-p-muted transition hover:bg-p-soft hover:text-p-fg"><ExternalLink size={15} /></a>
        <button onClick={() => onDelete(link.id)} title="Delete" aria-label="Delete link"
          className="rounded-lg p-2 text-p-muted transition hover:bg-p-bad/10 hover:text-p-bad"><Trash2 size={15} /></button>
      </div>
    </article>
  )
}

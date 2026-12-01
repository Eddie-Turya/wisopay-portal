import { useState, useEffect, useMemo } from 'react'
import { Layout } from '../components/Layout'
import { api } from '../api'
import { Link2, Trash2, Copy, Check, ExternalLink, Plus, Search } from 'lucide-react'
import { useEnv } from '../context/EnvContext'

type Filter = 'all' | 'active' | 'expired'

export function PaymentLinksPage() {
  const [links, setLinks] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [showNew, setShowNew] = useState(false)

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
          <button onClick={() => setShowNew(true)}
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
            <button onClick={() => setShowNew(true)} className="rounded-full bg-p-accent px-5 py-2.5 text-sm font-semibold text-p-accent-ink transition hover:opacity-90">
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
      {showNew && (
        <NewLinkModal
          onClose={() => setShowNew(false)}
          onCreated={() => { load() }}
        />
      )}
    </Layout>
  )
}

const EXPIRY: { hours: number; label: string }[] = [
  { hours: 24, label: 'In 1 day' },
  { hours: 72, label: 'In 3 days' },
  { hours: 168, label: 'In 7 days' },
  { hours: 720, label: 'In 30 days' },
]

/** Figma "New payment link" (92:8222). Only the fields the API accepts: amount, description and expiry. */
function NewLinkModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { mode } = useEnv()
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [hours, setHours] = useState(720)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ url: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const merchantName = (() => { try { return JSON.parse(localStorage.getItem('portalMerchant') || '{}').name || 'Your business' } catch { return 'Your business' } })()
  const amountNum = Math.round(Number(amount.replace(/[^\d]/g, '')) || 0)

  const create = async () => {
    if (!amountNum) { setError('Enter an amount'); return }
    if (amountNum < 200) { setError('Minimum amount is TZS 200'); return }
    setError(''); setBusy(true)
    try {
      const link = await api.createPaymentLink({ amount_minor: amountNum, description: desc.trim() || undefined, expires_in_hours: hours, envType: mode })
      setResult(link as { url: string })
      onCreated()
    } catch (e: any) { setError(e.message || 'Could not create the link') }
    finally { setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/40 p-4 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label="New payment link" className="w-full max-w-[860px] rounded-3xl border border-p-line bg-p-surface p-7 shadow-[0_24px_48px_-8px_rgba(10,20,15,0.25)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[22px] font-semibold tracking-tight">New payment link</h2>
            <p className="mt-1 text-sm text-p-muted">Create a link once, share it anywhere.</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-p-muted hover:bg-p-soft">✕</button>
        </div>

        {result ? (
          <div className="mt-6 space-y-4">
            <p className="text-sm font-medium text-p-good">Link created</p>
            <div className="flex items-center gap-2 rounded-xl bg-p-soft px-4 py-3">
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-p-muted">{result.url}</code>
              <button onClick={() => { navigator.clipboard.writeText(result.url); setCopied(true); setTimeout(() => setCopied(false), 2000) }} className="rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-p-surface">{copied ? 'Copied' : 'Copy'}</button>
            </div>
            <div className="flex justify-end"><button onClick={onClose} className="rounded-full bg-p-accent px-5 py-2.5 text-sm font-semibold text-p-accent-ink">Done</button></div>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-7 md:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-5">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-medium">Description</span>
                <input value={desc} onChange={e => setDesc(e.target.value)} maxLength={200} placeholder="e.g. Same-day delivery in Dar es Salaam"
                  className="h-11 w-full rounded-xl border border-p-line bg-p-soft px-4 text-sm outline-none focus:border-p-accent focus:ring-4 focus:ring-p-accent/15" />
                <span className="mt-1 block text-xs text-p-faint">Optional · shown on the payment page</span>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-medium">Amount (TZS)</span>
                <input inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} placeholder="25,000"
                  className="h-12 w-full rounded-xl border border-p-line bg-p-soft px-4 text-lg font-medium tabular-nums outline-none focus:border-p-accent focus:ring-4 focus:ring-p-accent/15" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-medium">Expires</span>
                <select value={hours} onChange={e => setHours(Number(e.target.value))}
                  className="h-11 w-full rounded-xl border border-p-line bg-p-soft px-4 text-sm outline-none focus:border-p-accent">
                  {EXPIRY.map(o => <option key={o.hours} value={o.hours}>{o.label}</option>)}
                </select>
              </label>
              {error && <p role="alert" className="text-sm text-p-bad">{error}</p>}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button onClick={onClose} className="px-4 py-2.5 text-sm font-medium text-p-muted hover:text-p-fg">Cancel</button>
                <button onClick={() => void create()} disabled={busy} className="flex items-center gap-2 rounded-full bg-p-accent px-5 py-2.5 text-sm font-semibold text-p-accent-ink disabled:opacity-50">
                  <Link2 size={14} /> {busy ? 'Creating…' : 'Create link'}
                </button>
              </div>
            </div>

            <aside className="rounded-2xl bg-p-soft p-5">
              <p className="text-xs font-medium text-p-faint">Preview</p>
              <div className="mt-3 rounded-2xl bg-p-surface p-5 text-center shadow-[0_2px_8px_rgba(10,20,15,0.06)]">
                <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-p-green-soft text-sm font-semibold text-p-green-ink">{merchantName.slice(0, 1).toUpperCase()}</span>
                <p className="mt-2 text-xs text-p-muted">{merchantName}</p>
                <p className="mt-3 text-[22px] font-semibold tabular-nums">{amountNum ? `TZS ${amountNum.toLocaleString('en-US')}` : 'TZS —'}</p>
                {desc && <p className="mt-1 text-xs text-p-muted">{desc}</p>}
                <div className="mt-4 rounded-full bg-p-accent py-2.5 text-sm font-semibold text-p-accent-ink">Pay with mobile money</div>
                <div className="mt-2 rounded-full border border-p-line py-2.5 text-sm font-medium">Pay with card</div>
                <p className="mt-3 text-[11px] text-p-faint">Secured by WisoPay</p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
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

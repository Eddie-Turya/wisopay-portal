import { useState, useEffect } from 'react'
import { api } from '../api'
import { useEnv } from '../context/EnvContext'
import { Layout } from '../components/Layout'
import { Users, Plus, X, RefreshCw, CheckCircle, Clock, XCircle, Loader2, Trash2, Copy, QrCode, ExternalLink } from 'lucide-react'

function fmt(n: number) {
  return `TZS ${Math.round(n).toLocaleString('en-US')}`
}

function StatusPill({ status }: { status: string }) {
  if (status === 'completed' || status === 'paid') return (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-p-good/10 text-p-good border border-p-good/25">
      <CheckCircle size={10} /> {status === 'completed' ? 'Completed' : 'Paid'}
    </span>
  )
  if (status === 'cancelled' || status === 'failed') return (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-p-bad/10 text-p-bad border border-p-bad/25">
      <XCircle size={10} /> {status === 'cancelled' ? 'Cancelled' : 'Failed'}
    </span>
  )
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-p-warn/10 text-p-warn border border-p-warn/25">
      <Clock size={10} /> Pending
    </span>
  )
}

function QRImg({ url, size = 128 }: { url: string; size?: number }) {
  return (
    <img
      src={`https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(url)}&margin=4`}
      alt="QR code" width={size} height={size}
      className="rounded-xl border border-p-line shadow-sm"
    />
  )
}

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
      className="flex items-center gap-1 text-[11px] text-p-good hover:text-p-good border border-p-good/25 bg-p-good/10 px-2.5 py-1.5 rounded-lg transition font-semibold">
      {copied ? <CheckCircle size={11} /> : <Copy size={11} />}
      {copied ? 'Copied!' : 'Copy link'}
    </button>
  )
}

interface Participant { name: string; phone: string; share_type: 'fixed' | 'percentage'; share_value: number }
type View = 'list' | 'create' | 'detail'

export default function BillSplitPage() {
  const { mode } = useEnv()
  const [view, setView] = useState<View>('list')
  const [splits, setSplits] = useState<any[]>([])
  const [detail, setDetail] = useState<any | null>(null)
  const [loading, setLoading] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [totalAmountMinor, setTotalAmountMinor] = useState<number>(0)
  const [participants, setParticipants] = useState<Participant[]>([
    { name: '', phone: '', share_type: 'fixed', share_value: 0 },
    { name: '', phone: '', share_type: 'fixed', share_value: 0 },
  ])
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')

  const loadList = () => {
    setLoading(true)
    api.listBillSplits().then(d => setSplits(d.data || d || [])).catch(console.error).finally(() => setLoading(false))
  }
  useEffect(() => { loadList() }, [])

  const openDetail = async (id: string) => {
    setDetailLoading(true)
    try { const d = await api.getBillSplit(id); setDetail(d.data || d); setView('detail') }
    catch (e) { console.error(e) }
    finally { setDetailLoading(false) }
  }

  const cancelSplit = async (id: string) => {
    if (!confirm('Cancel this bill split?')) return
    await api.cancelBillSplit(id); loadList()
    if (view === 'detail') setView('list')
  }

  const hasPercentage = participants.some(p => p.share_type === 'percentage')

  const resolveAmountMinor = (p: Participant): number => {
    if (p.share_type === 'percentage') return Math.round(totalAmountMinor * p.share_value / 100)
    return Math.round(p.share_value) // amount stored as TZS directly (no *100)
  }

  const addParticipant = () => setParticipants(p => [...p, { name: '', phone: '', share_type: 'fixed', share_value: 0 }])
  const removeParticipant = (i: number) => setParticipants(p => p.filter((_, idx) => idx !== i))
  const update = (i: number, f: keyof Participant, v: string | number) =>
    setParticipants(p => p.map((x, idx) => idx === i ? { ...x, [f]: v } : x))
  const toggleShareType = (i: number) =>
    setParticipants(p => p.map((x, idx) => idx === i ? { ...x, share_type: x.share_type === 'fixed' ? 'percentage' : 'fixed', share_value: 0 } : x))

  const totalSumMinor = participants.reduce((s, p) => s + resolveAmountMinor(p), 0)
  const totalPct = participants.reduce((s, p) => s + (p.share_type === 'percentage' ? Number(p.share_value) || 0 : 0), 0)
  const pctShortfall = hasPercentage ? Math.round((100 - totalPct) * 10) / 10 : 0

  const handleCreate = async () => {
    setCreateError('')
    if (!title.trim()) { setCreateError('Title is required'); return }
    if (participants.length < 2) { setCreateError('At least 2 participants required'); return }
    if (hasPercentage && !totalAmountMinor) { setCreateError('Enter total bill amount to use percentage shares'); return }
    if (hasPercentage && totalPct !== 100) {
      setCreateError(`Percentages must add up to 100% — currently ${totalPct}%`)
      return
    }
    for (const p of participants) {
      if (!p.name.trim() || !p.phone.trim()) { setCreateError('All participants need name and phone'); return }
      const amt = resolveAmountMinor(p)
      if (amt < 200) { setCreateError(`Minimum TZS 2.00 per participant (${p.name || 'row'} is too low)`); return }
    }
    const resolvedParticipants = participants.map(p => ({
      name: p.name,
      phone: p.phone,
      display_name: p.name,
      share_type: p.share_type,
      share_value: p.share_value,
      amount_minor: resolveAmountMinor(p),
    }))
    setCreating(true)
    try {
      const merchantData = JSON.parse(localStorage.getItem('portalMerchant') || '{}')
      const result = await api.createBillSplit({
        title, description,
        total_amount_minor: hasPercentage ? totalAmountMinor : totalSumMinor,
        participants: resolvedParticipants,
        envType: mode,
        creator_name: merchantData.name || undefined,
      })
      const created = result.data || result
      setTitle(''); setDescription(''); setTotalAmountMinor(0)
      setParticipants([
        { name: '', phone: '', share_type: 'fixed', share_value: 0 },
        { name: '', phone: '', share_type: 'fixed', share_value: 0 },
      ])
      loadList(); setDetail(created); setView('detail')
    } catch (e: any) {
      setCreateError(e?.response?.data?.error || e?.message || 'Failed')
    } finally { setCreating(false) }
  }

  const paymentUrl = detail?.payment_url || (detail?.id ? `https://wisopay.io/pay/split/${detail.id}` : '')

  return (
    <Layout>
    <div className="p-4 sm:p-6 space-y-5 max-w-5xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em] text-p-fg">Bill splits</h1>
          <p className="text-p-muted mt-1.5 text-[15px]">One shared link — each person enters their phone to see and pay their share.</p>
        </div>
        <div className="flex items-center gap-2">
          {view !== 'list' && (
            <button onClick={() => setView('list')} className="text-xs text-p-muted border border-p-line px-3 py-1.5 rounded-lg hover:bg-p-panel2 transition">← Back</button>
          )}
          {view === 'list' && <>
            <button onClick={loadList} className="flex items-center gap-2 rounded-full border border-p-line bg-p-surface px-4 py-2.5 text-sm font-medium text-p-fg transition hover:bg-p-soft">
              <RefreshCw size={14} /> Refresh
            </button>
            <button onClick={() => setView('create')} className="flex items-center gap-2 rounded-full bg-p-accent px-5 py-2.5 text-sm font-semibold text-p-accent-ink shadow-[0_2px_8px_rgba(14,186,129,0.25)] transition hover:opacity-90">
              <Plus size={14} /> New split
            </button>
          </>}
        </div>
      </div>

      {/* CREATE */}
      {view === 'create' && (
        <div className="bg-p-panel rounded-xl border border-p-line p-5 space-y-5">
          <h2 className="text-sm font-semibold text-p-fg flex items-center gap-2"><Users size={15} className="text-p-good" /> New Bill Split</h2>
          <p className="text-xs text-p-faint -mt-3">Share one link with all participants. Each person enters their phone number to see their share and pay.</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-p-muted mb-1 uppercase tracking-wide">Title *</label>
              <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Team lunch"
                className="w-full text-sm border border-p-line rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-p-accent/25" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-p-muted mb-1 uppercase tracking-wide">Description</label>
              <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Optional note"
                className="w-full text-sm border border-p-line rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-p-accent/25" />
            </div>
          </div>

          {hasPercentage && (
            <div className="p-3 bg-p-info/10 border border-p-info/25 rounded-lg">
              <label className="block text-[11px] font-semibold text-p-info mb-1 uppercase tracking-wide">Total Bill Amount (TZS) *</label>
              <input type="number" min={0} placeholder="e.g. 50000"
                value={totalAmountMinor || ''}
                onChange={e => setTotalAmountMinor(Math.round(Number(e.target.value)))}
                className="w-full sm:w-56 text-sm border border-p-info/25 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-blue-400 tabular-nums bg-p-panel" />
              <p className="text-[10px] text-blue-500 mt-1">Required when any participant uses a percentage share.</p>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-semibold text-p-muted uppercase tracking-wide">Participants *</label>
              <button onClick={addParticipant} className="text-[11px] text-p-good font-semibold flex items-center gap-1"><Plus size={11} /> Add</button>
            </div>
            <div className="space-y-2">
              {participants.map((p, i) => {
                const isPercent = p.share_type === 'percentage'
                const resolvedAmt = resolveAmountMinor(p)
                return (
                  <div key={i} className="flex items-center gap-2 p-3 bg-p-panel2 rounded-lg flex-wrap sm:flex-nowrap">
                    <span className="text-[10px] font-bold text-p-faint w-5 text-center flex-shrink-0">{i + 1}</span>
                    <input value={p.name} onChange={e => update(i, 'name', e.target.value)} placeholder="Full name"
                      className="flex-1 min-w-[100px] text-xs border border-p-line rounded px-2.5 py-1.5 bg-p-panel focus:outline-none focus:ring-1 focus:ring-p-accent/25" />
                    <input value={p.phone} onChange={e => update(i, 'phone', e.target.value)} placeholder="0712345678"
                      className="flex-1 min-w-[110px] text-xs border border-p-line rounded px-2.5 py-1.5 bg-p-panel focus:outline-none focus:ring-1 focus:ring-p-accent/25" />
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {/* Toggle pill: TZS ↔ % */}
                      <div className="flex items-center bg-p-panel2 rounded-lg p-0.5 border border-p-line gap-0.5">
                        <button onClick={() => !isPercent || toggleShareType(i)}
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-md transition ${!isPercent ? 'bg-p-panel shadow-sm text-p-fg border border-p-line' : 'text-p-faint hover:text-p-fg'}`}>
                          TZS
                        </button>
                        <button onClick={() => isPercent || toggleShareType(i)}
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-md transition ${isPercent ? 'bg-violet-500 shadow-sm text-white' : 'text-p-faint hover:text-p-fg'}`}>
                          %
                        </button>
                      </div>
                      <input type="number" min={0} max={isPercent ? 100 : undefined}
                        placeholder={isPercent ? '0' : '0.00'}
                        value={p.share_value || ''}
                        onChange={e => update(i, 'share_value', Number(e.target.value))}
                        className="w-24 text-xs border border-p-line rounded-lg px-2.5 py-1.5 bg-p-panel focus:outline-none focus:ring-1 focus:ring-p-accent/25 tabular-nums" />
                      {isPercent && resolvedAmt > 0 && (
                        <span className="text-[10px] text-p-faint whitespace-nowrap tabular-nums">= {fmt(resolvedAmt)}</span>
                      )}
                    </div>
                    {participants.length > 2 && (
                      <button onClick={() => removeParticipant(i)} className="text-p-faint hover:text-red-400 transition flex-shrink-0"><X size={13} /></button>
                    )}
                  </div>
                )
              })}
            </div>
            {hasPercentage && (
              <div className={`mt-3 flex items-center gap-3 px-3 py-2 rounded-lg border text-xs font-semibold tabular-nums ${
                totalPct === 100
                  ? 'bg-p-good/10 border-p-good/25 text-p-good'
                  : totalPct > 100
                  ? 'bg-p-bad/10 border-p-bad/25 text-p-bad'
                  : 'bg-p-warn/10 border-p-warn/25 text-p-warn'
              }`}>
                <div className="flex-1 bg-white/60 rounded-full h-1.5 overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${totalPct > 100 ? 'bg-red-400' : totalPct === 100 ? 'bg-p-accent' : 'bg-amber-400'}`}
                    style={{ width: `${Math.min(totalPct, 100)}%` }} />
                </div>
                <span>{totalPct}% of 100%</span>
                {totalPct < 100 && <span className="font-normal opacity-70">{pctShortfall}% remaining</span>}
                {totalPct === 100 && <span>✓</span>}
                {totalPct > 100 && <span>Over by {totalPct - 100}%</span>}
              </div>
            )}
            {!hasPercentage && totalSumMinor > 0 && (
              <p className="mt-2 text-xs text-p-muted tabular-nums">Total: <span className="font-semibold text-p-fg">{fmt(totalSumMinor)}</span></p>
            )}
          </div>

          {createError && <p className="text-xs text-p-bad bg-p-bad/10 border border-p-bad/25 rounded-lg px-3 py-2">{createError}</p>}

          <div className="flex items-center gap-3">
            <button onClick={handleCreate}
              disabled={creating || (hasPercentage && totalPct !== 100)}
              title={hasPercentage && totalPct !== 100 ? `Percentages must reach 100% (currently ${totalPct}%)` : undefined}
              className="flex items-center gap-2 text-sm font-semibold text-p-accent-ink bg-p-accent hover:brightness-95 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2 rounded-lg transition">
              {creating ? <><Loader2 size={13} className="animate-spin" /> Creating…</> : <><QrCode size={14} /> Generate shared link</>}
            </button>
            <button onClick={() => setView('list')} className="text-sm text-p-muted">Cancel</button>
          </div>
        </div>
      )}

      {/* DETAIL */}
      {view === 'detail' && detail && (
        <div className="space-y-4">
          {/* Bill info */}
          <div className="rounded-2xl border border-p-line bg-p-panel p-6 shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
            <div className="flex items-start justify-between mb-3">
              <div>
                <h2 className="text-[22px] font-semibold tracking-tight text-p-fg">{detail.title}</h2>
                {detail.description && <p className="text-xs text-p-faint mt-0.5">{detail.description}</p>}
              </div>
              <StatusPill status={detail.status} />
            </div>
            {(() => {
              const total = Number(detail.total_amount_minor) || 0
              const collected = (detail.participants ?? []).filter((x: any) => x.status === 'paid').reduce((sum: number, x: any) => sum + (Number(x.amount_minor) || 0), 0)
              const pct = total ? Math.min(100, Math.round((collected / total) * 100)) : 0
              return (
                <div className="mb-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[17px] font-semibold tabular-nums text-p-fg">{fmt(collected)} collected</p>
                    <p className="text-sm text-p-muted tabular-nums">of {fmt(total)}</p>
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-p-soft">
                    <div className="h-full rounded-full bg-p-accent" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })()}
            <div className="flex flex-wrap gap-4 text-xs text-p-muted mb-4">
              <span>Total: <span className="font-semibold text-p-fg tabular-nums">{fmt(Number(detail.total_amount_minor))}</span></span>
              <span>{detail.participants?.length ?? 0} participants</span>
              <span>Created {new Date(detail.created_at).toLocaleDateString()}</span>
            </div>

            {/* One shared QR + link */}
            {paymentUrl && (
              <div className="flex flex-col sm:flex-row gap-4 items-start p-4 bg-p-panel2 rounded-xl border border-p-line">
                <QRImg url={paymentUrl} size={140} />
                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-[11px] font-bold text-p-muted uppercase tracking-wide">Shared payment link</p>
                  <p className="text-[11px] text-p-faint">Share this link or QR with everyone. Each person enters their phone number to see and pay their share.</p>
                  <div className="flex items-center gap-2 bg-p-panel rounded-lg px-3 py-2 border border-p-line">
                    <span className="text-xs text-p-ink2 truncate flex-1 font-mono">{paymentUrl}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CopyBtn text={paymentUrl} />
                    <a href={paymentUrl} target="_blank" rel="noreferrer"
                      className="flex items-center gap-1 text-[11px] text-p-muted border border-p-line px-2.5 py-1.5 rounded-lg hover:bg-p-panel transition font-medium">
                      <ExternalLink size={11} /> Preview
                    </a>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 mt-4">
              <button onClick={() => openDetail(detail.id)} disabled={detailLoading}
                className="flex items-center gap-1.5 text-xs text-p-muted border border-p-line px-3 py-1.5 rounded-lg hover:bg-p-panel2 transition">
                <RefreshCw size={12} className={detailLoading ? 'animate-spin' : ''} /> Refresh status
              </button>
              {detail.status === 'pending' && (
                <button onClick={() => cancelSplit(detail.id)}
                  className="flex items-center gap-1.5 text-xs text-p-bad border border-p-bad/25 px-3 py-1.5 rounded-lg hover:bg-p-bad/10 transition">
                  <Trash2 size={12} /> Cancel split
                </button>
              )}
            </div>
          </div>

          {/* Participant statuses */}
          <div className="bg-p-panel rounded-xl border border-p-line overflow-hidden">
            <div className="px-4 py-3 border-b border-p-line">
              <p className="text-xs font-semibold text-p-ink2">Participants</p>
            </div>
            <div className="divide-y divide-p-line">
              {(detail.participants || []).map((p: any) => {
                const label = p.display_name || p.name
                const shareLabel = p.share_type === 'percentage' && p.share_value
                  ? `${p.share_value}%`
                  : null
                return (
                  <div key={p.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="w-7 h-7 rounded-full bg-p-panel2 flex items-center justify-center flex-shrink-0 text-[11px] font-bold text-p-muted">
                      {label?.[0]?.toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-p-fg">{label}</p>
                      <p className="text-[11px] text-p-faint">{p.phone}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-medium text-p-ink2 tabular-nums">{fmt(Number(p.amount_minor))}</p>
                      {shareLabel && <p className="text-[10px] text-violet-500 font-semibold">{shareLabel}</p>}
                      {Number(p.paid_minor) > 0 && Number(p.paid_minor) < Number(p.amount_minor) && (
                        <p className="text-[10px] text-amber-500">Paid {fmt(Number(p.paid_minor))}</p>
                      )}
                    </div>
                    <StatusPill status={p.status} />
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* LIST */}
      {view === 'list' && (
        <div className="space-y-3">
          {loading ? (
            <div className="space-y-3">{[0, 1, 2].map(i => <div key={i} className="h-24 animate-pulse rounded-2xl border border-p-line bg-p-panel" />)}</div>
          ) : splits.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-p-line bg-p-panel py-16 text-center px-5">
              <p className="text-p-fg font-semibold text-sm mb-1">No bill splits yet</p>
              <p className="text-p-muted text-xs mb-5">Create one to generate a shared payment link.</p>
              <button onClick={() => setView('create')} className="flex items-center gap-2 rounded-full bg-p-accent px-5 py-2.5 text-sm font-semibold text-p-accent-ink transition hover:opacity-90">
                <Plus size={14} /> Create bill split
              </button>
            </div>
          ) : (
            splits.map((s: any) => {
              const total = Number(s.participant_count) || 0
              const paid = Number(s.paid_count) || 0
              const pct = total ? Math.round((paid / total) * 100) : 0
              const pillLabel = s.status === 'cancelled' ? 'Cancelled' : s.status === 'completed' ? 'Completed' : paid > 0 ? `${paid} of ${total} paid` : 'Waiting'
              const pillCls = s.status === 'cancelled' ? 'bg-p-soft text-p-muted' : s.status === 'completed' ? 'bg-p-good/10 text-p-good' : 'bg-p-warn/15 text-p-warn'
              return (
                <div key={s.id} className="rounded-2xl border border-p-line bg-p-panel p-5 shadow-[0_2px_8px_rgba(10,20,15,0.04)] transition hover:bg-p-soft/40">
                  <button onClick={() => openDetail(s.id)} disabled={detailLoading} className="w-full text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-p-accent/20 rounded-xl">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[15px] font-semibold text-p-fg truncate">{s.title}</p>
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${pillCls}`}>{pillLabel}</span>
                    </div>
                    <p className="mt-1 text-xs text-p-muted tabular-nums">{fmt(Number(s.total_amount_minor))} · {total} {total === 1 ? 'person' : 'people'}</p>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-p-soft">
                      <div className="h-full rounded-full bg-p-accent transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </button>
                  {s.status === 'pending' && (
                    <div className="mt-3 flex justify-end">
                      <button onClick={() => cancelSplit(s.id)} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-p-bad hover:bg-p-bad/10">
                        <Trash2 size={12} /> Cancel split
                      </button>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
    </Layout>
  )
}

import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { api } from '../api'
import { Plus, Search, Copy, Pencil, Send, CheckCircle2, Trash2 } from 'lucide-react'

type Tab = 'ALL' | 'DRAFT' | 'SENT' | 'PAID' | 'OVERDUE'
const TABS: { value: Tab; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SENT', label: 'Sent' },
  { value: 'PAID', label: 'Paid' },
  { value: 'OVERDUE', label: 'Overdue' },
]
const DAY = 86_400_000

const fmt = (amount: number, currency = 'TZS') => `${currency} ${Number(amount).toLocaleString('en-US')}`
const shortDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—')

function StatusPill({ inv }: { inv: any }) {
  const cfg: Record<string, { label: string; cls: string }> = {
    DRAFT: { label: 'Draft', cls: 'bg-p-soft text-p-muted' },
    SENT: { label: 'Sent', cls: 'bg-p-info/10 text-p-info' },
    PAID: { label: 'Paid', cls: 'bg-p-good/10 text-p-good' },
    OVERDUE: { label: 'Overdue', cls: 'bg-p-bad/10 text-p-bad' },
    CANCELLED: { label: 'Cancelled', cls: 'bg-p-soft text-p-faint' },
  }
  const c = cfg[inv.status] ?? cfg.DRAFT
  const late = inv.status === 'OVERDUE' && inv.due_date ? Math.max(0, Math.floor((Date.now() - Date.parse(inv.due_date)) / DAY)) : 0
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${c.cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {inv.status === 'OVERDUE' && late ? `${late} days overdue` : c.label}
    </span>
  )
}

export function InvoicesPage() {
  const navigate = useNavigate()
  const [invoices, setInvoices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('ALL')
  const [search, setSearch] = useState('')
  const [copied, setCopied] = useState<string | null>(null)
  const [acting, setActing] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    api.invoices({})
      .then((d: any) => setInvoices(d.data || []))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { ALL: invoices.length, DRAFT: 0, SENT: 0, PAID: 0, OVERDUE: 0 }
    for (const i of invoices) if (i.status in c) c[i.status as Tab] += 1
    return c
  }, [invoices])

  const shown = useMemo(() => {
    const s = search.trim().toLowerCase()
    return invoices
      .filter(i => tab === 'ALL' || i.status === tab)
      .filter(i => !s || `${i.invoice_number} ${i.customer_name ?? ''} ${i.customer_email ?? ''}`.toLowerCase().includes(s))
  }, [invoices, tab, search])

  const outstanding = invoices.filter(i => ['SENT', 'OVERDUE'].includes(i.status))
  const paid = invoices.filter(i => i.status === 'PAID')
  const overdue = invoices.filter(i => i.status === 'OVERDUE')
  const overdueLate = overdue.reduce((m, i) => Math.max(m, i.due_date ? Math.floor((Date.now() - Date.parse(i.due_date)) / DAY) : 0), 0)
  const paidDays = paid.filter(i => i.paid_at && (i.sent_at || i.created_at)).map(i => (Date.parse(i.paid_at) - Date.parse(i.sent_at || i.created_at)) / DAY)
  const avgDays = paidDays.length ? paidDays.reduce((s, x) => s + x, 0) / paidDays.length : null

  const copyLink = (url: string, id: string) => {
    navigator.clipboard.writeText(url)
    setCopied(id)
    setTimeout(() => setCopied(null), 2000)
  }

  const act = async (id: string, fn: () => Promise<any>) => {
    setActing(id)
    try {
      const updated = await fn()
      setInvoices(prev => prev.map(inv => (inv.id === id ? updated : inv)))
    } catch (e: any) { alert(e.message) }
    finally { setActing(null) }
  }

  const deleteInvoice = async (id: string, num: string) => {
    if (!confirm(`Delete invoice ${num}?`)) return
    setActing(id)
    try {
      await api.deleteInvoice(id)
      setInvoices(prev => prev.filter(inv => inv.id !== id))
    } catch (e: any) { alert(e.message) }
    finally { setActing(null) }
  }

  return (
    <Layout>
      <div className="px-4 sm:px-8 pt-8 pb-2">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em] text-p-fg">Invoices</h1>
            <p className="mt-1.5 text-[15px] text-p-muted">Create, send and track invoices. Customers pay by mobile money or card from the invoice.</p>
          </div>
          <button onClick={() => navigate('/invoices/new')}
            className="flex items-center gap-2 rounded-full bg-p-accent px-5 py-2.5 text-sm font-semibold text-p-accent-ink shadow-[0_2px_8px_rgba(14,186,129,0.25)] transition hover:opacity-90">
            <Plus size={15} /> New invoice
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Tile label="Outstanding" value={fmt(outstanding.reduce((s, i) => s + Number(i.total_amount), 0))} sub={`${outstanding.length} ${outstanding.length === 1 ? 'invoice' : 'invoices'} waiting`} />
          <Tile label="Collected" value={fmt(paid.reduce((s, i) => s + Number(i.total_amount), 0))} sub={`${paid.length} ${paid.length === 1 ? 'invoice' : 'invoices'} paid`} />
          <Tile label="Overdue" value={`${overdue.length} ${overdue.length === 1 ? 'invoice' : 'invoices'}`} sub={overdue.length ? `${fmt(overdue.reduce((s, i) => s + Number(i.total_amount), 0))} · ${overdueLate} days late` : 'Nothing overdue'} />
          <Tile label="Average time to pay" value={avgDays === null ? '—' : `${avgDays.toFixed(1)} days`} sub="from sent to paid" />
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Invoice status" className="flex gap-1 overflow-x-auto rounded-full bg-p-soft p-1">
            {TABS.map(t => (
              <button key={t.value} role="tab" aria-selected={tab === t.value} onClick={() => setTab(t.value)}
                className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition ${tab === t.value ? 'bg-p-surface text-p-fg shadow-[0_1px_2px_rgba(10,20,15,0.08)]' : 'text-p-muted hover:text-p-fg'}`}>
                {t.label}
                <span className="rounded-full bg-p-soft px-1.5 text-xs tabular-nums text-p-muted">{counts[t.value]}</span>
              </button>
            ))}
          </div>
          <label className="relative flex w-full items-center sm:w-72">
            <Search size={15} className="pointer-events-none absolute left-4 text-p-faint" />
            <input aria-label="Search invoices" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search invoices or customers"
              className="h-10 w-full rounded-full border border-p-line bg-p-surface pl-10 pr-4 text-sm outline-none placeholder:text-p-faint focus:border-p-accent focus:ring-4 focus:ring-p-accent/15" />
          </label>
        </div>
      </div>

      <div className="px-4 sm:px-8 py-6">
        <section className="overflow-hidden rounded-2xl border border-p-line bg-p-panel shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
          {loading ? (
            <div className="space-y-3 p-6">{[0, 1, 2, 3].map(i => <div key={i} className="h-12 animate-pulse rounded-lg bg-p-soft" />)}</div>
          ) : invoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <p className="text-sm font-medium text-p-fg">No invoices yet</p>
              <p className="mt-1 text-xs text-p-muted">Create your first invoice to get paid faster</p>
              <button onClick={() => navigate('/invoices/new')} className="mt-5 rounded-full bg-p-accent px-5 py-2.5 text-sm font-semibold text-p-accent-ink transition hover:opacity-90">Create invoice</button>
            </div>
          ) : shown.length === 0 ? (
            <p className="py-16 text-center text-sm text-p-muted">No invoices match.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-p-soft">
                  <tr>
                    <th className="px-5 py-3 pl-6 text-left text-xs font-medium text-p-faint">Invoice</th>
                    <th className="px-5 py-3 text-left text-xs font-medium text-p-faint">Customer</th>
                    <th className="px-5 py-3 text-right text-xs font-medium text-p-faint">Amount</th>
                    <th className="px-5 py-3 text-left text-xs font-medium text-p-faint">Status</th>
                    <th className="px-5 py-3 text-left text-xs font-medium text-p-faint">Issued</th>
                    <th className="px-5 py-3 text-left text-xs font-medium text-p-faint">Due</th>
                    <th className="px-5 py-3 pr-6 text-right text-xs font-medium text-p-faint"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map(inv => {
                    const isActing = acting === inv.id
                    return (
                      <tr key={inv.id} className="border-t border-p-line transition hover:bg-p-soft/60">
                        <td className="whitespace-nowrap py-4 pl-6 pr-5 font-mono text-xs text-p-fg">
                          <button onClick={() => navigate(`/invoices/${inv.id}`)} className="hover:underline">{inv.invoice_number}</button>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-medium">{inv.customer_name}</p>
                          {inv.customer_email && <p className="text-xs text-p-faint">{inv.customer_email}</p>}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums">{fmt(inv.total_amount, inv.currency)}</td>
                        <td className="whitespace-nowrap px-5 py-4"><StatusPill inv={inv} /></td>
                        <td className="whitespace-nowrap px-5 py-4 text-p-muted tabular-nums">{inv.status === 'DRAFT' ? '—' : shortDate(inv.sent_at || inv.created_at)}</td>
                        <td className="whitespace-nowrap px-5 py-4 text-p-muted tabular-nums">{shortDate(inv.due_date)}</td>
                        <td className="whitespace-nowrap py-4 pr-6 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {inv.status === 'DRAFT' && (
                              <>
                                <button onClick={() => navigate(`/invoices/${inv.id}/edit`)} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-p-muted hover:bg-p-soft hover:text-p-fg"><Pencil size={13} /> Edit</button>
                                <button onClick={() => act(inv.id, () => api.sendInvoice(inv.id))} disabled={isActing} className="flex items-center gap-1.5 rounded-full border border-p-line bg-p-surface px-3 py-1.5 text-sm font-medium hover:bg-p-soft disabled:opacity-40"><Send size={13} /> Send</button>
                                <button onClick={() => deleteInvoice(inv.id, inv.invoice_number)} disabled={isActing} title="Delete" aria-label="Delete invoice" className="rounded-full p-1.5 text-p-muted hover:bg-p-bad/10 hover:text-p-bad disabled:opacity-40"><Trash2 size={14} /></button>
                              </>
                            )}
                            {['SENT', 'OVERDUE'].includes(inv.status) && inv.payment_link_url && (
                              <>
                                <button onClick={() => copyLink(inv.payment_link_url, inv.id)} className="flex items-center gap-1.5 rounded-full border border-p-line bg-p-surface px-3 py-1.5 text-sm font-medium hover:bg-p-soft">
                                  {copied === inv.id ? <CheckCircle2 size={13} className="text-p-good" /> : <Copy size={13} />} {copied === inv.id ? 'Copied' : 'Copy link'}
                                </button>
                                <button onClick={() => act(inv.id, () => api.markInvoicePaid(inv.id))} disabled={isActing} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-p-good hover:bg-p-good/10 disabled:opacity-40"><CheckCircle2 size={13} /> Mark paid</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {!loading && shown.length > 0 && (
            <footer className="border-t border-p-line px-6 py-4 text-sm text-p-muted tabular-nums">Showing {shown.length} of {invoices.length}</footer>
          )}
        </section>
      </div>
    </Layout>
  )
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <section className="rounded-2xl border border-p-line bg-p-panel p-5 shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
      <p className="text-[13px] text-p-muted">{label}</p>
      <p className="mt-2 text-[24px] font-semibold tracking-tight tabular-nums text-p-fg">{value}</p>
      <p className="mt-1 text-xs text-p-faint">{sub}</p>
    </section>
  )
}

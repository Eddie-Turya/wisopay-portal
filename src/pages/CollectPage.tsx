import { tr } from '../z/i18n'
import { useState, useRef, useEffect } from 'react'
import { Layout } from '../components/Layout'
import { api } from '../api'
import { useEnv } from '../context/EnvContext'
import {
  Smartphone, Link2, CheckCircle2, XCircle, Loader2,
  Copy, Check, Clock, BookUser, Wallet, ArrowRight, Zap, CreditCard, ExternalLink,
} from 'lucide-react'

type Contact = { id: string; name: string; phone: string }
type PushState = 'idle' | 'loading' | 'pending' | 'unconfirmed' | 'success' | 'failed'

function formatTZS(minor: number) {
  return `TZS ${minor.toLocaleString('en-TZ', { maximumFractionDigits: 0 })}`
}

// ── Shared push logic ─────────────────────────────────────────────────────────

function usePushCard(apiFn: (body: any) => Promise<any>, mode: 'live' | 'sandbox') {
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [state, setState] = useState<PushState>('idle')
  const [error, setError] = useState('')
  const [successAmount, setSuccessAmount] = useState(0)
  const [contacts, setContacts] = useState<Contact[]>([])
  const [saveName, setSaveName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    api.getContacts().then((r: any) => setContacts(r.contacts || [])).catch(() => {})
  }, [])

  function stopPoll() {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
  }

  async function send() {
    if (!phone.trim() || !amount) { setError('Phone and amount are required'); return }
    const amountMinor = Math.round(parseFloat(amount))
    if (amountMinor < 200) { setError('Minimum amount is TZS 200'); return }
    setError(''); setState('loading'); stopPoll()
    try {
      const res = await apiFn({ phone: phone.trim(), amount_minor: amountMinor, description: desc || undefined, envType: mode })
      setState('pending')
      const paymentId = res.payment_id
      let attempts = 0
      pollRef.current = setInterval(async () => {
        attempts++
        // No answer yet is not a failure: the customer can still approve, so don't invite a second charge.
        if (attempts > 60) { stopPoll(); setState('unconfirmed'); return }
        try {
          const s = await api.collectStatus(paymentId)
          const status = (s.status || '').toUpperCase()
          if (status === 'COMPLETED') {
            stopPoll(); setSuccessAmount(amountMinor); setState('success')
          } else if (['FAILED', 'CANCELLED', 'EXPIRED'].includes(status)) {
            stopPoll(); setError('Payment declined or cancelled.'); setState('failed')
          }
        } catch (_) {}
      }, 3000)
    } catch (e: any) {
      setState('failed'); setError(e.message || 'Failed to send request')
    }
  }

  async function saveContact() {
    if (!saveName.trim() || !phone.trim()) return
    setSaving(true)
    try {
      const contact = await api.saveContact(saveName.trim(), phone.trim())
      setContacts(prev => [...prev.filter(c => c.phone !== contact.phone), contact].sort((a, b) => a.name.localeCompare(b.name)))
      setSaved(true)
    } catch (_) {}
    setSaving(false)
  }

  function reset() {
    stopPoll(); setState('idle'); setError(''); setSaveName(''); setSaved(false)
  }

  const matchedContact = contacts.find(c => c.phone === phone.trim())
  const alreadySaved = !!matchedContact

  return { phone, setPhone, amount, setAmount, desc, setDesc, state, error, successAmount, contacts, saveName, setSaveName, saving, saved, alreadySaved, matchedContact, send, saveContact, reset }
}

// ── Field component ───────────────────────────────────────────────────────────

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <label className="text-[13px] font-medium text-p-fg">{label}</label>
        {hint && <span className="text-xs text-p-muted">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

function inputCls(_accent: string) {
  return `w-full h-12 px-4 text-sm border border-p-line rounded-xl bg-p-soft text-p-fg placeholder:text-p-faint focus:outline-none focus:border-p-accent focus:ring-4 focus:ring-p-accent/15 transition-all`
}

// ── Accent types ──────────────────────────────────────────────────────────────

type AccentSet = { ring: string; btn: string; pulseBg: string; spinnerText: string; gradient: string }

// ── Push form ─────────────────────────────────────────────────────────────────

function PushForm({ hook, accent, listId, buttonLabel, pushType }: {
  hook: ReturnType<typeof usePushCard>
  accent: AccentSet
  listId: string
  buttonLabel: string
  pushType: 'ussd' | 'pesa'
}) {
  const { phone, setPhone, amount, setAmount, desc, setDesc, state, error, successAmount, contacts, saveName, setSaveName, saving, saved, alreadySaved, matchedContact, send, saveContact, reset } = hook

  if (state === 'success') {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-6">
        <div className="w-20 h-20 rounded-full bg-p-good/10 flex items-center justify-center">
          <CheckCircle2 size={38} className="text-p-good" />
        </div>
        <div className="space-y-1">
          <p className="text-3xl font-bold text-p-fg tabular-nums tracking-tight">{formatTZS(successAmount)}</p>
          <p className="text-sm text-p-faint">Received from <span className="font-semibold text-p-ink2">{phone}</span></p>
        </div>

        {!alreadySaved && !saved ? (
          <div className="w-full max-w-sm bg-p-panel2 rounded-2xl p-5 text-left border border-p-line">
            <p className="text-xs font-semibold text-p-faint uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <BookUser size={11} /> Save customer
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={saveName}
                onChange={e => setSaveName(e.target.value)}
                placeholder="Customer name"
                onKeyDown={e => e.key === 'Enter' && saveContact()}
                className="flex-1 px-3.5 py-2.5 text-sm border border-p-line rounded-xl bg-p-panel focus:outline-none focus:ring-2 focus:ring-gray-300 placeholder:text-p-faint transition-all"
              />
              <button
                onClick={saveContact}
                disabled={saving || !saveName.trim()}
                className="px-5 py-2.5 text-sm font-bold text-white bg-gray-800 rounded-xl hover:bg-gray-900 disabled:opacity-40 transition-colors flex items-center gap-1.5"
              >
                {saving ? <Loader2 size={13} className="animate-spin" /> : 'Save'}
              </button>
            </div>
          </div>
        ) : saved ? (
          <p className="text-sm font-medium text-p-good flex items-center gap-1.5">
            <Check size={15} /> Saved to contacts
          </p>
        ) : (
          <p className="text-sm text-p-faint flex items-center gap-1.5">
            <BookUser size={13} /> {matchedContact?.name}
          </p>
        )}

        <button onClick={reset} className="flex items-center gap-2 text-sm font-semibold text-p-muted hover:text-p-fg transition-colors group">
          New collection <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
    )
  }

  if (state === 'pending') {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-5">
        <div className={`w-20 h-20 rounded-full ${accent.pulseBg} flex items-center justify-center`}>
          <Loader2 size={32} className={`${accent.spinnerText} animate-spin`} />
        </div>
        <div className="space-y-1">
          <p className="text-base font-bold text-p-fg">Waiting for payment</p>
          <p className="text-sm text-p-faint">
            {pushType === 'pesa' ? 'Push notification sent to' : 'USSD prompt sent to'}{' '}
            <span className="font-semibold text-p-ink2">{phone}</span>
          </p>
        </div>
        <p className="text-xs text-p-faint max-w-xs leading-relaxed">
          Ask the customer to approve the {pushType === 'pesa' ? 'in-app notification' : 'USSD prompt'} on their phone
        </p>
        <button onClick={reset} className="text-xs text-p-faint hover:text-p-fg underline underline-offset-2 transition-colors">Cancel</button>
      </div>
    )
  }

  if (state === 'unconfirmed') {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-5">
        <div className="w-20 h-20 rounded-full bg-p-warn/10 flex items-center justify-center">
          <Loader2 size={32} className="text-p-warn" />
        </div>
        <div className="space-y-1 max-w-sm">
          <p className="text-base font-bold text-p-fg">No answer yet</p>
          <p className="text-sm text-p-muted leading-relaxed">
            The customer may still approve this payment. Check Payments before you send another request, so they are not charged twice.
          </p>
        </div>
        <a href="/portal/payments" className="text-sm font-semibold text-p-green-ink underline underline-offset-2">Check Payments</a>
        <button onClick={reset} className="text-xs text-p-faint hover:text-p-fg underline underline-offset-2 transition-colors">New collection</button>
      </div>
    )
  }

  if (state === 'failed') {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-5">
        <div className="w-20 h-20 rounded-full bg-p-bad/10 flex items-center justify-center">
          <XCircle size={34} className="text-red-400" />
        </div>
        <div className="space-y-1">
          <p className="text-base font-bold text-p-fg">Payment failed</p>
          {error && <p className="text-sm text-p-bad max-w-xs">{error}</p>}
        </div>
        <button onClick={reset} className={`px-7 py-3 text-sm font-bold text-white rounded-xl transition-all shadow-sm ${accent.btn}`}>
          Try again
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="text-sm text-p-bad bg-p-bad/10 border border-p-bad/25 rounded-xl px-4 py-3">{error}</div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2 sm:col-span-1">
          <Field label="Customer phone">
            <div>
              <input
                type="tel"
                list={listId}
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="0712 345 678"
                className={inputCls(accent.ring)}
              />
              {contacts.length > 0 && (
                <datalist id={listId}>
                  {contacts.map(c => <option key={c.id} value={c.phone} label={c.name} />)}
                </datalist>
              )}
              {matchedContact && (
                <p className="text-xs text-p-faint mt-1.5 flex items-center gap-1">
                  <BookUser size={10} /> {matchedContact.name}
                </p>
              )}
            </div>
          </Field>
        </div>

        <div className="col-span-2 sm:col-span-1">
          <Field label="Amount" hint="TZS">
            <input
              type="number"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              placeholder="10,000"
              min="200"
              className={inputCls(accent.ring)}
            />
          </Field>
        </div>
      </div>

      <Field label="Description" hint="optional">
        <input
          type="text"
          value={desc}
          onChange={e => setDesc(e.target.value)}
          placeholder="Invoice #001, School fees, Rent…"
          className={inputCls(accent.ring)}
        />
      </Field>

      <button
        onClick={send}
        disabled={state === 'loading'}
        className="w-full flex items-center justify-center gap-2.5 h-12 text-sm font-semibold text-p-accent-ink rounded-full bg-p-accent disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-[0_2px_8px_rgba(14,186,129,0.25)] hover:opacity-90 active:scale-[0.99]"
      >
        {state === 'loading'
          ? <><Loader2 size={16} className="animate-spin" /> Sending…</>
          : <><Zap size={15} /> {buttonLabel}</>}
      </button>
    </div>
  )
}

// ── Link form ─────────────────────────────────────────────────────────────────

function LinkForm({ mode }: { mode: 'live' | 'sandbox' }) {
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [expires, setExpires] = useState('24')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ url: string; amount_minor: number; description?: string; expires_at?: string } | null>(null)
  const [copied, setCopied] = useState(false)

  async function generate() {
    if (!amount) { setError('Amount is required'); return }
    const amountMinor = Math.round(parseFloat(amount))
    if (amountMinor < 200) { setError('Minimum amount is TZS 200'); return }
    setError(''); setLoading(true)
    try {
      setResult(await api.createPaymentLink({ amount_minor: amountMinor, description: desc || undefined, expires_in_hours: parseInt(expires), envType: mode }))
    } catch (e: any) { setError(e.message || 'Failed to generate link') }
    finally { setLoading(false) }
  }

  function copy() {
    if (!result?.url) return
    navigator.clipboard.writeText(result.url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500) })
  }

  const blueRing = 'focus:ring-blue-500/20 focus:border-blue-400'

  if (result) {
    return (
      <div className="space-y-5">
        <div className="flex items-start gap-3 bg-p-good/10 border border-p-good/25 rounded-2xl px-5 py-4">
          <CheckCircle2 size={18} className="text-p-good mt-0.5 flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-p-good">
              {formatTZS(result.amount_minor)}{result.description ? ` · ${result.description}` : ''}
            </p>
            {result.expires_at && (
              <p className="text-xs text-p-good flex items-center gap-1 mt-0.5">
                <Clock size={10} /> Expires {new Date(result.expires_at).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
            )}
          </div>
        </div>

        <Field label="Share this link">
          <div className="flex gap-2">
            <input
              readOnly
              value={result.url}
              onClick={e => (e.target as HTMLInputElement).select()}
              className="flex-1 min-w-0 px-4 py-3 text-xs font-mono border border-p-line rounded-xl bg-p-panel2 text-p-ink2 select-all"
            />
            <button
              onClick={copy}
              className={`flex items-center gap-1.5 px-5 py-3 text-sm font-bold rounded-xl border transition-all flex-shrink-0 ${
                copied
                  ? 'bg-p-good/10 border-p-good/25 text-p-good'
                  : 'bg-p-panel border-p-line text-p-ink2 hover:bg-p-panel2 hover:border-p-line'
              }`}
            >
              {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}
            </button>
          </div>
        </Field>

        <button
          onClick={() => { setResult(null); setAmount(''); setDesc(''); setExpires('24') }}
          className="w-full py-3.5 text-sm font-bold text-p-info bg-p-info/10 rounded-xl hover:bg-p-info/10 transition-colors flex items-center justify-center gap-2 group"
        >
          Generate another <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {error && <div className="text-sm text-p-bad bg-p-bad/10 border border-p-bad/25 rounded-xl px-4 py-3">{error}</div>}

      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2 sm:col-span-1">
          <Field label="Amount" hint="TZS">
            <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="10,000" min="200"
              className={inputCls(blueRing)} />
          </Field>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <Field label="Expires after">
            <select value={expires} onChange={e => setExpires(e.target.value)}
              className={`${inputCls(blueRing)} text-p-ink2 bg-p-panel`}>
              <option value="1">1 hour</option>
              <option value="6">6 hours</option>
              <option value="24">24 hours</option>
              <option value="72">3 days</option>
              <option value="168">7 days</option>
            </select>
          </Field>
        </div>
      </div>

      <Field label="Description" hint="optional">
        <input type="text" value={desc} onChange={e => setDesc(e.target.value)}
          placeholder="School fees · Term 2, Invoice #12…"
          className={inputCls(blueRing)} />
      </Field>

      <button onClick={generate} disabled={loading}
        className="w-full flex items-center justify-center gap-2.5 py-3.5 text-sm font-bold text-white rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm hover:shadow-md active:scale-[0.99] bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700">
        {loading ? <><Loader2 size={16} className="animate-spin" /> Generating…</> : <><Link2 size={15} /> Generate Payment Link</>}
      </button>
    </div>
  )
}

// ── Card form ────────────────────────────────────────────────────────────────

type CardState = 'idle' | 'loading' | 'ready' | 'success' | 'failed'

function CardForm({ mode }: { mode: 'live' | 'sandbox' }) {
  const [available, setAvailable] = useState<boolean | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [sendSms, setSendSms] = useState(true)
  const [state, setState] = useState<CardState>('idle')
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ payment_id: string; checkout_url: string; sms_sent: boolean; amount_minor: number } | null>(null)
  const [copied, setCopied] = useState(false)
  const poll = useRef<ReturnType<typeof setInterval> | null>(null)
  const accent = ACCENTS.card

  useEffect(() => {
    api.collectOptions().then(o => setAvailable(o.card)).catch(() => setAvailable(false))
    return () => { if (poll.current) clearInterval(poll.current) }
  }, [])

  const stop = () => { if (poll.current) { clearInterval(poll.current); poll.current = null } }
  const reset = () => { stop(); setState('idle'); setError(''); setResult(null); setCopied(false) }

  const start = async () => {
    const amountMinor = parseInt(amount)
    if (!amountMinor || amountMinor < 200) { setError('Minimum amount is TZS 200'); return }
    if (name.trim().length < 2) { setError("Enter the customer's name"); return }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError("Enter the customer's email (the bank sends the receipt there)"); return }
    if (phone.replace(/\D/g, '').length < 9) { setError("Enter the customer's phone number"); return }
    setError(''); setState('loading')
    try {
      const r = await api.collectCard({ amount_minor: amountMinor, name: name.trim(), email: email.trim(), phone: phone.trim(), description: desc.trim() || undefined, send_sms: sendSms, envType: mode })
      setResult(r)
      setState('ready')
      stop()
      poll.current = setInterval(async () => {
        try {
          const s = await api.collectStatus(r.payment_id)
          if (s.status === 'COMPLETED') { stop(); setState('success') }
          else if (['FAILED', 'CANCELLED', 'TIMEOUT'].includes(s.status)) { stop(); setState('failed'); setError('The card payment did not go through.') }
        } catch { /* keep polling */ }
      }, 4000)
    } catch (e: any) {
      setState('idle')
      setError(e?.message || 'Could not start the card payment')
    }
  }

  if (available === null) {
    return <div className="flex justify-center py-10"><Loader2 size={22} className="animate-spin text-p-faint" /></div>
  }
  if (!available) {
    return (
      <div className="flex flex-col items-center text-center py-8 gap-3">
        <div className="w-14 h-14 rounded-full bg-p-panel2 flex items-center justify-center"><CreditCard size={24} className="text-p-faint" /></div>
        <p className="text-base font-bold text-p-fg">Card payments are coming soon</p>
        <p className="text-sm text-p-faint max-w-sm">WisoPay is switching card payments on. Until then, collect with USSD Push or a payment link.</p>
      </div>
    )
  }

  if (state === 'success' && result) {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-5">
        <div className="w-20 h-20 rounded-full bg-p-good/10 flex items-center justify-center"><CheckCircle2 size={38} className="text-p-good" /></div>
        <div className="space-y-1">
          <p className="text-3xl font-bold text-p-fg tabular-nums tracking-tight">{formatTZS(result.amount_minor)}</p>
          <p className="text-sm text-p-faint">Paid by card · <span className="font-semibold text-p-ink2">{name}</span></p>
        </div>
        <button onClick={() => { reset(); setName(''); setEmail(''); setPhone(''); setAmount(''); setDesc('') }} className="flex items-center gap-2 text-sm font-semibold text-p-muted hover:text-p-fg transition-colors group">
          New collection <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
    )
  }

  if (state === 'failed') {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-5">
        <div className="w-20 h-20 rounded-full bg-p-bad/10 flex items-center justify-center"><XCircle size={34} className="text-red-400" /></div>
        <div className="space-y-1">
          <p className="text-base font-bold text-p-fg">Payment not completed</p>
          {error && <p className="text-sm text-p-bad max-w-xs">{error}</p>}
        </div>
        <button onClick={reset} className={`px-7 py-3 text-sm font-bold text-white rounded-xl transition-all shadow-sm bg-gradient-to-r ${accent.btn}`}>Try again</button>
      </div>
    )
  }

  if (state === 'ready' && result) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <Loader2 size={18} className="animate-spin text-p-faint flex-shrink-0" />
          <div>
            <p className="text-sm font-bold text-p-fg">Waiting for {name} to pay {formatTZS(result.amount_minor)}</p>
            <p className="text-xs text-p-faint">{result.sms_sent ? `We texted the card link to ${phone}. ` : ''}This page updates when the payment is done.</p>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-p-panel2 rounded-xl px-3.5 py-3 border border-p-line">
          <span className="flex-1 truncate font-mono text-xs text-p-ink2">{result.checkout_url}</span>
          <button
            onClick={() => { void navigator.clipboard.writeText(result.checkout_url); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
            className="flex items-center gap-1.5 text-xs font-semibold text-p-muted hover:text-p-fg px-2 py-1 rounded-lg"
          >
            {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a href={result.checkout_url} target="_blank" rel="noreferrer" className={`flex items-center justify-center gap-2 py-3 text-sm font-bold text-white rounded-xl bg-gradient-to-r ${accent.gradient}`}>
            <ExternalLink size={15} /> Open card page
          </a>
          <button onClick={reset} className="py-3 text-sm font-semibold text-p-muted rounded-xl border border-p-line hover:bg-p-panel2">Cancel</button>
        </div>
        <p className="text-xs text-p-faint">Customer with you? Open the card page on this device and hand it to them. Card details go only to Selcom.</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {error && <div className="text-sm text-p-bad bg-p-bad/10 border border-p-bad/25 rounded-xl px-4 py-3">{error}</div>}
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2 sm:col-span-1">
          <Field label="Customer name"><input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Asha Mushi" autoComplete="off" className={inputCls(accent.ring)} /></Field>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <Field label="Amount" hint="TZS"><input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="10,000" min="200" className={inputCls(accent.ring)} /></Field>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <Field label="Customer email"><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="asha@example.com" autoComplete="off" className={inputCls(accent.ring)} /></Field>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <Field label="Customer phone"><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0712 345 678" className={inputCls(accent.ring)} /></Field>
        </div>
      </div>
      <Field label="Description" hint="optional">
        <input type="text" value={desc} onChange={e => setDesc(e.target.value)} placeholder="Invoice #001, Order 1043…" className={inputCls(accent.ring)} />
      </Field>
      <label className="flex items-center gap-2.5 text-sm text-p-ink2 cursor-pointer select-none">
        <input type="checkbox" checked={sendSms} onChange={e => setSendSms(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
        Text the card link to the customer
      </label>
      <button
        onClick={start}
        disabled={state === 'loading'}
        className={`w-full flex items-center justify-center gap-2.5 py-3.5 text-sm font-bold text-white rounded-xl disabled:opacity-50 transition-all shadow-sm hover:shadow-md active:scale-[0.99] bg-gradient-to-r ${accent.gradient}`}
      >
        {state === 'loading' ? <><Loader2 size={16} className="animate-spin" /> Creating…</> : <><CreditCard size={15} /> Create card payment</>}
      </button>
    </div>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

type Method = 'ussd' | 'pesa' | 'card' | 'link' | 'kenya' | 'uganda' | 'drc'

const METHODS: { id: Method; label: string; sublabel: string; icon: React.ReactNode; gradient: string; desc: string }[] = [
  {
    id: 'ussd',
    label: 'USSD Push',
    sublabel: 'Any mobile wallet',
    icon: <Smartphone size={18} />,
    gradient: 'from-emerald-500 to-teal-600',
    desc: 'Send a USSD prompt directly to a customer\'s phone — works with M-Pesa, Tigo Pesa, Airtel Money and more.',
  },
  {
    id: 'pesa',
    label: 'Selcom Pesa',
    sublabel: 'In-app push',
    icon: <Wallet size={18} />,
    gradient: 'from-violet-600 to-purple-700',
    desc: 'Trigger a push notification inside the Selcom Pesa app — no USSD, faster approval experience.',
  },
  {
    id: 'card',
    label: 'Card',
    sublabel: 'Visa, Mastercard',
    icon: <CreditCard size={18} />,
    gradient: 'from-slate-700 to-slate-900',
    desc: 'Get a secure Selcom card page for the customer: open it here if they\'re with you, or text them the link.',
  },
  {
    id: 'link',
    label: 'Payment Link',
    sublabel: 'Share & collect',
    icon: <Link2 size={18} />,
    gradient: 'from-blue-500 to-indigo-600',
    desc: 'Generate a link you can share via WhatsApp, SMS or email — customer enters their own number.',
  },
  {
    id: 'kenya',
    label: 'Mobile money (Kenya)',
    sublabel: 'M-PESA · KES',
    icon: <Smartphone size={18} />,
    gradient: 'from-green-600 to-emerald-700',
    desc: 'Send an M-PESA prompt to a Kenyan customer. The payment is in Kenyan shillings (KES).',
  },
  {
    id: 'uganda',
    label: 'Mobile money (Uganda)',
    sublabel: 'MTN · Airtel · UGX',
    icon: <Smartphone size={18} />,
    gradient: 'from-yellow-500 to-amber-600',
    desc: 'Send a mobile money prompt to a Ugandan customer on MTN or Airtel. The payment is in Ugandan shillings (UGX).',
  },
  {
    id: 'drc',
    label: 'Mobile money (DR Congo)',
    sublabel: 'Airtel · Orange · M-Pesa',
    icon: <Smartphone size={18} />,
    gradient: 'from-sky-500 to-blue-600',
    desc: 'Send a mobile money prompt to a customer in DR Congo on Airtel, Orange or Vodacom M-Pesa. Choose Congolese francs (CDF) or US dollars (USD).',
  },
]

const ACCENTS: Record<Method, AccentSet> = {
  ussd: {
    ring: 'focus:ring-emerald-500/20 focus:border-p-fg/40',
    btn: 'from-emerald-500 to-teal-600',
    pulseBg: 'bg-p-good/10',
    spinnerText: 'text-p-good',
    gradient: 'from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700',
  },
  pesa: {
    ring: 'focus:ring-violet-500/20 focus:border-violet-400',
    btn: 'from-violet-600 to-purple-700',
    pulseBg: 'bg-violet-50',
    spinnerText: 'text-violet-600',
    gradient: 'from-violet-600 to-purple-700 hover:from-violet-700 hover:to-purple-800',
  },
  card: {
    ring: 'focus:ring-slate-500/20 focus:border-slate-400',
    btn: 'from-slate-700 to-slate-900',
    pulseBg: 'bg-p-panel2',
    spinnerText: 'text-p-ink2',
    gradient: 'from-slate-700 to-slate-900 hover:from-slate-800 hover:to-black',
  },
  kenya: {
    ring: 'focus:ring-green-600/20 focus:border-green-500',
    btn: 'from-green-600 to-emerald-700',
    pulseBg: 'bg-p-good/10',
    spinnerText: 'text-p-green-ink',
    gradient: 'from-green-600 to-emerald-700 hover:from-green-700 hover:to-emerald-800',
  },
  uganda: {
    ring: 'focus:ring-amber-500/20 focus:border-amber-500',
    btn: 'from-yellow-500 to-amber-600',
    pulseBg: 'bg-p-good/10',
    spinnerText: 'text-p-green-ink',
    gradient: 'from-yellow-500 to-amber-600 hover:from-yellow-600 hover:to-amber-700',
  },
  drc: {
    ring: 'focus:ring-sky-500/20 focus:border-sky-500',
    btn: 'from-sky-500 to-blue-600',
    pulseBg: 'bg-p-good/10',
    spinnerText: 'text-p-green-ink',
    gradient: 'from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700',
  },
  link: {
    ring: 'focus:ring-blue-500/20 focus:border-blue-400',
    btn: 'from-blue-500 to-indigo-600',
    pulseBg: 'bg-p-info/10',
    spinnerText: 'text-p-info',
    gradient: 'from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700',
  },
}


const KENYA_BTN = 'w-full h-12 rounded-xl bg-p-accent px-5 text-sm font-semibold text-white disabled:opacity-50 transition-opacity'

/** What differs between the countries that collect through the same form. */
type MobileCurrency = { code: string; digits: number; max: number } // digits: 0 for whole units, 2 for cents; max in whole units
type MobileCountry = {
  country: string; currencies: MobileCurrency[]; locale: string; placeholder: string
  operators: { code: string; label: string }[]
  numberLabel: string; requestLabel: string; waitText: string; name: string
}
const KENYA: MobileCountry = {
  country: 'KEN', currencies: [{ code: 'KES', digits: 0, max: 150000 }], locale: 'en-KE', placeholder: '0712 345 678', name: 'Kenya',
  operators: [{ code: 'MPESA_KEN', label: 'M-PESA' }],
  numberLabel: 'Customer M-PESA number', requestLabel: 'Send M-PESA request', waitText: 'Waiting for the customer to approve the M-PESA prompt…',
}
const UGANDA: MobileCountry = {
  country: 'UGA', currencies: [{ code: 'UGX', digits: 0, max: 5000000 }], locale: 'en-UG', placeholder: '0772 123 456', name: 'Uganda',
  operators: [{ code: 'MTN_MOMO_UGA', label: 'MTN MoMo' }, { code: 'AIRTEL_OAPI_UGA', label: 'Airtel Money' }],
  numberLabel: 'Customer mobile money number', requestLabel: 'Send payment request', waitText: 'Waiting for the customer to approve the prompt on their phone…',
}
// Smallest limit across the three networks in each currency; the server checks each network's own limit.
const CONGO: MobileCountry = {
  country: 'COD', currencies: [{ code: 'CDF', digits: 0, max: 1000000 }, { code: 'USD', digits: 2, max: 2500 }], locale: 'en-US', placeholder: '0812 345 678', name: 'DR Congo',
  operators: [{ code: 'AIRTEL_COD', label: 'Airtel Money' }, { code: 'ORANGE_COD', label: 'Orange Money' }, { code: 'VODACOM_MPESA_COD', label: 'Vodacom M-Pesa' }],
  numberLabel: 'Customer mobile money number', requestLabel: 'Send payment request', waitText: 'Waiting for the customer to approve the prompt on their phone…',
}

/* Mobile money in Kenya (KES), Uganda (UGX) or DR Congo (CDF, USD). Polls the payment status the same way the TZS push forms do. */
function MobileMoneyForm({ mode, cfg }: { mode: 'live' | 'sandbox'; cfg: MobileCountry }) {
  const [operator, setOperator] = useState(cfg.operators[0].code)
  const [currency, setCurrency] = useState(cfg.currencies[0].code)
  const cur = cfg.currencies.find(c => c.code === currency)!
  const scale = 10 ** cur.digits
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [state, setState] = useState<'idle' | 'loading' | 'pending' | 'unconfirmed' | 'success' | 'failed'>('idle')
  const [error, setError] = useState('')
  const [done, setDone] = useState(0)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current) }, [])
  const stop = () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null } }

  async function send() {
    const amountMinor = Math.round(Number(amount) * scale)
    if (!phone.trim() || !amountMinor) { setError('Phone and amount are required'); return }
    if (amountMinor < 1 || amountMinor / scale > cur.max) { setError(`Amount must be at most ${cur.code} ${cur.max.toLocaleString('en-US')}`); return }
    setError(''); setState('loading'); stop()
    try {
      const res = await api.collectMobile({ country: cfg.country, currency, operator, phone: phone.trim(), amount_minor: amountMinor, description: desc || undefined, envType: mode })
      const first = String(res.status || '').toUpperCase()
      if (first === 'FAILED') { setError('The payment could not be started. Check the number and try again.'); setState('failed'); return }
      setState('pending')
      const paymentId = res.payment_id
      let attempts = 0
      pollRef.current = setInterval(async () => {
        attempts++
        if (attempts > 60) { stop(); setState('unconfirmed'); return }
        try {
          const s = await api.collectStatus(paymentId)
          const st = String(s.status || '').toUpperCase()
          if (st === 'COMPLETED') { stop(); setDone(amountMinor); setState('success') }
          else if (['FAILED', 'CANCELLED', 'EXPIRED'].includes(st)) { stop(); setError('Payment declined or cancelled.'); setState('failed') }
        } catch { /* keep polling */ }
      }, 3000)
    } catch (e: any) {
      setError(e?.message || 'Could not start the payment')
      setState('failed')
    }
  }

  if (state === 'success') {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-4">
        <CheckCircle2 size={38} className="text-p-good" />
        <p className="text-3xl font-bold text-p-fg tabular-nums">{cur.code} {(done / scale).toLocaleString(cfg.locale, { minimumFractionDigits: cur.digits, maximumFractionDigits: cur.digits })}</p>
        <p className="text-sm text-p-muted">Payment received.</p>
        <button className={KENYA_BTN} onClick={() => { setPhone(''); setAmount(''); setDesc(''); setState('idle') }}>New payment</button>
      </div>
    )
  }
  if (state === 'unconfirmed') {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-3">
        <p className="text-base font-bold text-p-fg">No answer yet</p>
        <p className="text-sm text-p-muted max-w-sm">The customer may still approve this payment. Check Payments before you send another request, so they are not charged twice.</p>
        <a href="/portal/payments" className="text-sm font-semibold text-p-green-ink underline underline-offset-2">Check Payments</a>
        <button className="text-xs text-p-faint underline underline-offset-2" onClick={() => setState('idle')}>New collection</button>
      </div>
    )
  }
  if (state === 'pending') {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-3">
        <Loader2 size={28} className="animate-spin text-p-green-ink" />
        <p className="text-sm text-p-fg">{cfg.waitText}</p>
        <p className="text-xs text-p-muted">This page updates by itself.</p>
      </div>
    )
  }
  return (
    <div className="space-y-4">
      {cfg.operators.length > 1 && (
        <div>
          <label className="text-xs font-medium text-p-muted">Network</label>
          <select className={inputCls('')} value={operator} onChange={e => setOperator(e.target.value)}>
            {cfg.operators.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className="text-xs font-medium text-p-muted">{cfg.numberLabel}</label>
        <input className={inputCls('')} value={phone} onChange={e => setPhone(e.target.value)} placeholder={cfg.placeholder} inputMode="tel" />
      </div>
      {cfg.currencies.length > 1 && (
        <div>
          <label className="text-xs font-medium text-p-muted">Currency</label>
          <select className={inputCls('')} value={currency} onChange={e => { setCurrency(e.target.value); setAmount('') }}>
            {cfg.currencies.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
          </select>
        </div>
      )}
      <div>
        <label className="text-xs font-medium text-p-muted">Amount ({cur.code})</label>
        <input className={inputCls('')} value={amount} onChange={e => setAmount(e.target.value)} placeholder="1000" inputMode="decimal" />
      </div>
      <div>
        <label className="text-xs font-medium text-p-muted">Description (optional)</label>
        <input className={inputCls('')} value={desc} onChange={e => setDesc(e.target.value)} />
      </div>
      <p className="text-xs text-p-muted">Money collected in {cur.code} is kept apart from your TZS balance. Withdrawing {cur.code} is not available yet. <a className="underline" href="/portal/settings?tab=fees">See fees</a></p>
      {error && <p className="text-sm text-p-bad">{error}</p>}
      <button className={KENYA_BTN} onClick={send} disabled={state === 'loading'}>{state === 'loading' ? 'Sending…' : cfg.requestLabel}</button>
    </div>
  )
}

export function CollectPage() {
  const { mode } = useEnv()
  const [method, setMethod] = useState<Method>('ussd')
  // The countries an admin has approved for this merchant (empty while the platform switch is off)
  const [approved, setApproved] = useState<string[]>([])
  useEffect(() => { api.collectOptions().then(o => setApproved(o.countries ?? (o.kenya ? ['KEN'] : []))).catch(() => setApproved([])) }, [])
  // Kenya and Uganda have no test mode, so they are offered in live mode only
  const abroad = (id: Method) => id === 'kenya' || id === 'uganda' || id === 'drc'
  const iso3: Partial<Record<Method, string>> = { kenya: 'KEN', uganda: 'UGA', drc: 'COD' }
  const methods = METHODS.filter(m => !abroad(m.id) || (mode === 'live' && approved.includes(iso3[m.id]!)))
  useEffect(() => { if (abroad(method) && (mode !== 'live' || !approved.includes(iso3[method]!))) setMethod('ussd') }, [method, mode, approved])

  const ussdHook = usePushCard(api.collectUssd,       mode)
  const pesaHook = usePushCard(api.collectSelcomPesa, mode)

  const active = METHODS.find(m => m.id === method)!

  return (
    <Layout>
      <div className="px-4 sm:px-8 py-8 max-w-3xl">

        {/* Page header */}
        <div className="mb-7">
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em] text-p-fg">Collect a payment</h1>
          <p className="text-[15px] text-p-muted mt-1.5">Ask a customer to pay you right now — by mobile money prompt, card or link.</p>
        </div>

        {mode === 'sandbox' && (
          <div className="mb-6 rounded-2xl border border-p-warn/30 bg-p-warn/10 px-4 py-3 text-sm text-p-ink2">
            <strong className="text-p-fg">Test mode is on.</strong> Nothing here is real: no prompt reaches the customer's phone, card pages are simulated, payment links are test links, and no money moves. Switch Test mode off (bottom left) to collect real payments.
          </div>
        )}

        {/* Method selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-7">
          {methods.map(m => {
            const isActive = method === m.id
            return (
              <button
                key={m.id}
                onClick={() => setMethod(m.id)}
                className={`relative flex flex-col items-start gap-3 p-5 rounded-2xl border text-left transition-all duration-150 focus:outline-none focus-visible:ring-4 focus-visible:ring-p-accent/20 ${
                  isActive
                    ? 'border-p-accent/50 bg-p-green-soft shadow-[0_2px_8px_rgba(14,186,129,0.12)]'
                    : 'border-p-line bg-p-panel hover:bg-p-soft/60'
                }`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                  isActive
                    ? 'bg-p-accent text-p-accent-ink'
                    : 'bg-p-soft text-p-muted'
                }`}>
                  {m.icon}
                </div>

                <div className="min-w-0 w-full">
                  <p className={`text-[15px] font-semibold leading-tight ${isActive ? 'text-p-fg' : 'text-p-ink2'}`}>
                    {m.label}
                  </p>
                  <p className="text-xs text-p-muted mt-1 leading-tight hidden sm:block">{m.sublabel}</p>
                </div>
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* Form card */}
          <div className="bg-p-panel rounded-2xl border border-p-line shadow-[0_2px_8px_rgba(10,20,15,0.04)] overflow-hidden">
            <div className="px-7 pt-6 pb-5">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-p-green-soft text-p-green-ink">
                  {active.icon}
                </div>
                <div>
                  <h2 className="text-[17px] font-semibold text-p-fg">{method === 'ussd' ? 'Send a USSD prompt' : active.label}</h2>
                  <p className="text-sm text-p-muted mt-0.5 leading-relaxed">{active.desc}</p>
                </div>
              </div>
            </div>
            <div className="px-7 pb-7 pt-1">
              {method === 'ussd' && (
                <PushForm hook={ussdHook} accent={ACCENTS.ussd} listId="contacts-ussd" buttonLabel="Send payment request" pushType="ussd" />
              )}
              {method === 'pesa' && (
                <PushForm hook={pesaHook} accent={ACCENTS.pesa} listId="contacts-pesa" buttonLabel="Send payment request" pushType="pesa" />
              )}
              {method === 'card' && (
                <CardForm mode={mode} />
              )}
              {method === 'link' && (
                <LinkForm mode={mode} />
              )}
              {method === 'kenya' && <MobileMoneyForm key="kenya" mode={mode} cfg={KENYA} />}
              {method === 'uganda' && <MobileMoneyForm key="uganda" mode={mode} cfg={UGANDA} />}
              {method === 'drc' && <MobileMoneyForm key="drc" mode={mode} cfg={CONGO} />}
            </div>
          </div>

          {/* Customer preview (Figma: "What your customer sees") */}
          <aside className="bg-p-panel rounded-2xl border border-p-line shadow-[0_2px_8px_rgba(10,20,15,0.04)] p-6">
            <h2 className="text-[17px] font-semibold text-p-fg">What your customer sees</h2>
            {(method === 'ussd' || method === 'pesa') ? (
              <>
                <div className="mt-5 mx-auto w-[220px] h-[300px] rounded-[30px] bg-[#0c1411] p-4 flex flex-col justify-center">
                  <div className="rounded-2xl bg-white/95 p-4 text-[12px] leading-relaxed text-[#0c1411]">
                    <p>WisoPay: {method === 'ussd' ? 'Confirm this payment on your phone.' : 'Approve this payment in the Selcom Pesa app.'}</p>
                    <div className="mt-3 h-8 rounded-md border border-[#e6e9e6] px-2 flex items-center text-[#8c9792]">••••</div>
                    <div className="mt-3 flex justify-between text-[#07875e] font-medium"><span>Cancel</span><span>Send</span></div>
                  </div>
                </div>
                <div className="mt-5 flex items-start gap-3 rounded-xl bg-p-warn/10 px-4 py-3">
                  <span className="mt-0.5 text-p-warn">◷</span>
                  <div className="text-sm">
                    <p className="font-medium text-p-fg">{tr('Waiting for the customer')}</p>
                    <p className="text-xs text-p-muted mt-0.5">{tr('Prompts stay open for about 3–5 minutes. We update this page live.')}</p>
                  </div>
                </div>
              </>
            ) : (
              <p className="mt-4 text-sm text-p-muted leading-relaxed">
                {method === 'card'
                  ? "Your customer enters their card details on Selcom's secure page. WisoPay never sees the card number."
                  : method === 'kenya' || method === 'uganda' || method === 'drc'
                    ? 'The customer gets a mobile money prompt on their phone and enters their PIN. This page updates when it is done.'
                    : 'Share the link by WhatsApp, SMS or email. It opens on any phone or computer and expires after the time you choose.'}
              </p>
            )}
          </aside>
        </div>

        {/* Footer tip */}
        <p className="text-xs text-p-faint mt-4 text-center">
          {method === 'ussd' && 'Works with M-Pesa, Tigo Pesa, Airtel Money, Halopesa and more'}
          {method === 'pesa' && 'Customer must have the Selcom Pesa app installed and logged in'}
          {method === 'card' && 'Card details are entered on Selcom\'s secure page, never in WisoPay'}
          {method === 'link' && 'Links expire after the selected duration — generate a new one if needed'}
          {method === 'kenya' && 'Kenya only: M-PESA prompts in Kenyan shillings (KES)'}
          {method === 'uganda' && 'Uganda only: MTN and Airtel prompts in Ugandan shillings (UGX)'}
          {method === 'drc' && 'DR Congo only: Airtel, Orange and Vodacom M-Pesa prompts in Congolese francs (CDF) or US dollars (USD)'}
        </p>
      </div>
    </Layout>
  )
}

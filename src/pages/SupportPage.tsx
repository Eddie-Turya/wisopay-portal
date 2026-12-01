import { useState, useEffect } from 'react'
import { Layout } from '../components/Layout'
import { Mail, MessageSquare, BookOpen, Zap, AlertCircle, FileText, ArrowRight, ChevronDown } from 'lucide-react'
import { api } from '../api'

const ICON_MAP: Record<string, any> = { Mail, MessageSquare, BookOpen, Zap, FileText, AlertCircle }

const DEFAULT: any = {
  contacts: [
    { id: '1', icon: 'Mail',          label: 'Email Support', desc: 'support@wisopay.io', action: 'mailto:support@wisopay.io' },
    { id: '2', icon: 'MessageSquare', label: 'WhatsApp',      desc: '+255 744 447 401',  action: 'https://wa.me/255744447401' },
    { id: '3', icon: 'BookOpen',      label: 'API Docs',      desc: 'Full reference',    action: '/docs' },
  ],
  resources: [
    { id: '1', icon: 'Zap',         label: 'Getting Started Guide', desc: 'Set up your first integration in minutes', href: '/docs' },
    { id: '2', icon: 'FileText',    label: 'Webhook Reference',      desc: 'Event types, payloads, and retry logic',  href: '/webhooks' },
    { id: '3', icon: 'AlertCircle', label: 'API Status Page',        desc: 'Real-time uptime and incident reports',   href: '' },
  ],
  faq: [
    { id: '1', q: 'How long do USSD payment prompts stay active?',   a: "USSD sessions stay active for about 3–5 minutes. If the customer doesn't respond, the payment moves to FAILED and you can retry." },
    { id: '2', q: 'Can I issue a partial refund?',                   a: 'Yes. Pass an amount_minor less than the original when refunding. Partial refunds are supported.' },
    { id: '3', q: 'How do webhooks retry on failure?',               a: 'Failed webhooks retry up to 5 times with exponential backoff (30s, 2m, 10m, 1h, 6h). Check the Webhook Logs tab for delivery history.' },
    { id: '4', q: 'What currencies are supported?',                  a: 'Currently TZS (Tanzanian Shilling) via Vodacom M-Pesa, Airtel Money, and Tigo Pesa.' },
    { id: '5', q: 'How do I get my live API key?',                   a: 'Go to API Keys in the sidebar and generate or rotate your production key. Live keys start with dpay_live_.' },
    { id: '6', q: 'Is there a sandbox / test mode?',                 a: 'Yes. Use your sandbox key to test. Sandbox payments complete immediately and trigger webhooks without real USSD pushes.' },
  ],
  footer: 'Response times: email within 24h on weekdays · WhatsApp typically within 2h during business hours',
}

const CACHE_KEY = 'wsupport_content'

function loadCached() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null') } catch { return null }
}

export function SupportPage() {
  const [content, setContent] = useState<any>(loadCached() ?? DEFAULT)

  useEffect(() => {
    api.supportContent()
      .then(data => {
        if (data) {
          setContent(data)
          try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)) } catch {}
        }
      })
      .catch(() => {})
  }, [])

  const { contacts, resources, faq, footer } = content
  const [openFaq, setOpenFaq] = useState<string | null>(null)

  const ACTION_LABEL: Record<string, string> = { Mail: 'Send an email', MessageSquare: 'Chat on WhatsApp', BookOpen: 'Open docs' }
  const CARD = 'rounded-2xl border border-p-line bg-p-panel p-6 shadow-[0_2px_8px_rgba(10,20,15,0.04)]'

  return (
    <Layout>
      <div className="px-4 sm:px-8 pt-8 pb-2">
        <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em] text-p-fg">Help &amp; support</h1>
        <p className="mt-1.5 text-[15px] text-p-muted">We’re here for you — and for your developers.</p>
      </div>

      <div className="px-4 sm:px-8 py-6 space-y-5">
        {/* Contact cards (Figma W11.1) */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {contacts.map((c: any) => {
            const Icon = ICON_MAP[c.icon] ?? Mail
            const label = ACTION_LABEL[c.icon] ?? 'Open'
            return (
              <section key={c.id} className={CARD}>
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-p-green-soft text-p-green-ink"><Icon size={20} /></span>
                <h2 className="mt-5 text-[17px] font-semibold text-p-fg">{c.label}</h2>
                <a href={c.action || '#'} className="mt-1 block text-sm font-medium text-p-green-ink hover:underline">{c.desc}</a>
                {c.hint && <p className="mt-1 text-xs text-p-muted">{c.hint}</p>}
                <a href={c.action || '#'} className="mt-5 inline-flex h-10 items-center gap-2 rounded-full border border-p-line bg-p-surface px-4 text-sm font-medium text-p-fg transition hover:bg-p-soft">
                  <ArrowRight size={14} /> {label}
                </a>
              </section>
            )
          })}
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* FAQ accordion */}
          <section className={CARD}>
            <h2 className="text-[17px] font-semibold text-p-fg">Frequently asked questions</h2>
            <div className="mt-4 divide-y divide-p-line">
              {faq.map((item: any) => {
                const open = openFaq === item.id
                return (
                  <div key={item.id} className="py-4">
                    <button onClick={() => setOpenFaq(open ? null : item.id)} aria-expanded={open}
                      className="flex w-full items-center justify-between gap-4 text-left text-sm font-medium text-p-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent rounded-md">
                      {item.q}
                      <ChevronDown size={16} className={`flex-shrink-0 text-p-muted transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open && <p className="mt-2 max-w-[640px] text-sm leading-relaxed text-p-muted">{item.a}</p>}
                  </div>
                )
              })}
            </div>
          </section>

          {/* Resources */}
          <section className={CARD}>
            <h2 className="text-[17px] font-semibold text-p-fg">Resources</h2>
            <div className="mt-4 space-y-1">
              {resources.map((r: any) => {
                const Icon = ICON_MAP[r.icon] ?? FileText
                const hasHref = !!r.href
                return (
                  <a key={r.id} href={r.href || '#'} className={`flex items-center gap-3 rounded-xl p-3 transition hover:bg-p-soft ${!hasHref ? 'cursor-default opacity-70' : ''}`}>
                    <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-xl bg-p-soft text-p-muted"><Icon size={15} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-p-fg">{r.label}</span>
                      <span className="block text-xs text-p-muted">{r.desc}</span>
                    </span>
                    {hasHref
                      ? <ArrowRight size={14} className="flex-shrink-0 text-p-faint" />
                      : <span className="rounded-full bg-p-soft px-2 py-0.5 text-[11px] font-medium text-p-muted">Soon</span>}
                  </a>
                )
              })}
            </div>
          </section>
        </div>

        {footer && <p className="pb-4 text-center text-xs text-p-faint">{footer}</p>}
      </div>
    </Layout>
  )
}

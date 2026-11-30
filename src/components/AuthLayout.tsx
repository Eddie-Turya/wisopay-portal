import type { ReactNode } from 'react'
import { ArrowLeft, Check } from 'lucide-react'

type Variant = 'login' | 'signup'

const PANEL: Record<Variant, { title: string; lead: string; points: string[] }> = {
  login: {
    title: 'Get paid by mobile money and card, all in one place.',
    lead: 'Collect, track and withdraw your money from one calm dashboard.',
    points: ['M-Pesa, Airtel Money, Mixx by Yas and HaloPesa', 'Card payments through Selcom', 'Signed webhooks the moment a payment completes'],
  },
  signup: {
    title: 'Start collecting mobile money in minutes.',
    lead: 'Test keys right after sign-up. Go live once your business documents are verified.',
    points: ['Per successful payment, no monthly fee', 'You choose who pays the fee: you or your customer', 'API, payment links and USSD push from one account'],
  },
}

/** Auth screens (sign in, sign up, verify). Split layout from the Figma "Sign in" screen. */
export function AuthLayout({ variant, children }: { variant: Variant; children: ReactNode }) {
  const p = PANEL[variant]
  return (
    <div className="auth min-h-screen bg-p-bg text-p-fg lg:grid lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-14"
        style={{ background: 'linear-gradient(165deg, #3fcb9c 0%, #0eba81 45%, #07875e 100%)' }}>
        <a href="https://wisopay.io" className="relative inline-flex w-fit items-center gap-3 text-[20px] font-semibold tracking-[-0.02em] text-[#0c1411]">
          <img src="/logo.png" alt="" className="h-9 w-9 rounded-[10px] bg-white/30" />
          WisoPay
        </a>

        <div className="relative">
          <h2 className="max-w-[520px] text-[clamp(34px,3vw,44px)] font-semibold leading-[1.1] tracking-[-0.02em] text-[#0c1411] [text-wrap:balance]">{p.title}</h2>
          <p className="mt-4 max-w-[460px] text-[17px] leading-relaxed text-[#0c1411]/75">{p.lead}</p>
          <ul className="mt-8 flex flex-col gap-3">
            {p.points.map(t => (
              <li key={t} className="flex items-start gap-3 text-[15px] text-[#0c1411]/85">
                <span className="mt-0.5 grid h-5 w-5 flex-shrink-0 place-items-center rounded-full bg-white/70 text-[#07875e]"><Check size={12} strokeWidth={3} /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[13px] text-[#0c1411]/70">© {new Date().getFullYear()} WisoPay · Dar es Salaam, Tanzania</p>
      </aside>

      <div className="flex min-h-screen flex-col px-5 sm:px-10 lg:px-16">
        <header className="flex items-center justify-between py-6 lg:justify-end">
          <a href="https://wisopay.io" className="flex items-center gap-2.5 text-[18px] font-semibold tracking-[-0.02em] lg:hidden">
            <img src="/logo.png" alt="" className="h-8 w-8 rounded-[9px]" />
            WisoPay
          </a>
          <a href="https://wisopay.io" className="group inline-flex items-center gap-1.5 text-sm text-p-muted transition-colors hover:text-p-fg">
            <ArrowLeft size={15} className="transition-transform group-hover:-translate-x-0.5" />
            Back to site
          </a>
        </header>

        <main className="flex flex-1 items-center justify-center py-8">
          <div className={`auth-up w-full ${variant === 'signup' ? 'max-w-[560px]' : 'max-w-[400px]'}`}>{children}</div>
        </main>

        <footer className="flex flex-wrap justify-between gap-3 py-6 text-[13px] text-p-faint">
          <span>© {new Date().getFullYear()} WisoPay</span>
          <span className="flex gap-4">
            <a href="https://wisopay.io/contact" className="hover:text-p-fg">Help</a>
            <a href="https://wisopay.io/contact" className="hover:text-p-fg">Privacy</a>
            <a href="https://wisopay.io/contact" className="hover:text-p-fg">Terms</a>
          </span>
        </footer>
      </div>
    </div>
  )
}

export const authInput =
  'h-12 w-full rounded-xl border border-p-line bg-p-surface px-4 text-[15px] text-p-fg placeholder:text-p-faint outline-none transition focus:border-p-accent focus:ring-4 focus:ring-p-accent/15'

export const authLabel = 'mb-1.5 block text-[13px] font-medium text-p-fg'

export const authPrimary =
  'inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-p-accent text-[15px] font-semibold text-p-accent-ink shadow-[0_2px_8px_rgba(14,186,129,0.25)] transition hover:opacity-90 active:scale-[.99] focus:outline-none focus-visible:ring-4 focus-visible:ring-p-accent/30 disabled:cursor-not-allowed disabled:opacity-60'

export function AuthError({ message }: { message: string }) {
  if (!message) return null
  return (
    <div role="alert" className="auth-up mb-5 rounded-xl border border-p-bad/30 bg-p-bad/10 px-4 py-3 text-sm text-p-bad">
      {message}
    </div>
  )
}

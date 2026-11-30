import { useRef, useState, type FormEvent, type KeyboardEvent, type ClipboardEvent } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Eye, EyeOff, ShieldCheck, ArrowLeft } from 'lucide-react'
import { api } from '../api'
import { AuthLayout, AuthError, authInput, authLabel, authPrimary } from '../components/AuthLayout'

const CODE_LENGTH = 6

export function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [keepSignedIn, setKeepSignedIn] = useState(true)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // Two-step sign-in state
  const [requires2fa, setRequires2fa] = useState(false)
  const [partialToken, setPartialToken] = useState('')
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''))
  const boxRefs = useRef<(HTMLInputElement | null)[]>([])
  const totpCode = digits.join('')

  const finishSignIn = (data: { merchant: unknown; user: unknown }) => {
    localStorage.setItem('portalMerchant', JSON.stringify(data.merchant))
    localStorage.setItem('portalUser', JSON.stringify(data.user))
    window.dispatchEvent(new CustomEvent('portalLogin'))
    navigate('/dashboard')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await api.login(email, password)
      if (data.requires_2fa) {
        setPartialToken(data.partial_token)
        setRequires2fa(true)
        setLoading(false)
        return
      }
      finishSignIn(data)
    } catch (err: any) {
      setError(err.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  const handle2fa = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await api.verify2fa(partialToken, totpCode)
      finishSignIn(data)
    } catch (err: any) {
      const msg = err.message || '2FA verification failed'
      setError(msg)
      if (msg.includes('expired')) {
        setRequires2fa(false)
        setPartialToken('')
        setDigits(Array(CODE_LENGTH).fill(''))
      } else {
        setDigits(Array(CODE_LENGTH).fill(''))
        boxRefs.current[0]?.focus()
      }
    } finally {
      setLoading(false)
    }
  }

  const setDigitAt = (i: number, value: string) => {
    setDigits(prev => {
      const next = [...prev]
      next[i] = value
      return next
    })
  }

  const onDigitChange = (i: number, raw: string) => {
    const clean = raw.replace(/\D/g, '')
    if (!clean) { setDigitAt(i, ''); return }
    // Typing or pasting several digits fills the following boxes
    const chars = clean.split('').slice(0, CODE_LENGTH - i)
    setDigits(prev => {
      const next = [...prev]
      chars.forEach((c, k) => { next[i + k] = c })
      return next
    })
    const nextIndex = Math.min(i + chars.length, CODE_LENGTH - 1)
    boxRefs.current[nextIndex]?.focus()
  }

  const onDigitKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      setDigitAt(i - 1, '')
      boxRefs.current[i - 1]?.focus()
    }
  }

  const onDigitPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '')
    if (!text) return
    e.preventDefault()
    onDigitChange(0, text)
  }

  return (
    <AuthLayout variant="login">
      {requires2fa ? (
        <div key="2fa" className="auth-up">
          <button
            type="button"
            onClick={() => { setRequires2fa(false); setError(''); setDigits(Array(CODE_LENGTH).fill('')) }}
            className="mb-6 inline-flex items-center gap-1.5 text-sm text-p-muted transition-colors hover:text-p-fg"
          >
            <ArrowLeft size={14} /> Back to sign in
          </button>

          <span className="mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-p-green-soft text-p-green-ink">
            <ShieldCheck size={24} />
          </span>
          <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.02em] text-p-fg">Enter your code</h1>
          <p className="mb-8 mt-2 text-[15px] text-p-muted">Open your authenticator app and type the 6-digit code for WisoPay.</p>

          <AuthError message={error} />

          <form onSubmit={handle2fa} className="flex flex-col gap-6">
            <fieldset className="flex gap-2.5">
              <legend className="sr-only">Verification code</legend>
              {digits.map((d, i) => (
                <input
                  key={i}
                  ref={el => { boxRefs.current[i] = el }}
                  id={i === 0 ? 'totp' : undefined}
                  type="text"
                  inputMode="numeric"
                  autoComplete={i === 0 ? 'one-time-code' : 'off'}
                  maxLength={CODE_LENGTH}
                  value={d}
                  aria-label={`Digit ${i + 1} of ${CODE_LENGTH}`}
                  autoFocus={i === 0}
                  onChange={e => onDigitChange(i, e.target.value)}
                  onKeyDown={e => onDigitKey(i, e)}
                  onPaste={onDigitPaste}
                  onFocus={e => e.currentTarget.select()}
                  className="h-14 w-full min-w-0 rounded-xl border border-p-line bg-p-surface text-center font-mono text-2xl font-medium text-p-fg outline-none transition focus:border-p-accent focus:ring-4 focus:ring-p-accent/15"
                />
              ))}
            </fieldset>
            <button type="submit" disabled={loading || totpCode.length !== CODE_LENGTH} className={authPrimary}>
              {loading ? 'Verifying…' : 'Verify and sign in'}
            </button>
          </form>
        </div>
      ) : (
        <div key="login" className="auth-up">
          <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.02em] text-p-fg">Welcome back</h1>
          <p className="mb-8 mt-2 text-[15px] text-p-muted">Sign in to your WisoPay merchant portal.</p>

          <AuthError message={error} />

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div>
              <label htmlFor="email" className={authLabel}>Email</label>
              <input id="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required
                placeholder="you@business.com" className={authInput} />
            </div>
            <div>
              <label htmlFor="password" className={authLabel}>Password</label>
              <div className="relative">
                <input id="password" type={showPw ? 'text' : 'password'} autoComplete="current-password" value={password}
                  onChange={e => setPassword(e.target.value)} required placeholder="Your password" className={`${authInput} pr-12`} />
                <button type="button" onClick={() => setShowPw(!showPw)} aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-p-faint transition-colors hover:text-p-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent">
                  {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-p-muted">
                <input type="checkbox" checked={keepSignedIn} onChange={e => setKeepSignedIn(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[rgb(var(--pc-accent))]" />
                Keep me signed in
              </label>
              <a href="https://wa.me/255744447401" className="text-sm font-medium text-p-green-ink hover:underline">Forgot password?</a>
            </div>

            <button type="submit" disabled={loading} className={`${authPrimary} mt-1`}>
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-[15px] text-p-muted">
            New to WisoPay?{' '}
            <Link to="/signup" className="font-semibold text-p-green-ink hover:underline">Create an account</Link>
          </p>

          <div className="mt-8 flex items-start gap-3 rounded-xl bg-p-soft px-4 py-3 text-[13px] leading-relaxed text-p-muted">
            <ShieldCheck size={16} className="mt-0.5 flex-shrink-0 text-p-green-ink" />
            <span>Two-step sign-in keeps your money safe. You'll confirm with a code next.</span>
          </div>
        </div>
      )}
    </AuthLayout>
  )
}

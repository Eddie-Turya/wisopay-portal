import { tr } from "../i18n";

import Link from "../next";
import { useRouter } from "../next";
import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { api, ApiError, setSession } from "../api";

type Tokens = { accessToken: string; refreshToken: string };

const CODE_LENGTH = 6;
const NETWORKS = ["M-Pesa", "Airtel Money", "Mixx by Yas", "HaloPesa", "Card"];

/** Sign in. Figma "W1 · Sign in" (88:5013) and "W1.2 · Two-step code" (88:5093). Logic unchanged. */
export function Login() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [mfaToken, setMfaToken] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const boxRefs = useRef<(HTMLInputElement | null)[]>([]);
  const code = digits.join("");

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      if (mfaToken) {
        setSession(await api<Tokens>("/auth/mfa/verify", { body: { mfaToken, code }, auth: false }));
        router.push("/portal");
        return;
      }
      const r = await api<Tokens & { mfaRequired: boolean; mfaToken?: string }>("/auth/login", { body: { email, password: pw }, auth: false });
      if (r.mfaRequired && r.mfaToken) {
        setMfaToken(r.mfaToken);
        setBusy(false);
        return;
      }
      setSession(r);
      router.push("/portal");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn’t sign in. Try again.");
      if (e instanceof ApiError && e.message.toLowerCase().includes("expired")) {
        setMfaToken("");
        setDigits(Array(CODE_LENGTH).fill(""));
      } else if (mfaToken) {
        setDigits(Array(CODE_LENGTH).fill(""));
        boxRefs.current[0]?.focus();
      }
      setBusy(false);
    }
  };

  const onDigitChange = (i: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      setDigits((prev) => prev.map((d, k) => (k === i ? "" : d)));
      return;
    }
    const chars = clean.split("").slice(0, CODE_LENGTH - i);
    setDigits((prev) => prev.map((d, k) => (k >= i && k < i + chars.length ? chars[k - i] : d)));
    boxRefs.current[Math.min(i + chars.length, CODE_LENGTH - 1)]?.focus();
  };

  const onDigitKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      setDigits((prev) => prev.map((d, k) => (k === i - 1 ? "" : d)));
      boxRefs.current[i - 1]?.focus();
    }
  };

  const onDigitPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!text) return;
    e.preventDefault();
    onDigitChange(0, text);
  };

  const backToSignIn = () => {
    setMfaToken("");
    setError("");
    setDigits(Array(CODE_LENGTH).fill(""));
  };

  return (
    <div className="portal grid min-h-screen grid-cols-1 bg-p-bg text-p-fg lg:grid-cols-2">
      {/* Brand panel (Figma: green gradient, network list) */}
      <aside
        className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-14"
        style={{ background: "linear-gradient(165deg, #3fcb9c 0%, #0eba81 45%, #07875e 100%)" }}
      >
        <Link href="https://wisopay.io" className="relative inline-flex w-fit items-center gap-3 text-[20px] font-semibold tracking-[-0.02em] text-[#0c1411]">
          <img src="/logo.png" alt="" className="h-9 w-9 rounded-[10px] bg-white/30" />
          WisoPay
        </Link>

        <div className="relative">
          <h2 className="max-w-[520px] text-[clamp(34px,3vw,44px)] font-semibold leading-[1.1] tracking-[-0.02em] text-[#0c1411] [text-wrap:balance]">
            {tr("Get paid by mobile money and card, all in one place.")}
          </h2>
          <p className="mt-4 max-w-[460px] text-[17px] leading-relaxed text-[#0c1411]/75">
            {tr("Collect, track and withdraw your money from one calm dashboard.")}
          </p>
          <div className="mt-8 flex flex-wrap gap-2">
            {NETWORKS.map((n) => (
              <span key={n} className="rounded-full bg-white/60 px-3 py-1.5 text-[13px] font-medium text-[#0c1411]">
                {n}
              </span>
            ))}
          </div>
        </div>

        <p className="relative text-[13px] text-[#0c1411]/70">{tr("© 2026 WisoPay · Dar es Salaam, Tanzania")}</p>
      </aside>

      <div className="flex min-h-screen flex-col px-6 py-8 sm:px-12 lg:px-16">
        <Link href="https://wisopay.io" className="flex items-center gap-2.5 lg:hidden">
          <img src="/logo.png" alt="" className="h-8 w-8 rounded-[10px]" />
          <span className="text-[17px] font-semibold">{tr("WisoPay")}</span>
        </Link>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mx-auto my-auto w-full max-w-[400px] py-12">
          {mfaToken ? (
            <form
              className="space-y-6"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <button type="button" onClick={backToSignIn} className="inline-flex items-center gap-1.5 text-sm text-p-muted transition-colors hover:text-p-fg">
                <ArrowLeft className="h-3.5 w-3.5" /> {tr("Back to sign in")}
              </button>

              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-p-green-soft text-p-green-ink">
                <ShieldCheck className="h-6 w-6" />
              </span>
              <div>
                <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.02em]">{tr("Enter your code")}</h1>
                <p className="mt-2 text-[15px] text-p-muted">{tr("Open your authenticator app and type the 6-digit code for WisoPay.")}</p>
              </div>

              {error && <p role="alert" className="rounded-xl border border-p-bad/30 bg-p-bad/10 px-3 py-2.5 text-sm text-p-bad">{error}</p>}

              <fieldset className="flex gap-2.5">
                <legend className="sr-only">{tr("Verification code")}</legend>
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => { boxRefs.current[i] = el; }}
                    autoFocus={i === 0}
                    inputMode="numeric"
                    autoComplete={i === 0 ? "one-time-code" : "off"}
                    maxLength={CODE_LENGTH}
                    value={d}
                    aria-label={`${tr("Digit")} ${i + 1} ${tr("of")} ${CODE_LENGTH}`}
                    onChange={(e) => onDigitChange(i, e.target.value)}
                    onKeyDown={(e) => onDigitKey(i, e)}
                    onPaste={onDigitPaste}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-14 w-full min-w-0 rounded-xl border border-p-line bg-p-surface text-center font-mono text-2xl font-medium text-p-fg outline-none transition focus:border-p-accent focus:ring-4 focus:ring-p-accent/15"
                  />
                ))}
              </fieldset>

              <button
                disabled={busy || code.length !== CODE_LENGTH}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-p-accent text-[15px] font-semibold text-p-accent-ink shadow-[0_2px_8px_rgba(14,186,129,0.25)] transition hover:opacity-90 disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tr("Verify and sign in")}
              </button>
            </form>
          ) : (
            <>
              <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.02em]">{tr("Welcome back")}</h1>
              <p className="mb-8 mt-2 text-[15px] text-p-muted">{tr("Sign in to your WisoPay merchant portal.")}</p>

              <form
                className="space-y-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                {error && <p role="alert" className="rounded-xl border border-p-bad/30 bg-p-bad/10 px-3 py-2.5 text-sm text-p-bad">{error}</p>}

                <div>
                  <label htmlFor="login-email" className="mb-1.5 block text-[13px] font-medium">{tr("Email")}</label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={tr("you@business.com")}
                    required
                    className="h-12 w-full rounded-xl border border-p-line bg-p-surface px-4 text-[15px] text-p-fg placeholder:text-p-faint outline-none transition focus:border-p-accent focus:ring-4 focus:ring-p-accent/15"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="mb-1.5 block text-[13px] font-medium">{tr("Password")}</label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={show ? "text" : "password"}
                      autoComplete="current-password"
                      value={pw}
                      onChange={(e) => setPw(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="h-12 w-full rounded-xl border border-p-line bg-p-surface px-4 pr-12 text-[15px] text-p-fg placeholder:text-p-faint outline-none transition focus:border-p-accent focus:ring-4 focus:ring-p-accent/15"
                    />
                    <button
                      type="button"
                      aria-label={show ? "Hide password" : "Show password"}
                      onClick={() => setShow((s) => !s)}
                      className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-p-faint transition-colors hover:text-p-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent"
                    >
                      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 text-sm">
                  <label className="flex cursor-pointer items-center gap-2.5 text-p-muted">
                    <input type="checkbox" className="h-4 w-4 cursor-pointer accent-[var(--p-accent)]" defaultChecked />
                    {tr("Keep me signed in")}
                  </label>
                  <a href="https://wa.me/255744447401" target="_blank" rel="noreferrer" className="font-medium text-p-green-ink hover:underline">
                    {tr("Forgot password?")}
                  </a>
                </div>

                <button
                  disabled={busy}
                  className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-p-accent text-[15px] font-semibold text-p-accent-ink shadow-[0_2px_8px_rgba(14,186,129,0.25)] transition hover:opacity-90 disabled:opacity-70"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <>{tr("Sign in")} <ArrowRight className="h-4 w-4" /></>}
                </button>
              </form>

              <p className="mt-6 text-center text-[15px] text-p-muted">
                {tr("New to WisoPay?")}{" "}
                <Link href="/portal/signup" className="font-semibold text-p-green-ink hover:underline">
                  {tr("Create an account")}
                </Link>
              </p>

              <div className="mt-8 flex items-start gap-3 rounded-xl bg-p-soft px-4 py-3 text-[13px] leading-relaxed text-p-muted">
                <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0 text-p-green-ink" />
                <span>{tr("Two-step sign-in keeps your money safe. You’ll confirm with a code next.")}</span>
              </div>
            </>
          )}
        </motion.div>

        <p className="text-xs text-p-faint">{tr("© 2026 WisoPay · Privacy · Terms")}</p>
      </div>
    </div>
  );
}

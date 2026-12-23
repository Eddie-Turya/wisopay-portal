import { useEffect, useState, type ReactNode } from "react";

const BASE = "/admin/portal";

/** Merchants without a phone number on file must add one, checked with an SMS code, before they use the portal. */
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = localStorage.getItem("portalToken");
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : `Request failed (${res.status})`);
  return data as T;
}

export function PhoneGate({ children }: { children: ReactNode }) {
  const [checking, setChecking] = useState(true);
  const [needsPhone, setNeedsPhone] = useState(false);
  const [step, setStep] = useState<"enter" | "code">("enter");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    call<{ merchant?: { phone_number?: string | null; phone_verified?: boolean } }>("GET", "/me")
      .then((r) => {
        const m = r.merchant;
        // Gate when there is no number, or the number was never confirmed by an SMS code (e.g. set by an admin).
        setNeedsPhone(!m?.phone_number || m.phone_verified === false);
        if (m?.phone_number) setPhone(m.phone_number.replace(/^255/, "0"));
      })
      .catch(() => setNeedsPhone(false)) // if the check itself fails, don't lock the merchant out
      .finally(() => setChecking(false));
  }, []);

  const sendCode = async () => {
    setBusy(true); setError(null); setNotice(null);
    try {
      const r = await call<{ phone: string }>("POST", "/phone/send-code", { phone_number: phone });
      setStep("code");
      setNotice(`We sent a 6-digit code to +${r.phone}. It expires in 10 minutes.`);
      setCode("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true); setError(null);
    try {
      await call("POST", "/phone/verify", { phone_number: phone, code });
      setNeedsPhone(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (checking) return <div className="min-h-[60vh] bg-p-bg" />;
  if (!needsPhone) return <>{children}</>;

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-p-panel border border-p-line rounded-2xl shadow-sm p-6 space-y-5">
        <div>
          <h1 className="text-xl font-semibold text-p-fg">Add your business phone number</h1>
          <p className="text-sm text-p-muted mt-1">
            WisoPay sends payment and withdrawal alerts to this number. We check it with a code before you continue.
          </p>
        </div>

        {step === "enter" ? (
          <form onSubmit={(e) => { e.preventDefault(); if (phone.trim() && !busy) void sendCode(); }} className="space-y-3">
            <label className="block text-xs font-medium text-p-muted">
              Mobile number
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0712 345 678"
                autoFocus
                className="mt-1 w-full rounded-lg border border-p-line bg-p-bg px-3 py-2.5 text-sm font-mono text-p-fg"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !phone.trim()}
              className="w-full rounded-lg bg-p-accent px-4 py-2.5 text-sm font-semibold text-p-accent-ink disabled:opacity-50"
            >
              {busy ? "Sending…" : "Send code"}
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6 && !busy) void verify(); }} className="space-y-3">
            {notice && <p className="text-xs text-p-good">{notice}</p>}
            <label className="block text-xs font-medium text-p-muted">
              6-digit code
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                autoFocus
                className="mt-1 w-full rounded-lg border border-p-line bg-p-bg px-3 py-2.5 text-center text-lg font-mono tracking-[0.4em] text-p-fg"
              />
            </label>
            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="w-full rounded-lg bg-p-accent px-4 py-2.5 text-sm font-semibold text-p-accent-ink disabled:opacity-50"
            >
              {busy ? "Checking…" : "Verify and continue"}
            </button>
            <div className="flex justify-between text-xs">
              <button type="button" onClick={() => { setStep("enter"); setError(null); setNotice(null); }} className="text-p-muted underline">
                Change number
              </button>
              <button type="button" onClick={() => void sendCode()} disabled={busy} className="text-p-muted underline disabled:opacity-50">
                Send a new code
              </button>
            </div>
          </form>
        )}

        {error && <p className="text-xs text-p-bad">{error}</p>}
      </div>
    </div>
  );
}

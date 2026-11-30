import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Clock, Send } from "lucide-react";
import { api } from "../../api";
import { Button, Empty, cx } from "../ui";
import { money } from "../data";

type Dispute = {
  id: string; transaction: string; amount: string; currency: string; status: string; reason: string;
  dueAt: string; createdAt: string; overdue: boolean; decision: string | null; customerPhone: string | null;
  messages?: { role: "customer" | "merchant" | "staff"; author: string | null; body: string; at: string }[];
};

type Tab = "needs" | "review" | "closed" | "all";
const TABS: { value: Tab; label: string }[] = [
  { value: "needs", label: "Needs reply" },
  { value: "review", label: "In review" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All" },
];
const DAY = 86_400_000;
const shortDate = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dayMonth = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short" });
const maskPhone = (s: string) => (s.length > 9 ? `${s.slice(0, 4)} ••• ${s.slice(-3)}` : s);

const isNeeds = (d: Dispute) => d.status === "OPEN";
const isReview = (d: Dispute) => d.status === "INVESTIGATING";
const isClosed = (d: Dispute) => d.status === "REFUNDED" || d.status === "WON";

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    OPEN: { label: "Reply needed", cls: "bg-p-warn/15 text-p-warn" },
    INVESTIGATING: { label: "In review", cls: "bg-p-info/10 text-p-info" },
    REFUNDED: { label: "Refunded", cls: "bg-p-info/10 text-p-info" },
    WON: { label: "Won", cls: "bg-p-good/10 text-p-good" },
  };
  const m = map[status] ?? { label: status, cls: "bg-p-soft text-p-muted" };
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium", m.cls)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {m.label}
    </span>
  );
}

const CARD = "rounded-2xl border border-p-line bg-p-panel shadow-[0_2px_8px_rgba(10,20,15,0.04)]";

/** Figma "W13 · Disputes" (127:13388 list, 127:13757 reply, 127:14096 in review). Uses the existing dispute endpoints. */
export function DisputesPage() {
  const [rows, setRows] = useState<Dispute[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Dispute | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [tab, setTab] = useState<Tab>("needs");
  const [q, setQ] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    api.disputes().then((r) => setRows(r.data as Dispute[])).catch(() => setRows([]));
  }, [tick]);

  useEffect(() => {
    if (!openId) { setDetail(null); return; }
    api.dispute(openId).then((d) => setDetail(d as Dispute)).catch(() => setDetail(null));
  }, [openId, tick]);

  const all = rows ?? [];
  const now = Date.now();
  const needs = all.filter(isNeeds);
  const review = all.filter(isReview);
  const closed = all.filter(isClosed);
  const won90 = all.filter((d) => d.status === "WON" && now - Date.parse(d.createdAt) < 90 * DAY);
  const refunded90 = all.filter((d) => d.status === "REFUNDED" && now - Date.parse(d.createdAt) < 90 * DAY);
  const sum = (xs: Dispute[]) => xs.reduce((s, d) => s + Number(d.amount), 0);
  const soonest = needs.map((d) => Date.parse(d.dueAt)).sort((a, b) => a - b)[0];
  const daysLeft = soonest ? Math.max(0, Math.ceil((soonest - now) / DAY)) : null;

  const listed = useMemo(() => {
    const byTab = tab === "needs" ? needs : tab === "review" ? review : tab === "closed" ? closed : all;
    const s = q.trim().toLowerCase();
    return s ? byTab.filter((d) => [d.id, d.reason, d.customerPhone ?? "", d.transaction].some((x) => x.toLowerCase().includes(s))) : byTab;
  }, [all, tab, q, needs, review, closed]);

  const canReply = !!detail && (detail.status === "OPEN" || detail.status === "INVESTIGATING");

  const send = async () => {
    if (!openId || reply.trim().length < 2) return;
    setBusy(true); setError(""); setSent(false);
    try {
      await api.disputeRespond(openId, reply.trim());
      setReply("");
      setSent(true);
      setTick((t) => t + 1);
    } catch (e: any) {
      setError(e?.message ?? "Couldn't send your reply");
    } finally {
      setBusy(false);
    }
  };

  if (openId) {
    return (
      <DisputeDetail
        detail={detail}
        loading={!detail}
        onBack={() => { setOpenId(null); setSent(false); setError(""); }}
        reply={reply}
        setReply={setReply}
        canReply={canReply}
        busy={busy}
        error={error}
        sent={sent}
        onSend={() => void send()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em] text-p-fg">Disputes</h1>
        <p className="mt-1.5 text-[15px] text-p-muted">Customer complaints about your payments. Reply within 5 days — if you don’t, WisoPay decides.</p>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="Needs your reply" value={String(needs.length)} sub={needs.length ? `${money(sum(needs), "TZS")} · ${daysLeft !== null ? `due in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}` : ""}` : "Nothing to answer"} />
        <Tile label="In review" value={String(review.length)} sub="WisoPay is deciding" />
        <Tile label="Won · 90 days" value={String(won90.length)} sub={`${money(sum(won90), "TZS")} kept`} />
        <Tile label="Refunded · 90 days" value={String(refunded90.length)} sub={money(sum(refunded90), "TZS")} />
      </div>

      <ol className={cx(CARD, "grid grid-cols-1 gap-4 p-5 md:grid-cols-3")} aria-label="How disputes work">
        {[
          ["A customer opens a dispute", "We hold the amount and tell you right away"],
          ["You reply with evidence", "Within 5 days — receipts, delivery notes, chats"],
          ["WisoPay decides", "Usually within 3 working days of your reply"],
        ].map(([t, s], i) => (
          <li key={t} className="flex items-start gap-3">
            <span className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-full bg-p-green-soft text-xs font-semibold text-p-green-ink">{i + 1}</span>
            <span>
              <span className="block text-sm font-medium">{t}</span>
              <span className="block text-xs text-p-muted">{s}</span>
            </span>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Dispute status" className="flex gap-1 rounded-full bg-p-soft p-1">
          {TABS.map((t) => {
            const count = t.value === "needs" ? needs.length : t.value === "review" ? review.length : t.value === "closed" ? closed.length : all.length;
            return (
              <button key={t.value} role="tab" aria-selected={tab === t.value} onClick={() => setTab(t.value)}
                className={cx("flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition", tab === t.value ? "bg-p-surface text-p-fg shadow-[0_1px_2px_rgba(10,20,15,0.08)]" : "text-p-muted hover:text-p-fg")}>
                {t.label}
                <span className="rounded-full bg-p-soft px-1.5 text-xs tabular-nums text-p-muted">{count}</span>
              </button>
            );
          })}
        </div>
        <input aria-label="Search disputes" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by customer or ID"
          className="h-10 w-full rounded-full border border-p-line bg-p-surface px-4 text-sm text-p-fg placeholder:text-p-faint outline-none focus:border-p-accent focus:ring-4 focus:ring-p-accent/15 sm:w-72" />
      </div>

      {rows === null && <p className="py-10 text-center text-sm text-p-muted">Loading…</p>}
      {rows && all.length === 0 && <Empty title="No disputes" body="When a customer reports a problem with a payment, it shows here." />}

      {rows && all.length > 0 && (
        <section className={cx(CARD, "overflow-hidden")}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-p-soft">
                <tr>
                  <th className="px-5 py-3 pl-6 text-left text-xs font-medium text-p-faint">Amount</th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-p-faint">Reason</th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-p-faint">Customer</th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-p-faint">Dispute ID</th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-p-faint">Status</th>
                  <th className="px-5 py-3 text-left text-xs font-medium text-p-faint">Reply by</th>
                  <th className="px-5 py-3 pr-6 text-right text-xs font-medium text-p-faint"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {listed.length === 0 && (
                  <tr><td colSpan={7} className="px-6 py-10 text-center text-sm text-p-muted">Nothing in this view.</td></tr>
                )}
                {listed.map((d) => (
                  <tr key={d.id} className="border-t border-p-line transition hover:bg-p-soft/60">
                    <td className="whitespace-nowrap py-4 pl-6 pr-5 font-semibold tabular-nums">{money(Number(d.amount), d.currency)}</td>
                    <td className="px-5 py-4 text-p-muted">{d.reason}</td>
                    <td className="whitespace-nowrap px-5 py-4 tabular-nums">{d.customerPhone ? maskPhone(d.customerPhone) : "—"}</td>
                    <td className="whitespace-nowrap px-5 py-4 font-mono text-xs text-p-muted">{d.id}</td>
                    <td className="whitespace-nowrap px-5 py-4"><StatusPill status={d.status} /></td>
                    <td className="whitespace-nowrap px-5 py-4 text-p-muted tabular-nums">{d.status === "OPEN" ? shortDate(d.dueAt) : isClosed(d) ? `Closed ${dayMonth(d.createdAt)}` : "—"}</td>
                    <td className="whitespace-nowrap py-4 pr-6 text-right">
                      <Button variant={isNeeds(d) ? "primary" : undefined} onClick={() => setOpenId(d.id)}>{isNeeds(d) ? "Reply" : "View"}</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="flex items-center justify-between border-t border-p-line px-6 py-4 text-sm text-p-muted">
            <span className="tabular-nums">Showing {listed.length} of {listed.length}</span>
          </footer>
        </section>
      )}
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <section className={cx(CARD, "p-5")}>
      <p className="text-[13px] text-p-muted">{label}</p>
      <p className="mt-2 text-[24px] font-semibold tracking-tight tabular-nums text-p-fg">{value}</p>
      <p className="mt-1 text-xs text-p-faint">{sub}</p>
    </section>
  );
}

function DisputeDetail({
  detail, loading, onBack, reply, setReply, canReply, busy, error, sent, onSend,
}: {
  detail: Dispute | null; loading: boolean; onBack: () => void; reply: string; setReply: (v: string) => void;
  canReply: boolean; busy: boolean; error: string; sent: boolean; onSend: () => void;
}) {
  if (loading || !detail) {
    return (
      <div className="space-y-4">
        <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-p-muted hover:text-p-fg"><ArrowLeft className="h-4 w-4" /> All disputes</button>
        <p className="py-10 text-center text-sm text-p-muted">Loading…</p>
      </div>
    );
  }
  const timeline = [
    { t: "Dispute opened", at: shortDate(detail.createdAt), done: true },
    { t: `${money(Number(detail.amount), detail.currency)} put on hold`, at: "", done: true },
    { t: "You replied", at: detail.messages?.some((m) => m.role === "merchant") ? shortDate(detail.messages.filter((m) => m.role === "merchant").slice(-1)[0].at) : "", done: !!detail.messages?.some((m) => m.role === "merchant") },
    { t: "WisoPay decides", at: detail.status === "OPEN" ? "After your reply" : detail.decision ? "Decided" : "", done: !canReply && detail.status !== "OPEN" && !!detail.decision },
  ];
  return (
    <div className="space-y-5">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-p-muted hover:text-p-fg"><ArrowLeft className="h-4 w-4" /> All disputes</button>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em]">“{detail.reason}”</h1>
          <p className="mt-1.5 text-[15px] text-p-muted">{detail.id} · {money(Number(detail.amount), detail.currency)} · opened {shortDate(detail.createdAt)}</p>
        </div>
        <StatusPill status={detail.status} />
      </header>

      {detail.status === "OPEN" && (
        <div className="flex items-start gap-3 rounded-2xl border border-p-warn/25 bg-p-warn/10 px-5 py-4">
          <Clock className="mt-0.5 h-4 w-4 flex-shrink-0 text-p-warn" />
          <div>
            <p className="text-sm font-medium">Reply by {shortDate(detail.dueAt)}</p>
            <p className="text-sm text-p-muted">If you don’t reply in time, WisoPay decides using the payment records only.</p>
          </div>
        </div>
      )}
      {(sent || detail.status === "INVESTIGATING") && (
        <div className="flex items-start gap-3 rounded-2xl border border-p-good/25 bg-p-good/10 px-5 py-4">
          <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-p-good" />
          <div>
            <p className="text-sm font-medium">Reply sent</p>
            <p className="text-sm text-p-muted">WisoPay will decide. The {money(Number(detail.amount), detail.currency)} stays on hold until then.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <section className={cx(CARD, "p-6")}>
            <h2 className="text-[17px] font-semibold">Conversation</h2>
            <div className="mt-4 space-y-3">
              {(detail.messages ?? []).map((m, i) => (
                <div key={i} className={cx("flex gap-3", m.role === "merchant" && "flex-row-reverse")}>
                  <span className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-full bg-p-soft text-[11px] font-semibold text-p-muted">
                    {m.role === "merchant" ? "You" : m.role === "staff" ? "W" : (m.author ?? "C").slice(0, 2).toUpperCase()}
                  </span>
                  <div className={cx("max-w-[80%] rounded-2xl px-4 py-3 text-sm", m.role === "merchant" ? "bg-p-green-soft text-p-fg" : "bg-p-soft text-p-fg")}>
                    <p className="mb-1 text-[11px] text-p-muted">
                      {m.role === "customer" ? "Customer" : m.role === "staff" ? "WisoPay" : "You"} · {shortDate(m.at)}
                    </p>
                    <p className="whitespace-pre-line">{m.body}</p>
                  </div>
                </div>
              ))}
              {(detail.messages ?? []).length === 0 && <p className="text-sm text-p-muted">No messages yet.</p>}
            </div>
          </section>

          {canReply && (
            <section className={cx(CARD, "p-6")}>
              <h2 className="text-[17px] font-semibold">Your reply</h2>
              <p className="mb-4 mt-0.5 text-[13px] text-p-muted">Explain what happened.</p>
              <form onSubmit={(e) => { e.preventDefault(); onSend(); }} className="space-y-3">
                <textarea value={reply} onChange={(e) => setReply(e.target.value)} maxLength={2000} rows={4}
                  placeholder="What happened, and any proof (receipt, order number)"
                  className="w-full rounded-2xl border border-p-line bg-p-soft px-4 py-3 text-sm text-p-fg placeholder:text-p-faint outline-none focus:border-p-accent focus:ring-4 focus:ring-p-accent/15" />
                {error && <p role="alert" className="text-sm text-p-bad">{error}</p>}
                <div className="flex justify-end">
                  <Button variant="primary" disabled={busy || reply.trim().length < 2}><Send className="h-4 w-4" /> {busy ? "Sending…" : "Send reply"}</Button>
                </div>
              </form>
            </section>
          )}
        </div>

        <div className="space-y-4">
          <section className={cx(CARD, "p-6")}>
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold">Disputed payment</h2>
              <span className="rounded-full bg-p-warn/15 px-2.5 py-1 text-xs font-medium text-p-warn">On hold</span>
            </div>
            <dl className="mt-4 divide-y divide-p-line text-sm">
              <Row k="Amount" v={money(Number(detail.amount), detail.currency)} />
              <Row k="Reference" v={detail.transaction} mono />
              <Row k="Phone" v={detail.customerPhone ? maskPhone(detail.customerPhone) : "—"} />
              <Row k="Opened" v={shortDate(detail.createdAt)} />
            </dl>
          </section>

          <section className={cx(CARD, "p-6")}>
            <h2 className="text-[17px] font-semibold">Timeline</h2>
            <ol className="mt-4 space-y-4">
              {timeline.map((s) => (
                <li key={s.t} className="flex items-start gap-3">
                  <span className={cx("mt-0.5 grid h-5 w-5 flex-shrink-0 place-items-center rounded-full", s.done ? "bg-p-accent text-p-accent-ink" : "bg-p-soft")}>
                    {s.done && <Check className="h-3 w-3" />}
                  </span>
                  <span>
                    <span className={cx("block text-sm", s.done ? "font-medium" : "text-p-muted")}>{s.t}</span>
                    {s.at && <span className="block text-xs text-p-muted">{s.at}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="text-p-muted">{k}</dt>
      <dd className={cx("text-right", mono && "font-mono text-xs")}>{v}</dd>
    </div>
  );
}

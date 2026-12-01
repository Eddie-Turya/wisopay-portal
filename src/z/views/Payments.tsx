import { tr } from "../i18n";

import { useEffect, useMemo, useState } from "react";
import { Banknote, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Download, Mail, MoreHorizontal, RotateCcw, Search, Smartphone, Plus } from "lucide-react";
import { date, download, money, toCSV, NETWORKS, type Payment, type PayStatus } from "../data";
import { useLive } from "../live";
import { api, ApiError } from "../api";
import { MARKETS, marketOf } from "../coverage";
import { Button, CopyText, Drawer, Empty, Modal, NetworkDot, PageHeader, Status, cx, td, th, trHover, useToast } from "../ui";
import Link from "../next";

const PER = 10;
type F = "all" | PayStatus;
type Range = "7" | "30" | "90" | "all";
type AmountF = "any" | "lt10" | "10to100" | "gt100";
const AMOUNTS: { value: AmountF; label: string }[] = [
  { value: "any", label: "Any amount" },
  { value: "lt10", label: "Under TZS 10,000" },
  { value: "10to100", label: "TZS 10,000–100,000" },
  { value: "gt100", label: "Over TZS 100,000" },
];
const inAmount = (a: number, f: AmountF) => f === "any" || (f === "lt10" && a < 10_000) || (f === "10to100" && a >= 10_000 && a <= 100_000) || (f === "gt100" && a > 100_000);
const RANGES: { value: Range; label: string }[] = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "all", label: "All time" },
];
const TABS: { value: F; label: string }[] = [
  { value: "all", label: "All" },
  { value: "succeeded", label: "Succeeded" },
  { value: "pending", label: "Processing" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
];
/** Customer phones in the list are masked (first 4 and last 3 digits), as in the Figma frame. Full number is in the drawer. */
const maskPhone = (s: string) => (s.length > 9 ? `${s.slice(0, 4)} ••• ${s.slice(-3)}` : s);
const initials = (name: string) => name.split(" ").filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase() || "?";

export function Payments() {
  const toast = useToast();
  const live = useLive();
  const rows = live.payments;
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<F>("all");
  const [net, setNet] = useState("all");
  const [range, setRange] = useState<Range>("30");
  const [amount, setAmount] = useState<AmountF>("any");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<Payment | null>(null);
  const [refund, setRefund] = useState<Payment | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length };
    for (const p of rows) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const since = range === "all" ? 0 : live.now - Number(range) * 86_400_000;
    return rows.filter(
      (p) =>
        (status === "all" || p.status === status) &&
        (net === "all" || p.network === net) &&
        p.createdAt >= since &&
        inAmount(p.amount, amount) &&
        (!s || [p.id, p.ref, p.customer, p.phone, p.email, String(p.amount)].some((x) => x.toLowerCase().includes(s))),
    );
  }, [rows, q, status, net, range, amount, live.now]);
  const collected = filtered.filter((p) => p.status === "succeeded").reduce((sum, p) => sum + p.amount, 0);
  const filtersActive = q !== "" || status !== "all" || net !== "all" || range !== "30" || amount !== "any";
  const clearFilters = () => { setQ(""); setStatus("all"); setNet("all"); setRange("30"); setAmount("any"); setPage(0); };

  const pages = Math.ceil(filtered.length / PER);
  const view = filtered.slice(page * PER, page * PER + PER);

  const exportCSV = () => {
    download(
      "wisopay-payments.csv",
      toCSV(filtered.map((p) => ({ id: p.id, reference: p.ref, amount: p.amount, currency: p.currency, fee: p.fee, status: p.status, customer: p.customer, phone: p.phone, network: p.network, date: new Date(p.createdAt).toISOString() }))),
    );
    toast(`Exported ${filtered.length} payments`);
  };

  const [refunding, setRefunding] = useState(false);
  const doRefund = async (p: Payment) => {
    setRefunding(true);
    try {
      await api(`/dashboard/transactions/${p.id}/refund`, { body: {}, env: live.env, idempotent: true });
      setRefund(null);
      setOpen(null);
      toast(`Refund of ${money(p.amount, p.currency)} recorded. WisoPay sends it to ${p.customer} within 1 working day`);
      void live.reload();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Refund failed", "bad");
    }
    setRefunding(false);
  };

  const from = filtered.length ? page * PER + 1 : 0;
  const to = Math.min(filtered.length, page * PER + PER);

  return (
    <>
      <PageHeader
        title={tr("Payments")}
        sub={tr("Every payment your customers have made, in one place.")}
        actions={
          <>
            <Button onClick={exportCSV}>
              <Download className="h-4 w-4" /> {tr("Export CSV")}
            </Button>
            <Link href="/portal/collect" className="inline-flex h-10 items-center gap-2 rounded-full bg-p-accent px-5 text-sm font-semibold text-p-accent-ink shadow-[0_2px_8px_rgba(14,186,129,0.25)] transition hover:opacity-90">
              <Plus className="h-4 w-4" /> {tr("Collect payment")}
            </Link>
          </>
        }
      />

      {/* Status tabs with counts (Figma: line tabs) */}
      <div role="tablist" aria-label={tr("Payment status")} className="flex gap-7 overflow-x-auto border-b border-p-line">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={status === t.value}
            onClick={() => { setStatus(t.value); setPage(0); }}
            className={cx(
              "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent",
              status === t.value ? "border-p-accent text-p-fg" : "border-transparent text-p-muted hover:text-p-fg",
            )}
          >
            {tr(t.label)}
            <span className="rounded-full bg-p-soft px-2 py-0.5 text-xs tabular-nums text-p-muted">{counts[t.value] ?? 0}</span>
          </button>
        ))}
      </div>

      {/* Filter bar (Figma: pill controls with icons and chevrons) */}
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <label className="relative flex h-10 w-full items-center sm:w-[320px]">
          <Search className="pointer-events-none absolute left-4 h-4 w-4 text-p-faint" />
          <input
            aria-label={tr("Search payments")}
            placeholder={tr("Search by customer, phone or reference")}
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(0); }}
            className="h-10 w-full rounded-full border border-p-line bg-p-surface pl-10 pr-4 text-sm text-p-fg placeholder:text-p-faint outline-none transition focus:border-p-accent focus:ring-4 focus:ring-p-accent/15"
          />
        </label>

        <FilterPill icon={Smartphone} display={net === "all" ? tr("Network") : net} active={net !== "all"} ariaLabel={tr("Network")} value={net} onChange={(v) => { setNet(v); setPage(0); }}>
          <option value="all">{tr("All networks")}</option>
          {MARKETS.map((m) => (
            <optgroup key={m.key} label={`${m.flag} ${m.name} · ${m.currency}`}>
              {NETWORKS.filter((n) => n.country === m.code && n.currency === m.currency).map((n) => (
                <option key={n.name} value={n.name}>{n.name}</option>
              ))}
            </optgroup>
          ))}
        </FilterPill>

        <FilterPill icon={CalendarDays} display={tr(RANGES.find((r) => r.value === range)?.label ?? "Last 30 days")} active ariaLabel={tr("Date range")} value={range} onChange={(v) => { setRange(v as Range); setPage(0); }}>
          {RANGES.map((r) => <option key={r.value} value={r.value}>{tr(r.label)}</option>)}
        </FilterPill>

        <FilterPill icon={Banknote} display={amount === "any" ? tr("Amount") : tr(AMOUNTS.find((a) => a.value === amount)?.label ?? "Amount")} active={amount !== "any"} ariaLabel={tr("Amount")} value={amount} onChange={(v) => { setAmount(v as AmountF); setPage(0); }}>
          {AMOUNTS.map((a) => <option key={a.value} value={a.value}>{tr(a.label)}</option>)}
        </FilterPill>

        {filtersActive && (
          <button onClick={clearFilters} className="px-2 text-sm font-medium text-p-green-ink hover:underline">{tr("Clear")}</button>
        )}
        <p className="ml-auto text-sm text-p-muted tabular-nums">
          {filtered.length.toLocaleString("en-US")} {tr("payments")} · {money(collected, "TZS")}
        </p>
      </div>

      <section className="mt-4 overflow-hidden rounded-2xl border border-p-line bg-p-panel shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
        {view.length === 0 ? (
          <Empty title={rows.length ? tr("No payments found") : tr("No payments yet")} body={rows.length ? tr("Try a different search or clear the filters.") : tr("Payments you collect through the API appear here.")} action={filtersActive ? <Button onClick={clearFilters}>{tr("Clear filters")}</Button> : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-p-soft">
                <tr>
                  <th className={cx(th, "pl-6")}>{tr("Amount")}</th>
                  <th className={th}>{tr("Status")}</th>
                  <th className={th}>{tr("Customer")}</th>
                  <th className={cx(th, "hidden lg:table-cell")}>{tr("Network")}</th>
                  <th className={cx(th, "hidden xl:table-cell")}>{tr("Reference")}</th>
                  <th className={cx(th, "text-right")}>{tr("Date")}</th>
                  <th className={cx(th, "w-12 pr-6")}><span className="sr-only">{tr("Actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {view.map((p) => (
                  <tr key={p.id} className={cx(trHover, "cursor-pointer")} onClick={() => setOpen(p)}>
                    <td className={cx(td, "pl-6 font-semibold tabular-nums")}>{money(p.amount, p.currency)}</td>
                    <td className={td}>
                      <Status s={p.status} />
                    </td>
                    <td className={td}>
                      <span className="flex items-center gap-3">
                        <span className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-full bg-p-soft text-[11px] font-semibold text-p-muted">{initials(p.customer)}</span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{p.customer}</span>
                          <span className="block truncate text-xs text-p-faint tabular-nums">{maskPhone(p.phone)}</span>
                        </span>
                      </span>
                    </td>
                    <td className={cx(td, "hidden text-p-muted lg:table-cell")}>
                      <span className="flex items-center gap-2">
                        <NetworkDot name={p.network} />
                        {p.network}
                      </span>
                    </td>
                    <td className={cx(td, "hidden font-mono text-xs text-p-muted xl:table-cell")}>{p.ref}</td>
                    <td className={cx(td, "text-right text-p-muted tabular-nums")}>{date(p.createdAt)}</td>
                    <td className={cx(td, "pr-6")}>
                      <button
                        aria-label={tr("Open payment details")}
                        onClick={(e) => { e.stopPropagation(); setOpen(p); }}
                        className="grid h-8 w-8 place-items-center rounded-lg text-p-muted hover:bg-p-soft hover:text-p-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-p-line px-6 py-4 text-sm text-p-muted">
          <span className="tabular-nums">{tr("Showing")} {from}–{to} {tr("of")} {filtered.length.toLocaleString("en-US")}</span>
          <div className="flex gap-2">
            <button disabled={page === 0} onClick={() => setPage((x) => Math.max(0, x - 1))} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-p-line bg-p-surface px-4 font-medium text-p-fg transition hover:bg-p-soft disabled:cursor-not-allowed disabled:opacity-50">
              <ChevronLeft className="h-4 w-4" /> {tr("Previous")}
            </button>
            <button disabled={page >= pages - 1} onClick={() => setPage((x) => Math.min(Math.max(pages - 1, 0), x + 1))} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-p-line bg-p-surface px-4 font-medium text-p-fg transition hover:bg-p-soft disabled:cursor-not-allowed disabled:opacity-50">
              {tr("Next")} <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </footer>
      </section>

      <Drawer
        open={!!open}
        onClose={() => setOpen(null)}
        title={tr("Payment")}
      >
        {open && (
          <PaymentDetail
            p={open}
            onRefund={() => setRefund(open)}
            onReceipt={() => toast(tr("Email receipts aren’t available yet"), "info")}
          />
        )}
      </Drawer>

      <Modal
        open={!!refund}
        onClose={() => setRefund(null)}
        title={tr("Refund payment")}
        footer={
          <>
            <Button onClick={() => setRefund(null)}>{tr("Cancel")}</Button>
            <Button variant="danger" disabled={refunding} onClick={() => refund && void doRefund(refund)}>
              {tr("Refund")} {refund && money(refund.amount, refund.currency)}
            </Button>
          </>
        }
      >
        {refund && (
          <p className="text-sm text-p-muted">
            {money(refund.amount, refund.currency)} {tr("will be sent back to")} <span className="font-medium text-p-fg">{refund.customer}</span> {tr("on")} {refund.network} ({refund.phone}{tr("). This can’t be undone.")}
          </p>
        )}
      </Modal>
    </>
  );
}

/** Figma filter control: pill with icon, current value and chevron. The native select sits on top, so it stays keyboard accessible. */
function FilterPill({ icon: Icon, display, active, ariaLabel, value, onChange, children }: { icon: React.ComponentType<{ className?: string }>; display: string; active: boolean; ariaLabel: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className={cx("relative inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition focus-within:ring-4 focus-within:ring-p-accent/15 hover:border-p-faint", active ? "border-p-accent/35 bg-p-green-soft text-p-green-ink" : "border-p-line bg-p-surface text-p-fg")}>
      <Icon className="h-4 w-4 flex-shrink-0" />
      <span>{display}</span>
      <ChevronDown className="h-4 w-4 flex-shrink-0 opacity-60" />
      <select aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0">
        {children}
      </select>
    </label>
  );
}

const STEP_LABEL: Record<string, string> = {
  CREATED: "Payment created",
  PENDING: "Prompt sent to the customer’s phone",
  PROCESSING: "Operator processing",
  SUCCESS: "Customer approved · funds added to balance",
  FAILED: "Payment failed",
  EXPIRED: "Customer didn’t approve in time",
  REVERSED: "Reversed by the operator",
  REFUNDED: "Fully refunded",
  PARTIALLY_REFUNDED: "Partly refunded",
};

function PaymentDetail({ p, onRefund, onReceipt }: { p: Payment; onRefund: () => void; onReceipt: () => void }) {
  const { env } = useLive();
  const [events, setEvents] = useState<{ to: string; at: string }[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [payer, setPayer] = useState<{ phone: string; network: string } | null>(null);
  useEffect(() => {
    api<{ events: { to: string; at: string }[]; failure: { message: string | null; code: string } | null; phoneNumber?: string; network?: string }>(`/dashboard/transactions/${p.id}`, { env })
      .then((d) => {
        setEvents(d.events);
        if (d.phoneNumber) setPayer({ phone: `+${d.phoneNumber}`, network: d.network ?? "" });
        setFailure(d.failure ? (d.failure.message ?? d.failure.code) : null);
      })
      .catch(() => setEvents([]));
  }, [p.id, env]);
  const steps = (events ?? []).map((e) => ({ t: e.to === "FAILED" && failure ? `Payment failed · ${failure}` : (STEP_LABEL[e.to] ?? e.to), at: Date.parse(e.at), bad: ["FAILED", "EXPIRED", "REVERSED"].includes(e.to) }));
  const net = p.amount - p.fee;
  const phone = payer?.phone ?? p.phone;
  const network = payer?.network || p.network;
  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3">
          <Status s={p.status} />
        </div>
        <p className="mt-4 text-[34px] font-semibold leading-none tracking-[-0.02em] tabular-nums">{money(p.amount, p.currency)}</p>
        <p className="mt-2 text-sm text-p-muted">{date(p.createdAt)} · {tr("via")} {network}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button disabled={p.status !== "succeeded"} onClick={onRefund} className="inline-flex h-10 items-center gap-2 rounded-full border border-p-line bg-p-surface px-4 text-sm font-medium text-p-fg transition hover:bg-p-soft disabled:opacity-40">
          <RotateCcw className="h-4 w-4" /> {tr("Refund")}
        </button>
        <button disabled={!p.email} title={p.email ? undefined : tr("No customer email on this payment")} onClick={onReceipt} className="inline-flex h-10 items-center gap-2 rounded-full border border-p-line bg-p-surface px-4 text-sm font-medium text-p-fg transition hover:bg-p-soft disabled:opacity-40">
          <Mail className="h-4 w-4" /> {tr("Send receipt")}
        </button>
        <span className="inline-flex"><CopyText text={p.id} display={tr("Copy ID")} /></span>
      </div>

      <div className="flex items-center gap-3 rounded-2xl bg-p-soft p-4">
        <span className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-p-surface text-xs font-semibold text-p-muted">{p.customer.split(" ").filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase() || "?"}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{p.customer}</span>
          <span className="block truncate text-xs text-p-muted tabular-nums">{phone}</span>
        </span>
      </div>

      <div>
        <p className="mb-3 text-sm font-semibold">{tr("Timeline")}</p>
        {events === null && <p className="text-xs text-p-faint">{tr("Loading…")}</p>}
        <ol className="space-y-4">
          {steps.map((s) => (
            <li key={s.t} className="flex items-start gap-3">
              <span className={cx("mt-0.5 grid h-6 w-6 flex-shrink-0 place-items-center rounded-full text-[11px]", s.bad ? "bg-p-bad/10 text-p-bad" : "bg-p-green-soft text-p-green-ink")}>{s.bad ? "!" : "✓"}</span>
              <span>
                <span className="block text-sm">{s.t}</span>
                <span className="block text-xs text-p-faint tabular-nums">{date(s.at)}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold">{tr("Details")}</p>
        <dl className="divide-y divide-p-line text-sm">
          <DetailRow k={tr("Payment ID")} v={<CopyText text={p.id} />} />
          <DetailRow k={tr("Your reference")} v={<span className="font-mono text-xs">{p.ref}</span>} />
          <DetailRow k={tr("Amount")} v={<span className="tabular-nums">{money(p.amount, p.currency)}</span>} />
          <DetailRow k={`${tr("WisoPay fee")} (${p.amount ? ((p.fee / p.amount) * 100).toFixed(1) : "0"}%)`} v={<span className="tabular-nums">− {money(p.fee, p.currency)}</span>} />
          <DetailRow k={tr("You receive")} v={<span className="font-semibold tabular-nums text-p-green-ink">{money(net, p.currency)}</span>} />
          <DetailRow k={tr("Phone")} v={<span className="tabular-nums">{phone}</span>} />
          <DetailRow k={tr("Network")} v={network} />
          <DetailRow k={tr("Country")} v={`${marketOf(p.country)?.flag ?? ""} ${marketOf(p.country)?.name ?? p.country}`} />
        </dl>
      </div>
    </div>
  );
}

const DetailRow = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-4 py-3">
    <dt className="text-p-muted">{k}</dt>
    <dd className="min-w-0 truncate text-right">{v}</dd>
  </div>
);


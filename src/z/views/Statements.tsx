import { tr } from "../i18n";

import { useEffect, useMemo, useState } from "react";
import { Download, FileText, Search, X, Mail } from "lucide-react";
import { date, money } from "../data";
import { useApi } from "../live";
import { downloadPortalFile, ApiError } from "../api";
import { Button, Empty, Modal, PageHeader, cx, td, th, useToast } from "../ui";

type LineType = "PAYMENT" | "PAYMENT_FEE" | "REFUND" | "WITHDRAWAL" | "WITHDRAWAL_FEE" | "WITHDRAWAL_RETURNED";
type Statement = {
  month: string;
  period: { from: string; to: string };
  openingBalance: number;
  closingBalance: number;
  summary: { paymentsCount: number; paymentsReceived: number; paymentFees: number; refunds: number; withdrawalsCount: number; withdrawalsRequested: number; withdrawalFees: number; withdrawalsReturned: number };
  lines: { at: string; type: LineType; description: string; reference: string | null; amount: number; balance: number }[];
};

const TYPE: Record<LineType, string> = {
  PAYMENT: "Payment",
  PAYMENT_FEE: "Payment fee",
  REFUND: "Refund",
  WITHDRAWAL: "Withdrawal",
  WITHDRAWAL_FEE: "Withdrawal fee",
  WITHDRAWAL_RETURNED: "Returned",
};

const monthLabel = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
};

/** Figma "W14 · Statements" (127:14419 list, 127:14823 preview). Same data and downloads as before. */
type Filter = "all" | "payments" | "fees" | "refunds" | "withdrawals";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "payments", label: "Payments" },
  { value: "fees", label: "Fees" },
  { value: "refunds", label: "Refunds" },
  { value: "withdrawals", label: "Withdrawals" },
];
const matchesFilter = (type: LineType, f: Filter) =>
  f === "all" ||
  (f === "payments" && type === "PAYMENT") ||
  (f === "fees" && (type === "PAYMENT_FEE" || type === "WITHDRAWAL_FEE")) ||
  (f === "refunds" && type === "REFUND") ||
  (f === "withdrawals" && (type === "WITHDRAWAL" || type === "WITHDRAWAL_RETURNED"));
const thisMonthKey = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 7);

export function Statements() {
  const toast = useToast();
  const months = useApi<{ data: string[] }>("/dashboard/statements");
  const [month, setMonth] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    if (!month && months.data?.data.length) setMonth(months.data.data[0]);
  }, [months.data, month]);
  const st = useApi<Statement>(month ? `/dashboard/statements/${month}` : null);
  const s = st.data && st.data.month === month ? st.data : null;
  const [busy, setBusy] = useState<"" | "pdf" | "csv">("");

  const lines = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (s?.lines ?? []).filter((l) => matchesFilter(l.type, filter) && (!needle || `${l.description} ${l.reference ?? ""}`.toLowerCase().includes(needle)));
  }, [s, filter, q]);

  const download = async (ext: "pdf" | "csv") => {
    setBusy(ext);
    try {
      await downloadPortalFile(`/statements/${month}.${ext}`, `wisopay-statement-${month}.${ext}`);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Download failed", "bad");
    }
    setBusy("");
  };

  const current = thisMonthKey();
  const moneyOut = s ? s.summary.refunds + s.summary.withdrawalsRequested - s.summary.withdrawalsReturned + s.summary.paymentFees + s.summary.withdrawalFees : 0;

  return (
    <>
      <PageHeader
        title={tr("Statements")}
        sub={tr("Every movement on your live balance, month by month. We also email last month’s statement on the 1st.")}
        actions={
          <>
            <Button disabled={!s || !!busy} onClick={() => void download("csv")}>
              <Download className="h-4 w-4" /> {busy === "csv" ? tr("Preparing…") : tr("CSV")}
            </Button>
            <Button variant="primary" disabled={!s || !!busy} onClick={() => void download("pdf")}>
              <FileText className="h-4 w-4" /> {busy === "pdf" ? tr("Preparing…") : tr("Download PDF")}
            </Button>
          </>
        }
      />

      {(months.error || st.error) && <p className="mb-4 text-sm text-p-bad">{months.error || st.error}</p>}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
        {/* Months */}
        <aside className="space-y-2.5">
          {(months.data?.data ?? []).map((m) => {
            const active = m === month;
            const inProgress = m === current;
            return (
              <button key={m} onClick={() => { setMonth(m); setFilter("all"); setQ(""); }} aria-current={active ? "true" : undefined}
                className={cx("w-full rounded-2xl border bg-p-panel px-4 py-3.5 text-left transition hover:bg-p-soft/60 focus:outline-none focus-visible:ring-4 focus-visible:ring-p-accent/20", active ? "border-p-accent/60 shadow-[0_0_0_1px_rgba(14,186,129,0.25)]" : "border-p-line")}>
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{monthLabel(m)}</span>
                  <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-medium", inProgress ? "bg-p-warn/15 text-p-warn" : "bg-p-good/10 text-p-good")}>{inProgress ? tr("In progress") : tr("Ready")}</span>
                </span>
                {active && s && <span className="mt-1 block text-xs text-p-muted tabular-nums">{tr("Closing")} {money(s.closingBalance, "TZS")}</span>}
              </button>
            );
          })}
          {(months.data?.data ?? []).length === 0 && !months.loading && <p className="text-sm text-p-muted">{tr("No statements yet.")}</p>}
          <p className="flex items-start gap-2 rounded-2xl bg-p-soft px-4 py-3 text-xs text-p-muted">
            <Mail className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" /> {tr("Last month’s statement is emailed to your account on the 1st.")}
          </p>
          {s && (
            <Button className="w-full" onClick={() => setPreview(true)}><FileText className="h-4 w-4" /> {tr("Preview statement")}</Button>
          )}
        </aside>

        <div className="min-w-0 space-y-5">
          {/* Stat tiles */}
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Tile label={tr("Opening balance")} value={s ? money(s.openingBalance, "TZS") : "—"} sub={s ? s.period.from : ""} />
            <Tile label={tr("Money in")} value={s ? money(s.summary.paymentsReceived, "TZS") : "—"} sub={s ? `${s.summary.paymentsCount} ${tr("payments")}` : ""} />
            <Tile label={tr("Money out")} value={s ? money(moneyOut, "TZS") : "—"} sub={s ? `${s.summary.refunds ? `${tr("refunds")} · ` : ""}${tr("fees")} ${money(s.summary.paymentFees + s.summary.withdrawalFees, "TZS")}` : ""} />
            <Tile label={tr("Closing balance")} value={s ? money(s.closingBalance, "TZS") : "—"} sub={s ? s.period.to : ""} />
          </div>

          {/* Ledger */}
          <section className="overflow-hidden rounded-2xl border border-p-line bg-p-panel shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
            <header className="flex flex-wrap items-start justify-between gap-3 px-6 pt-5 pb-4">
              <div>
                <h2 className="text-[17px] font-semibold">{tr("Ledger")}</h2>
                <p className="mt-0.5 text-[13px] text-p-muted">{tr("Live payments only · East Africa Time")}</p>
              </div>
              <label className="relative flex w-full items-center sm:w-64">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-p-faint" />
                <input aria-label={tr("Search ledger")} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search")}
                  className="h-10 w-full rounded-full border border-p-line bg-p-surface pl-10 pr-9 text-sm outline-none placeholder:text-p-faint focus:border-p-accent focus:ring-4 focus:ring-p-accent/15" />
                {q && <button aria-label={tr("Clear search")} onClick={() => setQ("")} className="absolute right-3 text-p-faint hover:text-p-fg"><X className="h-3.5 w-3.5" /></button>}
              </label>
            </header>
            <div role="tablist" aria-label={tr("Ledger filter")} className="flex gap-1 overflow-x-auto px-6 pb-4">
              {FILTERS.map((f) => (
                <button key={f.value} role="tab" aria-selected={filter === f.value} onClick={() => setFilter(f.value)}
                  className={cx("whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition", filter === f.value ? "bg-p-soft text-p-fg" : "text-p-muted hover:text-p-fg")}>
                  {tr(f.label)}
                </button>
              ))}
            </div>
            {!s ? (
              <p className="px-6 pb-10 text-center text-sm text-p-muted">{st.loading || months.loading ? tr("Loading…") : tr("Choose a month.")}</p>
            ) : s.lines.length === 0 ? (
              <Empty title={tr("No movements this month")} body={tr("Payments, fees, refunds and withdrawals on your live balance appear here.")} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-p-soft">
                    <tr>
                      <th className={cx(th, "pl-6")}>{tr("Date")}</th>
                      <th className={th}>{tr("Type")}</th>
                      <th className={th}>{tr("Description")}</th>
                      <th className={cx(th, "text-right")}>{tr("Amount")}</th>
                      <th className={cx(th, "pr-6 text-right")}>{tr("Balance")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.length === 0 && <tr><td colSpan={5} className="px-6 py-10 text-center text-sm text-p-muted">{tr("Nothing matches.")}</td></tr>}
                    {lines.map((l, i) => (
                      <tr key={i} className="border-t border-p-line">
                        <td className={cx(td, "pl-6 text-p-muted tabular-nums")}>{date(Date.parse(l.at) + 3 * 3_600_000)}</td>
                        <td className={td}>
                          <span className={cx("rounded-full px-2.5 py-1 text-xs font-medium", l.amount >= 0 ? "bg-p-good/10 text-p-good" : l.type.endsWith("FEE") ? "bg-p-warn/15 text-p-warn" : l.type === "REFUND" ? "bg-p-info/10 text-p-info" : "bg-p-soft text-p-muted")}>{tr(TYPE[l.type])}</span>
                        </td>
                        <td className={cx(td, "max-w-[360px] truncate")} title={l.reference ?? undefined}>{l.description}</td>
                        <td className={cx(td, "text-right font-medium tabular-nums", l.amount > 0 && "text-p-good")}>
                          {l.amount > 0 ? "+" : ""}{Math.round(l.amount).toLocaleString("en-US")}
                        </td>
                        <td className={cx(td, "pr-6 text-right tabular-nums text-p-muted")}>{Math.round(l.balance).toLocaleString("en-US")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Summary */}
          {s && (
            <section className="rounded-2xl border border-p-line bg-p-panel p-6 shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
              <h2 className="text-[17px] font-semibold">{tr("Summary")}</h2>
              <p className="mt-0.5 text-[13px] text-p-muted">{monthLabel(s.month)} · TZS</p>
              <dl className="mt-4 divide-y divide-p-line text-sm">
                {summaryRows(s).map(([k, v, strong]) => (
                  <div key={String(k)} className="flex items-center justify-between py-3">
                    <dt className={cx(strong ? "font-semibold" : "text-p-muted")}>{String(k)}</dt>
                    <dd className={cx("tabular-nums", strong && "text-base font-semibold")}>{money(Number(v) || 0, "TZS")}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <p className="text-xs text-p-faint">{tr("A withdrawal’s fee is listed on its own line, separate from the amount sent to you. Test-mode payments never appear here.")}</p>
        </div>
      </div>

      <Modal open={preview && !!s} onClose={() => setPreview(false)} title={s ? `${monthLabel(s.month)} ${tr("statement")}` : tr("Statement")}
        footer={
          <>
            <Button onClick={() => void download("csv")} disabled={!!busy}><Download className="h-4 w-4" /> {tr("CSV")}</Button>
            <Button variant="primary" onClick={() => void download("pdf")} disabled={!!busy}><FileText className="h-4 w-4" /> {busy === "pdf" ? tr("Preparing…") : tr("Download PDF")}</Button>
          </>
        }>
        {s && (
          <div className="space-y-4">
            <p className="text-sm text-p-muted">{tr("Check it, then download it.")}</p>
            <div className="rounded-2xl bg-p-soft p-4">
              <div className="rounded-xl bg-p-surface p-5">
                <p className="text-sm font-semibold">WisoPay {tr("statement")}</p>
                <p className="text-xs text-p-muted">{s.period.from} – {s.period.to} · TZS</p>
                <dl className="mt-4 divide-y divide-p-line text-sm">
                  {summaryRows(s).map(([k, v, strong]) => (
                    <div key={String(k)} className="flex justify-between py-2">
                      <dt className={cx(strong ? "font-semibold" : "text-p-muted")}>{String(k)}</dt>
                      <dd className="tabular-nums">{money(Number(v) || 0, "TZS")}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function summaryRows(s: Statement): [string, number, boolean?][] {
  return [
    ["Opening balance", s.openingBalance, true],
    [`Payments received (${s.summary.paymentsCount})`, s.summary.paymentsReceived],
    ["Payment fees", -s.summary.paymentFees],
    ["Refunds", -s.summary.refunds],
    [`Withdrawals requested (${s.summary.withdrawalsCount})`, -s.summary.withdrawalsRequested],
    ["Withdrawal fees", -s.summary.withdrawalFees],
    ["Withdrawals returned", s.summary.withdrawalsReturned],
    ["Closing balance", s.closingBalance, true],
  ];
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <section className="rounded-2xl border border-p-line bg-p-panel p-5 shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
      <p className="text-[13px] text-p-muted">{label}</p>
      <p className="mt-2 text-[24px] font-semibold tracking-tight tabular-nums text-p-fg">{value}</p>
      <p className="mt-1 text-xs text-p-faint">{sub}</p>
    </section>
  );
}

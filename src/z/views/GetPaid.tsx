import { tr } from "../i18n";

import { useMemo, useState } from "react";
import { ArrowLeft, Download, Link2, Search, Send, Smartphone } from "lucide-react";
import Link from "../next";
import { date, money, usd, download, toCSV } from "../data";
import { useApi, useLive } from "../live";
import { Avatar, Button, NetworkDot, PageHeader, Status, cx, td, th, trHover } from "../ui";

/* ================= Customers (Figma W8.1 list, W8.2 detail) ================= */

type Cust = { phone: string; name: string; email: string; count: number; attempts: number; total: number; last: number; network: string };
type Filter = "all" | "repeat" | "new";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "repeat", label: "Repeat" },
  { value: "new", label: "New this month" },
];
const PER = 10;
const maskPhone = (s: string) => (s.length > 9 ? `${s.slice(0, 4)} ••• ${s.slice(-3)}` : s);
const monthStart = () => {
  const eat = new Date(Date.now() + 3 * 3_600_000);
  return Date.UTC(eat.getUTCFullYear(), eat.getUTCMonth(), 1) - 3 * 3_600_000;
};

export function Customers() {
  const { payments, env } = useLive();
  const custQ = useApi<{ data: Cust[] }>("/dashboard/customers", env);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(0);
  const [openPhone, setOpenPhone] = useState<string | null>(null);

  const all = useMemo(() => [...(custQ.data?.data ?? [])].sort((a, b) => b.total - a.total), [custQ.data]);
  const start = monthStart();
  const newThisMonth = all.filter((c) => c.last >= start && c.attempts === c.count).length;
  const repeat = all.filter((c) => c.count > 1).length;
  const filtered = all
    .filter((c) => filter === "all" || (filter === "repeat" ? c.count > 1 : c.last >= start && c.attempts === c.count))
    .filter((c) => !q || (c.name + c.phone + c.email).toLowerCase().includes(q.toLowerCase()));

  const open = openPhone ? all.find((c) => c.phone === openPhone) ?? null : null;
  if (open) return <CustomerDetail c={open} payments={payments} onBack={() => setOpenPhone(null)} />;

  const exportCSV = () =>
    download("wisopay-customers.csv", toCSV(filtered.map((c) => ({ name: c.name, phone: c.phone, email: c.email, payments: c.count, total: c.total, last_payment: new Date(c.last).toISOString() }))));

  return (
    <>
      <PageHeader title={tr("Customers")} sub={tr("Everyone who has paid you, with their full history.")} actions={<Button onClick={exportCSV} disabled={!filtered.length}><Download className="h-4 w-4" /> {tr("Export CSV")}</Button>} />

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Tile label={tr("Total customers")} value={all.length.toLocaleString("en-US")} sub={`+${newThisMonth} ${tr("this month")}`} />
        <Tile label={tr("Repeat customers")} value={all.length ? `${Math.round((repeat / all.length) * 100)}%` : "—"} sub={tr("paid more than once")} />
        <Tile label={tr("Average lifetime value")} value={usd(all.length ? all.reduce((s, c) => s + c.total, 0) / all.length : 0)} sub={tr("per customer")} />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <label className="relative flex w-full items-center sm:w-[340px]">
          <Search className="pointer-events-none absolute left-4 h-4 w-4 text-p-faint" />
          <input aria-label={tr("Search customers")} placeholder={tr("Search by name, phone or email")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }}
            className="h-10 w-full rounded-full border border-p-line bg-p-surface pl-10 pr-4 text-sm outline-none placeholder:text-p-faint focus:border-p-accent focus:ring-4 focus:ring-p-accent/15" />
        </label>
        <div role="tablist" aria-label={tr("Customer filter")} className="flex gap-1 rounded-full bg-p-soft p-1">
          {FILTERS.map((f) => (
            <button key={f.value} role="tab" aria-selected={filter === f.value} onClick={() => { setFilter(f.value); setPage(0); }}
              className={cx("whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition", filter === f.value ? "bg-p-surface text-p-fg shadow-[0_1px_2px_rgba(10,20,15,0.08)]" : "text-p-muted hover:text-p-fg")}>
              {tr(f.label)}
            </button>
          ))}
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-p-line bg-p-panel shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-p-soft">
              <tr>
                <th className={cx(th, "pl-6")}>{tr("Customer")}</th>
                <th className={cx(th, "hidden md:table-cell")}>{tr("Usual network")}</th>
                <th className={cx(th, "text-right")}>{tr("Payments")}</th>
                <th className={cx(th, "text-right")}>{tr("Total spent")}</th>
                <th className={cx(th, "pr-6 text-right")}>{tr("Last payment")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={5} className="px-6 py-10 text-center text-sm text-p-muted">
                  {custQ.loading ? tr("Loading…") : all.length ? tr("No customers match.") : tr("Customers appear here after their first payment.")}
                </td></tr>
              )}
              {filtered.slice(page * PER, page * PER + PER).map((c) => (
                <tr key={c.phone} className={trHover} onClick={() => setOpenPhone(c.phone)}>
                  <td className={cx(td, "pl-6")}>
                    <span className="flex items-center gap-3">
                      <Avatar name={c.name} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{c.name}</span>
                        <span className="block truncate text-xs text-p-faint">{c.email || maskPhone(c.phone)}</span>
                      </span>
                    </span>
                  </td>
                  <td className={cx(td, "hidden text-p-muted md:table-cell")}>{c.network ? <span className="flex items-center gap-2"><NetworkDot name={c.network} />{c.network}</span> : "—"}</td>
                  <td className={cx(td, "text-right tabular-nums")}>{c.count}</td>
                  <td className={cx(td, "text-right font-semibold tabular-nums")}>{usd(c.total)}</td>
                  <td className={cx(td, "pr-6 text-right text-p-muted tabular-nums")}>{date(c.last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <footer className="flex items-center justify-between border-t border-p-line px-6 py-4 text-sm text-p-muted">
          <span className="tabular-nums">{tr("Showing")} {filtered.length ? page * PER + 1 : 0}–{Math.min(filtered.length, page * PER + PER)} {tr("of")} {filtered.length}</span>
          <div className="flex gap-2">
            <button disabled={page === 0} onClick={() => setPage((x) => Math.max(0, x - 1))} className="h-9 rounded-full border border-p-line bg-p-surface px-4 font-medium text-p-fg transition hover:bg-p-soft disabled:opacity-50">{tr("Previous")}</button>
            <button disabled={(page + 1) * PER >= filtered.length} onClick={() => setPage((x) => x + 1)} className="h-9 rounded-full border border-p-line bg-p-surface px-4 font-medium text-p-fg transition hover:bg-p-soft disabled:opacity-50">{tr("Next")}</button>
          </div>
        </footer>
      </section>
    </>
  );
}

function CustomerDetail({ c, payments, onBack }: { c: Cust; payments: { id: string; phone: string; amount: number; currency: string; status: string; ref: string; createdAt: number; refunded?: boolean }[]; onBack: () => void }) {
  const mine = payments.filter((p) => p.phone === c.phone);
  const refunds = mine.filter((p) => p.status === "refunded").length;
  const initials = c.name.split(" ").filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
  return (
    <div className="space-y-5">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-p-muted hover:text-p-fg"><ArrowLeft className="h-4 w-4" /> {tr("All customers")}</button>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
        <section className="rounded-2xl border border-p-line bg-p-panel p-6 shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-p-green-soft text-xl font-semibold text-p-green-ink">{initials}</span>
          <h1 className="mt-4 text-[26px] font-semibold tracking-tight">{c.name}</h1>
          <ul className="mt-5 space-y-3 text-sm">
            <li className="flex items-center gap-3"><Smartphone className="h-4 w-4 text-p-muted" /> <span className="tabular-nums">{c.phone}</span></li>
            {c.email && <li className="flex items-center gap-3"><Send className="h-4 w-4 text-p-muted" /> <span>{c.email}</span></li>}
            {c.network && <li className="flex items-center gap-3"><NetworkDot name={c.network} /> <span>{tr("Usually pays with")} {c.network}</span></li>}
          </ul>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href="/portal/collect" className="inline-flex h-10 items-center gap-2 rounded-full bg-p-accent px-5 text-sm font-semibold text-p-accent-ink hover:opacity-90"><Send className="h-4 w-4" /> {tr("Request payment")}</Link>
            <Link href="/portal/payment-links" className="inline-flex h-10 items-center gap-2 rounded-full border border-p-line bg-p-surface px-5 text-sm font-medium hover:bg-p-soft"><Link2 className="h-4 w-4" /> {tr("Send link")}</Link>
          </div>
        </section>

        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Tile label={tr("Total spent")} value={usd(c.total)} sub={`${c.count} ${tr("payments")}`} />
            <Tile label={tr("Average payment")} value={usd(c.count ? c.total / c.count : 0)} sub={`${tr("last")}: ${date(c.last)}`} />
            <Tile label={tr("Refunds")} value={String(refunds)} sub={refunds ? tr("refunded payments") : tr("no refunds")} />
          </div>
          <section className="overflow-hidden rounded-2xl border border-p-line bg-p-panel shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
            <header className="flex items-center justify-between px-6 py-4"><h2 className="text-[17px] font-semibold">{tr("Payments")}</h2></header>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-p-soft">
                  <tr>
                    <th className={cx(th, "pl-6")}>{tr("Amount")}</th>
                    <th className={th}>{tr("Status")}</th>
                    <th className={th}>{tr("Reference")}</th>
                    <th className={cx(th, "pr-6 text-right")}>{tr("Date")}</th>
                  </tr>
                </thead>
                <tbody>
                  {mine.length === 0 && <tr><td colSpan={4} className="px-6 py-10 text-center text-sm text-p-muted">{tr("No payments loaded for this customer yet.")}</td></tr>}
                  {mine.map((p) => (
                    <tr key={p.id} className="border-t border-p-line">
                      <td className={cx(td, "pl-6 font-semibold tabular-nums")}>{money(p.amount, p.currency)}</td>
                      <td className={td}><Status s={p.status} /></td>
                      <td className={cx(td, "font-mono text-xs text-p-muted")}>{p.ref}</td>
                      <td className={cx(td, "pr-6 text-right text-p-muted tabular-nums")}>{date(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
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

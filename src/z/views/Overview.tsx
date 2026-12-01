import { tr } from "../i18n";

import Link from "../next";
import { useMemo, useState } from "react";
import { ArrowRight, ArrowUpFromLine, Link2, Info, Smartphone, Wallet, Landmark } from "lucide-react";
import { compact, date, inUSD, money, usd } from "../data";
import { dailySeries, totalUSD, useLive, useNetworkVolume } from "../live";
import { AreaChart, BarList } from "../charts";
import { NetworkDot, Segmented, Status, cx, td, th, trHover } from "../ui";
import { usePortal } from "../Shell";
import { MARKETS } from "../coverage";
import { useAccount } from "../account";
import { Onboarding } from "./Onboarding";

type Kind = "collections" | "payouts" | "all";
type Range = "7" | "30" | "90";

/** Figma "W2.1 · Home" (88:5169) and "W2.2 · Home test mode" (89:5273). Data and API calls unchanged. */
function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return tr("Good morning");
  if (h < 17) return tr("Good afternoon");
  return tr("Good evening");
}

const CARD = "rounded-2xl border border-p-line bg-p-panel shadow-[0_2px_8px_rgba(10,20,15,0.04)]";

export function Overview() {
  const { business } = usePortal();
  const { payments, payouts, settlements, balances, now } = useLive();
  const [kind, setKind] = useState<Kind>("collections");
  const [range, setRange] = useState<Range>("30");
  const days = Number(range);

  const series = useMemo(() => dailySeries(payments, payouts, days, kind, now), [payments, payouts, days, kind, now]);
  const prev = useMemo(() => dailySeries(payments, payouts, days * 2, kind, now).slice(0, days), [payments, payouts, days, kind, now]);
  const total = series.reduce((s, d) => s + d.v, 0);
  const prevTotal = prev.reduce((s, d) => s + d.v, 0);
  const count = series.reduce((s, d) => s + (d.n ?? 0), 0);

  const start = series[0].t;
  const inRange = payments.filter((p) => p.createdAt >= start);
  const ok = inRange.filter((p) => p.status === "succeeded").length;
  const tried = inRange.filter((p) => p.status !== "refunded").length;
  const successRate = tried ? (ok / tried) * 100 : 0;
  const next = settlements.find((x) => x.status === "scheduled" || x.status === "in_transit") ?? settlements[0];
  const available = totalUSD(balances, "available");
  const held = totalUSD(balances, "pending");

  const netVolume = useNetworkVolume(days);
  const byNetwork = (netVolume ?? []).map((n) => ({ label: n.label, value: n.value, dot: <NetworkDot name={n.label} /> })).sort((a, b) => b.value - a.value).slice(0, 8);
  // Any market the merchant has taken a payment in during the range (pending or failed too), not only successful ones.
  const markets = [...new Set(inRange.map((p) => p.country).filter(Boolean))];
  const change = prevTotal ? ((total - prevTotal) / prevTotal) * 100 : 0;

  return (
    <div className="space-y-5">
      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.02em] text-p-fg">
            {greeting()}, {business}
          </h1>
          <p className="mt-1 text-[15px] text-p-muted">{tr("Here’s how your business is doing today.")}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/portal/payment-links" className="inline-flex h-11 items-center gap-2 rounded-full border border-p-line bg-p-surface px-5 text-sm font-medium text-p-fg transition hover:bg-p-soft">
            <Link2 className="h-4 w-4" /> {tr("Create payment link")}
          </Link>
          <Link href="/portal/collect" className="inline-flex h-11 items-center gap-2 rounded-full bg-p-accent px-5 text-sm font-semibold text-p-accent-ink shadow-[0_2px_8px_rgba(14,186,129,0.25)] transition hover:opacity-90">
            <Smartphone className="h-4 w-4" /> {tr("Collect payment")}
          </Link>
        </div>
      </div>

      {/* Row 1: overview chart and balance */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className={cx(CARD, "p-6")}>
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-p-fg">{tr("Payments overview")}</h2>
              <p className="mt-0.5 text-[13px] text-p-muted">{tr("Completed payments in TZS")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Segmented layoutId="ov-kind" value={kind} onChange={setKind} options={[{ value: "collections", label: tr("Collections") }, { value: "payouts", label: tr("Payouts") }, { value: "all", label: tr("All") }]} />
              <Segmented layoutId="ov-range" value={range} onChange={setRange} options={[{ value: "7", label: tr("7d") }, { value: "30", label: tr("30d") }, { value: "90", label: tr("90d") }]} />
            </div>
          </header>

          <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
            <div>
              <dt className="text-[13px] text-p-muted">{tr("Volume")}</dt>
              <dd className="mt-1 flex items-center gap-2">
                <span className="text-[22px] font-semibold tracking-tight tabular-nums text-p-fg">{usd(total)}</span>
                {prevTotal > 0 && (
                  <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium", change >= 0 ? "bg-p-good/10 text-p-good" : "bg-p-bad/10 text-p-bad")}>
                    {change >= 0 ? "+" : ""}{change.toFixed(1)}%
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-p-muted">{tr("Transactions")}</dt>
              <dd className="mt-1 text-[22px] font-semibold tracking-tight tabular-nums text-p-fg">{count.toLocaleString("en-US")}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-p-muted">{tr("Success rate")}</dt>
              <dd className="mt-1 text-[22px] font-semibold tracking-tight tabular-nums text-p-fg">{tried ? `${successRate.toFixed(1)}%` : "—"}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-p-muted">{tr("Active markets")}</dt>
              <dd className="mt-1 text-[22px] font-semibold tracking-tight text-p-fg">
                {markets.length} <span className="text-base">{markets.slice(0, 6).map((c) => MARKETS.find((m) => m.code === c)?.flag).join(" ")}</span>
              </dd>
            </div>
          </dl>

          <div className="mt-5">
            <AreaChart data={series} countLabel={kind === "payouts" ? "payouts" : "transactions"} />
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-p-faint">
            <Info className="h-3.5 w-3.5" /> {tr("Completed payments in TZS.")}
          </p>
        </section>

        {/* Balance card (Figma hero card: dark in both themes) */}
        <section className="flex flex-col rounded-2xl bg-[var(--p-card-hero)] p-6 text-white shadow-[0_24px_48px_-8px_rgba(10,20,15,0.12)]">
          <p className="text-[13px] text-white/60">{tr("Available to withdraw")}</p>
          <p className="mt-2 text-[40px] font-semibold leading-none tracking-[-0.02em] tabular-nums">{usd(available)}</p>
          <p className="mt-3 text-[13px] text-white/60 tabular-nums">+ {usd(held)} {tr("held for withdrawals in progress")}</p>

          <div className="mt-6 flex gap-2.5">
            <Link href="/portal/settlements?withdraw=1" className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-p-accent text-sm font-semibold text-p-accent-ink transition hover:opacity-90">
              <ArrowUpFromLine className="h-4 w-4" /> {tr("Withdraw")}
            </Link>
            <Link href="/portal/balances" className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-white/15 bg-white/10 text-sm font-medium text-white transition hover:bg-white/15">
              {tr("View balances")}
            </Link>
          </div>

          <div className="mt-6 border-t border-white/10 pt-5">
            {next?.bank ? (
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10"><Landmark className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{next.bank}</p>
                  <p className="text-xs text-white/60">{tr("Payout account")}</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10"><Wallet className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{tr("No payout account yet")}</p>
                  <p className="text-xs text-white/60">{tr("Add one to withdraw")}</p>
                </div>
                <Link href="/portal/settings" className="text-sm font-semibold text-p-accent hover:underline">{tr("Add")}</Link>
              </div>
            )}
            <p className="mt-4 text-xs text-white/60">{tr("Last withdrawal")}</p>
            <p className="mt-0.5 text-sm font-medium">{next ? `${date(next.date)} · ${money(next.amount, next.currency)}` : tr("None yet")}</p>
          </div>
        </section>
      </div>

      {/* Row 2: stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label={tr("Avg. payment")} value={usd(ok ? inRange.filter((p) => p.status === "succeeded").reduce((s, p) => s + inUSD(p.amount, p.currency), 0) / ok : 0)} sub={tr("per successful payment")} />
        <StatTile label={tr("Paid out")} value={usd(payouts.filter((p) => p.createdAt >= start && p.status === "paid").reduce((s, p) => s + inUSD(p.amount, p.currency), 0))} sub={`${tr("last")} ${days} ${tr("days")}`} />
        <StatTile label={tr("Refunds")} value={String(inRange.filter((p) => p.status === "refunded").length)} sub={`${tr("last")} ${days} ${tr("days")}`} />
        <StatTile label={tr("Success rate")} value={tried ? `${successRate.toFixed(1)}%` : "—"} sub={`${tr("last")} ${days} ${tr("days")}`} />
      </div>

      {/* Row 3: recent payments and volume by network */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className={cx(CARD, "overflow-hidden")}>
          <header className="flex items-center justify-between px-6 py-5">
            <h2 className="text-[17px] font-semibold text-p-fg">{tr("Recent payments")}</h2>
            <Link href="/portal/payments" className="flex items-center gap-1.5 text-sm font-medium text-p-muted hover:text-p-fg">
              {tr("View all")} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-p-soft">
                <tr>
                  <th className={cx(th, "pl-6")}>{tr("Amount")}</th>
                  <th className={th}>{tr("Status")}</th>
                  <th className={th}>{tr("Customer")}</th>
                  <th className={cx(th, "hidden md:table-cell")}>{tr("Network")}</th>
                  <th className={cx(th, "pr-6 text-right")}>{tr("Date")}</th>
                </tr>
              </thead>
              <tbody>
                {payments.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-sm text-p-muted">
                      {tr("No payments yet. Collect one with a USSD push, a payment link or your API key.")}
                    </td>
                  </tr>
                )}
                {payments.slice(0, 5).map((p) => (
                  <tr key={p.id} className={trHover}>
                    <td className={cx(td, "pl-6 font-medium tabular-nums")}>{money(p.amount, p.currency)}</td>
                    <td className={td}>
                      <Status s={p.status} />
                    </td>
                    <td className={td}>{p.customer}</td>
                    <td className={cx(td, "hidden text-p-muted md:table-cell")}>
                      <span className="flex items-center gap-2">
                        <NetworkDot name={p.network} />
                        {p.network}
                      </span>
                    </td>
                    <td className={cx(td, "pr-6 text-right text-p-muted tabular-nums")}>{date(p.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={cx(CARD, "p-6")}>
          <h2 className="text-[17px] font-semibold text-p-fg">{tr("Volume by network")}</h2>
          <p className="mb-5 mt-0.5 text-[13px] text-p-muted">{tr("Last")} {days} {tr("days")}</p>
          {netVolume === null ? (
            <p className="py-8 text-center text-sm text-p-muted">{tr("Loading…")}</p>
          ) : byNetwork.length ? (
            <BarList items={byNetwork} format={(v) => `${compact(v)}`} />
          ) : (
            <p className="py-8 text-center text-sm text-p-muted">{tr("No successful payments in this period.")}</p>
          )}
        </section>
      </div>
    </div>
  );
}

function StatTile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <section className={cx(CARD, "p-5")}>
      <p className="text-[13px] text-p-muted">{label}</p>
      <p className="mt-2 text-[24px] font-semibold tracking-tight tabular-nums text-p-fg">{value}</p>
      <p className="mt-1 text-xs text-p-faint">{sub}</p>
    </section>
  );
}

/** Home: setup checklist until verified, then the full overview. */
export function Home() {
  const { verified } = useAccount();
  return verified ? <Overview /> : <Onboarding />;
}

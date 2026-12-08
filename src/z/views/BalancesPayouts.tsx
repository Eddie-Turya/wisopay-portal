import { tr } from "../i18n";
import { useMemo } from "react";

import { useRouter, useSearchParams } from "../next";
import { ArrowUpFromLine, Landmark, Send } from "lucide-react";
import { money, NETWORKS } from "../data";
import { useApi, useLive } from "../live";
import { useAccount } from "../account";
import { Button, PageHeader, Status, cx, td, th, trHover } from "../ui";
import { NetworkDot } from "../ui";
import { date } from "../data";
import Link from "../next";
import { Settlements } from "./Money";
import { Payouts } from "./Payouts";

type Tab = "wallets" | "withdrawals" | "payouts";
const TABS: Tab[] = ["wallets", "withdrawals", "payouts"];
const LABEL: Record<Tab, string> = { wallets: "Wallets", withdrawals: "Withdrawals", payouts: "Payouts" };
const DAY = 86_400_000;

/** Figma "W5 · Balances & payouts" (91:6519, 91:7239). Tabs: Wallets, Withdrawals, Payouts. Each tab keeps its existing data and actions. */
export function BalancesPayouts() {
  const router = useRouter();
  const params = useSearchParams();
  const live = useLive();
  const { verified } = useAccount();

  const requested = params.get("tab") as Tab | null;
  const tab: Tab = requested && TABS.includes(requested) ? requested : "wallets";
  const go = (t: Tab, extra = "") => router.replace(`/portal/balances?tab=${t}${extra}`, { scroll: false });

  // Wallet figures (TZS). Same sources as the old Settlements page.
  const tzs = live.balances.filter((b) => b.currency === "TZS");
  const available = tzs.reduce((s, b) => s + b.available, 0);
  const held = tzs.reduce((s, b) => s + b.pending, 0);
  const onTheWay = live.settlements.filter((s) => s.status === "in_transit" || s.status === "scheduled");
  const onTheWayTotal = onTheWay.reduce((s, x) => s + x.amount, 0);
  const paidMonth = live.payouts.filter((p) => p.status === "paid" && p.createdAt > live.now - 30 * DAY);
  const paidMonthTotal = paidMonth.reduce((s, p) => s + p.amount, 0);
  const activity = useMemo(() => {
    const rows: { id: string; at: number; type: string; tone: string; description: string; amount: number }[] = [];
    for (const p of live.payments) {
      if (p.status === "succeeded") {
        rows.push({ id: `${p.id}-in`, at: p.createdAt, type: "Payment", tone: "bg-p-good/10 text-p-good", description: `${tr("Payment from")} ${p.customer}`, amount: p.amount });
        if (p.fee > 0) rows.push({ id: `${p.id}-fee`, at: p.createdAt, type: "Fee", tone: "bg-p-soft text-p-muted", description: tr("Payment fee"), amount: -p.fee });
      }
      if (p.status === "refunded") rows.push({ id: `${p.id}-ref`, at: p.createdAt, type: "Refund", tone: "bg-p-info/10 text-p-info", description: tr("Refund to customer"), amount: -p.amount });
    }
    return rows.sort((x, y) => y.at - x.at).slice(0, 6);
  }, [live.payments]);
  // Money taken in other currencies: shown on its own, never added to the TZS balance.
  const other = useApi<{ data: { currency: string; net: number; count: number }[] }>("/dashboard/other-balances", "live");
  // Currencies collected through the mobile money partner: a row each, with the balance once there is one.
  const ABROAD: [string, string, string][] = [["KES", "Kenyan Shilling", "KES · Kenya"], ["UGX", "Ugandan Shilling", "UGX · Uganda"], ["CDF", "Congolese Franc", "CDF · DR Congo"], ["USD", "US Dollar", "USD · card settlements, DR Congo"]];
  const abroad = ABROAD.map(([code, name, sub]) => ({ code, name, sub, row: other.data?.data.find((x) => x.currency === code) }));
  const counts: Record<Tab, number> = { wallets: 0, withdrawals: live.settlements.length, payouts: live.payouts.length };

  return (
    <>
      <PageHeader
        title={tr("Balances & payouts")}
        sub={tr("Your money in WisoPay, what’s on its way to you, and what you’ve sent out.")}
        actions={
          <>
            <Button onClick={() => go("payouts", "&new=1")}>
              <Send className="h-4 w-4" /> {tr("New payout")}
            </Button>
            <Button variant="primary" disabled={!verified} title={verified ? undefined : tr("Withdrawals open once your account is live")} onClick={() => go("withdrawals", "&withdraw=1")}>
              <ArrowUpFromLine className="h-4 w-4" /> {tr("Withdraw")}
            </Button>
          </>
        }
      />

      <div role="tablist" aria-label={tr("Balances and payouts")} className="flex gap-7 overflow-x-auto border-b border-p-line">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => go(t)}
            className={cx(
              "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent",
              tab === t ? "border-p-accent text-p-fg" : "border-transparent text-p-muted hover:text-p-fg",
            )}
          >
            {tr(LABEL[t])}
            {t !== "wallets" && <span className="rounded-full bg-p-soft px-2 py-0.5 text-xs tabular-nums text-p-muted">{counts[t]}</span>}
          </button>
        ))}
      </div>

      {tab === "wallets" && (
        <div className="mt-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <section className="rounded-2xl bg-[var(--p-card-hero)] p-6 text-white shadow-[0_24px_48px_-8px_rgba(10,20,15,0.12)]">
              <p className="text-[13px] text-white/60">{tr("Available to withdraw · TZS wallet")}</p>
              <p className="mt-2 text-[40px] font-semibold leading-none tracking-[-0.02em] tabular-nums">{money(available, "TZS")}</p>
              <p className="mt-3 text-[13px] text-white/60 tabular-nums">{money(held, "TZS")} {tr("held for withdrawals in progress")}</p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button variant="primary" disabled={!verified} onClick={() => go("withdrawals", "&withdraw=1")}>
                  <ArrowUpFromLine className="h-4 w-4" /> {tr("Withdraw")}
                </Button>
                <Button onClick={() => router.push("/portal/settings")}>
                  <Landmark className="h-4 w-4" /> {tr("Add payout account")}
                </Button>
              </div>
            </section>
            <Tile label={tr("On its way to your balance")} value={money(onTheWayTotal, "TZS")} sub={`${onTheWay.length} ${tr("withdrawals still processing")}`} />
            <Tile label={tr("Paid out · last 30 days")} value={money(paidMonthTotal, "TZS")} sub={`${paidMonth.length} ${tr("payouts")}`} />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
            <Panel title={tr("Wallets")} sub={tr("One wallet per currency")}>
              <table className="w-full text-sm">
                <thead className="bg-p-soft">
                  <tr>
                    <th className={cx(th, "pl-6")}>{tr("Currency")}</th>
                    <th className={cx(th, "text-right")}>{tr("Available")}</th>
                    <th className={cx(th, "text-right")}>{tr("Processing")}</th>
                    <th className={cx(th, "pr-6")}>{tr("Status")}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-p-line">
                    <td className={cx(td, "pl-6")}>
                      <p className="font-medium">{tr("Tanzanian Shilling")}</p>
                      <p className="text-xs text-p-faint">TZS · {tr("Tanzania")}</p>
                    </td>
                    <td className={cx(td, "text-right font-semibold tabular-nums")}>{money(available, "TZS")}</td>
                    <td className={cx(td, "text-right tabular-nums text-p-muted")}>{money(held, "TZS")}</td>
                    <td className={cx(td, "pr-6")}><Status s="active" /></td>
                  </tr>
                  {abroad.filter((x) => x.row).map((x) => (
                    <tr key={x.code} className="border-t border-p-line">
                      <td className={cx(td, "pl-6")}>
                        <p className="font-medium">{tr(x.name)}</p>
                        <p className="text-xs text-p-faint">{x.row!.count} {tr("payments collected · withdrawal not available yet")}</p>
                      </td>
                      <td className={cx(td, "text-right font-semibold tabular-nums")}>{money(x.row!.net, x.code)}</td>
                      <td className={cx(td, "text-right text-p-faint")}>—</td>
                      <td className={cx(td, "pr-6 text-xs text-p-muted")}>{tr("Held")}</td>
                    </tr>
                  ))}
                  {abroad.filter((x) => !x.row).map((x) => [x.name, x.sub]).map(([name, sub]) => (
                    <tr key={name} className="border-t border-p-line">
                      <td className={cx(td, "pl-6")}>
                        <p className="font-medium">{tr(name)}</p>
                        <p className="text-xs text-p-faint">{sub}</p>
                      </td>
                      <td className={cx(td, "text-right text-p-faint")}>—</td>
                      <td className={cx(td, "text-right text-p-faint")}>—</td>
                      <td className={cx(td, "pr-6")}><Status s="coming_soon" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>

            <Panel title={tr("Payment providers")} sub={tr("Where your customers can pay from")}>
              <ul className="divide-y divide-p-line">
                {NETWORKS.filter((n) => n.currency === "TZS").map((n) => (
                  <li key={n.name} className="flex items-center justify-between px-6 py-3.5 text-sm">
                    <span className="flex items-center gap-2.5"><NetworkDot name={n.name} />{n.name}</span>
                    <span className="rounded-full bg-p-good/10 px-2.5 py-1 text-xs font-medium text-p-good">{tr("Available")}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <Panel title={tr("Balance activity")} sub={tr("Every change to your TZS balance")} action={<Link href="/portal/statements" className="text-sm font-medium text-p-muted hover:text-p-fg">{tr("Full statement")} →</Link>}>
            <table className="w-full text-sm">
              <thead className="bg-p-soft">
                <tr>
                  <th className={cx(th, "pl-6")}>{tr("Date")}</th>
                  <th className={th}>{tr("Type")}</th>
                  <th className={th}>{tr("Description")}</th>
                  <th className={cx(th, "pr-6 text-right")}>{tr("Amount")}</th>
                </tr>
              </thead>
              <tbody>
                {activity.length === 0 && (
                  <tr><td colSpan={4} className="px-6 py-10 text-center text-sm text-p-muted">{tr("No balance activity yet.")}</td></tr>
                )}
                {activity.map((a) => (
                  <tr key={a.id} className={trHover}>
                    <td className={cx(td, "pl-6 text-p-muted tabular-nums")}>{date(a.at)}</td>
                    <td className={td}>
                      <span className={cx("rounded-full px-2.5 py-1 text-xs font-medium", a.tone)}>{tr(a.type)}</span>
                    </td>
                    <td className={td}>{a.description}</td>
                    <td className={cx(td, "pr-6 text-right font-medium tabular-nums", a.amount < 0 ? "text-p-fg" : "text-p-good")}>
                      {a.amount < 0 ? "−" : "+"}{Math.abs(a.amount).toLocaleString("en-US")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </div>
      )}

      {tab === "withdrawals" && (
        <div className="mt-6">
          <Settlements embedded />
        </div>
      )}

      {tab === "payouts" && (
        <div className="mt-6">
          <Payouts embedded />
        </div>
      )}
    </>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <section className="rounded-2xl border border-p-line bg-p-panel p-6 shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
      <p className="text-[13px] text-p-muted">{label}</p>
      <p className="mt-2 text-[26px] font-semibold tracking-tight tabular-nums text-p-fg">{value}</p>
      <p className="mt-1 text-xs text-p-faint">{sub}</p>
    </section>
  );
}

function Panel({ title, sub, action, children }: { title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-p-line bg-p-panel shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
      <header className="flex items-start justify-between gap-3 px-6 pt-5 pb-4">
        <div>
          <h2 className="text-[17px] font-semibold text-p-fg">{title}</h2>
          {sub && <p className="mt-0.5 text-[13px] text-p-muted">{sub}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

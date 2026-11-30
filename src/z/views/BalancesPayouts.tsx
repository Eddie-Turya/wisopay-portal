import { tr } from "../i18n";

import { useRouter, useSearchParams } from "../next";
import { ArrowUpFromLine, Landmark, Send } from "lucide-react";
import { money } from "../data";
import { useLive } from "../live";
import { useAccount } from "../account";
import { Button, PageHeader, cx } from "../ui";
import { Balances, Settlements } from "./Money";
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
          <Balances embedded />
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

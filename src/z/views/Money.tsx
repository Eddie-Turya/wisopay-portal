import { tr } from "../i18n";

import Link, { useRouter, useSearchParams } from "../next";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowLeftRight, ArrowRight, ArrowUp, ArrowUpDown, ArrowUpFromLine, CalendarClock, Download, Landmark, Pencil, Plus, Smartphone, X } from "lucide-react";
import { date, download, money, toCSV, toTZS, inUSD, usd } from "../data";
import { useApi, useLive } from "../live";
import { ProviderMark } from "../ProviderMark";
import { Avatar, Button, Card, CurrencyCard, Drawer, Field, Input, Modal, NetworkDot, PageHeader, SectionHeader, Select, Stat, Status, cx, td, th, trHover, useToast } from "../ui";
import { api, ApiError } from "../api";
import { useAccount } from "../account";

/* ================= Balances ================= */

type SortKey = "country" | "balance";
const dec2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function Balances({ embedded = false }: { embedded?: boolean }) {
  const { balances: bal, payments, payouts } = useLive();
  const [sort, setSort] = useState<{ k: SortKey; asc: boolean }>({ k: "country", asc: true });
  const [cur, setCur] = useState("all");
  const [sel, setSel] = useState<string | null>(null);
  const [convert, setConvert] = useState(false);
  const [from, setFrom] = useState("KES");
  const [to, setTo] = useState("TZS");
  const [amount, setAmount] = useState("");
  const amt = Number(amount) || 0;
  const fromBal = bal.find((b) => b.key === from) ?? bal[0];
  const toBal = bal.find((b) => b.key === to) ?? bal[0];
  const rate = toTZS[fromBal.currency] / toTZS[toBal.currency];
  const out = amt * rate * 0.995; // 0.5% FX margin
  const selected = bal.find((b) => b.key === sel) ?? null;

  const rows = useMemo(() => {
    const r = bal.filter((b) => cur === "all" || b.currency === cur);
    return [...r].sort((x, y) => {
      const d = sort.k === "country" ? x.country.localeCompare(y.country) || x.currency.localeCompare(y.currency) : inUSD(x.available, x.currency) - inUSD(y.available, y.currency);
      return sort.asc ? d : -d;
    });
  }, [bal, cur, sort]);

  const ledger = useMemo(() => {
    const ins = payments.filter((p) => p.status === "succeeded").slice(0, 12).map((p) => ({ id: p.id, t: p.createdAt, desc: `Payment from ${p.customer}`, amount: p.amount - p.fee, currency: p.currency }));
    const outs = payouts.slice(0, 8).map((p) => ({ id: p.id, t: p.createdAt, desc: `Payout to ${p.recipient}`, amount: -(p.amount + p.fee), currency: p.currency }));
    return [...ins, ...outs].sort((a, b) => b.t - a.t).slice(0, 16);
  }, [payments, payouts]);

  const sortBtn = (k: SortKey, children: React.ReactNode) => (
    <button onClick={() => setSort((s) => ({ k, asc: s.k === k ? !s.asc : true }))} className="inline-flex items-center gap-1 hover:text-p-fg">
      {children}
      {sort.k === k ? sort.asc ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />}
    </button>
  );

  return (
    <>
      <SectionHeader
        embedded={embedded}
        title={tr("Balances")}
        sub={tr("One wallet per country and currency. Money stays in the currency it was paid in until you convert or pay it out.")}
        actions={
          <Button variant="primary" disabled title={tr("WisoPay holds TZS only for now")}>
            <ArrowLeftRight className="h-4 w-4" /> {tr("Convert")}
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CurrencyCard
          title={tr("Balances")}
          sub={tr("Each currency on its own. Money is never converted here.")}
          empty={tr("No wallets yet")}
          rows={balanceByCurrency(bal).map((b) => ({ currency: b.currency, value: money(b.available, b.currency), detail: `${b.markets} ${b.markets === 1 ? "market" : "markets"}` }))}
        />
        <div className="grid grid-cols-2 gap-4">
          <Stat label={tr("Active wallets")} value={`${bal.filter((b) => b.available > 0).length} of ${bal.length}`} sub={tr("with money in them")} />
          <Stat label={tr("Markets")} value={String(new Set(bal.map((b) => b.code)).size)} sub={`${new Set(bal.map((b) => b.currency)).size} currencies`} />
        </div>
      </div>

      <Card pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-y-0 text-sm">
            <thead>
              <tr>
                <th className={th}>
                  {sortBtn("country", "Country")}
                </th>
                <th className={th}>
                  {sortBtn("balance", "Balance")}
                </th>
                <th className={th}>
                  <span className="inline-flex items-center gap-1">
                    {tr("Currency")}
                    <select aria-label={tr("Filter by currency")} value={cur} onChange={(e) => setCur(e.target.value)} className="cursor-pointer rounded-md bg-transparent text-xs text-p-muted outline-none hover:text-p-fg">
                      <option value="all">{tr("All")}</option>
                      {[...new Set(bal.map((b) => b.currency))].sort().map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </span>
                </th>
                <th className={cx(th, "hidden md:table-cell")}>{tr("Active providers")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.key} onClick={() => setSel(b.key)} className={cx(trHover, sel === b.key && "bg-p-accent/8")}>
                  <td className={td}>
                    <span className="flex items-center gap-3">
                      <span className="text-xl leading-none">{b.flag}</span>
                      <span className="max-w-[180px] truncate font-medium">{b.country}</span>
                    </span>
                  </td>
                  <td className={cx(td, "tabular-nums", b.available === 0 && "text-p-faint")}>{dec2.format(b.available)}</td>
                  <td className={cx(td, "text-p-muted")}>{b.currency}</td>
                  <td className={cx(td, "hidden md:table-cell")}>
                    <span className="flex flex-wrap gap-1.5 text-p-fg">
                      {b.providers.map((id) => (
                        <ProviderMark key={id} id={id} />
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Drawer
        open={!!selected}
        onClose={() => setSel(null)}
        title={selected && <span>{selected.flag} {selected.country} · {selected.currency}</span>}
        footer={
          selected && (
            <>
              <Button className="flex-1" onClick={() => { setFrom(selected.key); setSel(null); setConvert(true); }}>
                <ArrowLeftRight className="h-4 w-4" /> {tr("Convert")}
              </Button>
              <Link href="/portal/payouts?new=1" className="flex-1">
                <Button className="w-full" variant="primary" disabled={!selected.available}>
                  {tr("Pay out")}
                </Button>
              </Link>
            </>
          )
        }
      >
        {selected && (
          <div className="space-y-6">
            <div>
              <p className="text-xs text-p-muted">{tr("Available")}</p>
              <p className="text-3xl font-semibold tracking-tight tabular-nums">{money(selected.available, selected.currency)}</p>
              <p className="mt-1 text-sm text-p-faint tabular-nums">{tr("Held for payouts")} {money(selected.pending, selected.currency)} · {selected.name}</p>
            </div>
            <div>
              <p className="mb-3 text-sm font-semibold">{tr("Providers")}</p>
              <ul className="divide-y divide-p-line rounded-xl border border-p-line">
                {selected.providers.map((id) => (
                  <li key={id} className="flex items-center justify-between px-4 py-3">
                    <ProviderMark id={id} />
                    <span className="flex items-center gap-1.5 text-xs text-p-good">
                      <span className="h-1.5 w-1.5 rounded-full bg-p-good" /> {tr("Collections & payouts live")}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <dl className="grid grid-cols-2 gap-4 rounded-xl bg-p-panel2 p-4 text-sm">
              <div>
                <dt className="text-xs text-p-faint">{tr("Country code")}</dt>
                <dd className="mt-0.5">{selected.code}</dd>
              </div>
              <div>
                <dt className="text-xs text-p-faint">{tr("in USD")}</dt>
                <dd className="mt-0.5 tabular-nums">{usd(inUSD(selected.available, selected.currency))}</dd>
              </div>
            </dl>
          </div>
        )}
      </Drawer>

      <Card title={tr("Balance activity")} className="mt-4" pad={false}>
        <div className="overflow-x-auto pt-2">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className={th}>{tr("Description")}</th>
                <th className={cx(th, "hidden sm:table-cell")}>{tr("ID")}</th>
                <th className={cx(th, "text-right")}>{tr("Amount")}</th>
                <th className={cx(th, "text-right")}>{tr("Date")}</th>
              </tr>
            </thead>
            <tbody>
              {ledger.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-sm text-p-muted">
                    {tr("No balance activity yet.")}
                  </td>
                </tr>
              )}
              {ledger.map((l) => (
                <tr key={l.id} className={trHover}>
                  <td className={td}>{l.desc}</td>
                  <td className={cx(td, "hidden font-mono text-xs text-p-muted sm:table-cell")}>{l.id}</td>
                  <td className={cx(td, "text-right font-medium tabular-nums", l.amount > 0 ? "text-p-good" : "")}>
                    {l.amount > 0 ? "+" : "−"}
                    {money(Math.abs(l.amount), l.currency)}
                  </td>
                  <td className={cx(td, "text-right text-p-muted tabular-nums")}>{date(l.t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={convert}
        onClose={() => setConvert(false)}
        title={tr("Convert currency")}
        footer={
          <>
            <Button onClick={() => setConvert(false)}>{tr("Cancel")}</Button>
            <Button variant="primary" disabled title={tr("Currency conversion is coming soon")}>
              {tr("Convert")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="rounded-xl bg-p-panel2 px-3 py-2.5 text-xs text-p-muted">{tr("Currency conversion is coming soon. The rate below is an indicative estimate only.")}</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label={tr("From")}>
              <Select value={from} onChange={(e) => setFrom(e.target.value)}>
                {bal.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.flag} {b.currency} · {b.country}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={tr("To")}>
              <Select value={to} onChange={(e) => setTo(e.target.value)}>
                {bal.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.flag} {b.currency} · {b.country}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={`Amount (${fromBal.currency})`} hint={`Available: ${money(fromBal.available, fromBal.currency)}`}>
            <Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" inputMode="decimal" />
          </Field>
          <div className="rounded-xl bg-p-panel2 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-p-muted">{tr("Rate")}</span>
              <span className="tabular-nums">
                1 {fromBal.currency} = {rate.toFixed(rate < 1 ? 5 : 2)} {toBal.currency}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between font-medium">
              <span>{tr("You get")}</span>
              <span className="tabular-nums">{money(out, toBal.currency)}</span>
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
}

/* ================= Settlements ================= */

export function Settlements({ embedded = false }: { embedded?: boolean }) {
  const live = useLive();
  const { settlements, now, balances } = live;
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const { verified } = useAccount();
  const accounts = useApi<{ data: { id: string; label: string; isDefault: boolean; details: { masked: string; holderName?: string } }[] }>("/dashboard/payout-accounts");
  const terms = useApi<{ fee: number; min: number }>("/dashboard/withdrawal-terms");
  const WITHDRAW_MIN = terms.data?.min ?? 10_000;
  const FEE = terms.data?.fee ?? 1_500;
  const def = accounts.data?.data.find((a) => a.isDefault);
  const available = balances.reduce((s, b) => s + (b.currency === "TZS" ? b.available : 0), 0);
  const withdrawOpen = params.get("withdraw") === "1";
  const setWithdrawOpen = (v: boolean) => router.replace(v ? "/portal/balances?tab=withdrawals&withdraw=1" : "/portal/balances?tab=withdrawals", { scroll: false });
  const [amount, setAmount] = useState("");
  const [acctId, setAcctId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancel, setCancel] = useState<string | null>(null);
  const amt = Number(amount.replace(/[^\d]/g, "")) || 0;
  const chosen = acctId || def?.id || "";
  const amountError = !amount ? "" : amt < WITHDRAW_MIN ? `The minimum is ${money(WITHDRAW_MIN, "TZS")}` : amt > available ? `That's more than your available ${money(available, "TZS")}` : "";

  const requestWithdrawal = async () => {
    setBusy(true);
    try {
      await api("/dashboard/withdrawals", { body: { amount: amt, payoutAccountId: chosen, note: note.trim() || undefined } });
      setWithdrawOpen(false);
      setAmount("");
      setNote("");
      toast(`Withdrawal of ${money(amt, "TZS")} requested — we'll let you know when it's sent`);
      void live.reload();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn’t request the withdrawal", "bad");
    }
    setBusy(false);
  };
  const cancelWithdrawal = async (id: string) => {
    setBusy(true);
    try {
      await api(`/dashboard/withdrawals/${id}/cancel`, { body: {} });
      setCancel(null);
      toast(tr("Withdrawal cancelled — the money is back in your balance"), "info");
      void live.reload();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn’t cancel the withdrawal", "bad");
    }
    setBusy(false);
  };
  const paid30 = settlements.filter((s) => s.status === "paid" && s.date > now - 30 * 86_400_000);
  const pending = settlements.filter((s) => s.status === "scheduled" || s.status === "in_transit");

  return (
    <>
      <SectionHeader
        embedded={embedded}
        title={tr("Settlements")}
        sub={tr("Withdraw your WisoPay balance to your bank or mobile money account.")}
        actions={
          <>
          <Button variant="primary" disabled={!verified} title={verified ? undefined : tr("Withdrawals open once your account is live")} onClick={() => setWithdrawOpen(true)}>
            <ArrowUpFromLine className="h-4 w-4" /> {tr("Withdraw")}
          </Button>
          <Button onClick={() => download("wisopay-settlements.csv", toCSV(settlements.map((s) => ({ id: s.id, date: new Date(s.date).toISOString(), amount: s.amount, currency: s.currency, payments: s.count, destination: s.bank, status: s.status }))))}>
            <Download className="h-4 w-4" /> {tr("Export")}
          </Button>
          </>
        }
      />
      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-p-line bg-p-panel p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[13px] text-p-muted">{tr("Available to withdraw")}</p>
              <p className="mt-2 flex items-center gap-2 text-lg font-semibold">
                <CalendarClock className="h-5 w-5 text-p-faint" /> {money(available, "TZS")}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-p-faint">
                <Landmark className="h-3.5 w-3.5" /> {def ? `${def.label} ${def.details.masked}` : tr("No payout account yet")}
              </p>
            </div>
            <Link href="/portal/settings?tab=accounts">
              <Button size="sm" variant="ghost">
                <Pencil className="h-3.5 w-3.5" /> {tr("Edit")}
              </Button>
            </Link>
          </div>
        </div>
        <Stat label={tr("Withdrawn · 30 days")} value={usd(paid30.reduce((s, x) => s + inUSD(x.amount, x.currency), 0))} sub={`${paid30.length} transfers`} />
        <Stat label={tr("In progress")} value={usd(pending.reduce((s, x) => s + inUSD(x.amount, x.currency), 0))} sub={`${pending.length} ${pending.length === 1 ? "withdrawal" : "withdrawals"} awaiting payment`} />
      </div>

      <Card pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className={th}>{tr("Date")}</th>
                <th className={th}>{tr("Amount")}</th>
                <th className={th}>{tr("Status")}</th>
                <th className={cx(th, "hidden md:table-cell")}>{tr("Reference")}</th>
                <th className={cx(th, "hidden sm:table-cell")}>{tr("Destination")}</th>
                <th className={cx(th, "hidden lg:table-cell text-right")}>{tr("ID")}</th>
              </tr>
            </thead>
            <tbody>
              {settlements.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-p-muted">
                    {tr("No withdrawals yet. Once you’re live, use Withdraw to send your balance to your payout account.")}
                  </td>
                </tr>
              )}
              {settlements.map((s) => (
                <tr key={s.id} className={trHover}>
                  <td className={cx(td, "tabular-nums")}>{date(s.date, false)}</td>
                  <td className={cx(td, "font-medium tabular-nums")}>
                    {money(s.amount, s.currency)}
                    {!!s.fee && <span className="block text-xs font-normal text-p-faint">{tr("receive")} {money(s.payout ?? s.amount - s.fee, s.currency)} · {tr("fee")} {money(s.fee, s.currency)}</span>}
                  </td>
                  <td className={td}>
                    <Status s={s.status} />
                  </td>
                  <td className={cx(td, "hidden text-p-muted md:table-cell")}>
                    {s.status === "rejected" ? <span className="text-p-bad">{s.adminNote ?? "Rejected"}</span> : s.reference ? <span className="font-mono text-xs">{s.reference}</span> : "—"}
                  </td>
                  <td className={cx(td, "hidden text-p-muted sm:table-cell")}>{s.bank}</td>
                  <td className={cx(td, "hidden text-right font-mono text-xs text-p-muted lg:table-cell")}>
                    <span className="inline-flex items-center gap-2">
                      {s.id}
                      {s.status === "scheduled" && (
                        <Button size="sm" variant="ghost" aria-label={tr("Cancel withdrawal")} title={tr("Cancel withdrawal")} onClick={() => setCancel(s.id)}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>


      <Modal
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        title={tr("Withdraw funds")}
        footer={
          <>
            <Button onClick={() => setWithdrawOpen(false)}>{tr("Cancel")}</Button>
            <Button variant="primary" disabled={busy || !chosen || !amt || !!amountError} onClick={() => void requestWithdrawal()}>
              <ArrowUpFromLine className="h-4 w-4" /> {tr("Withdraw")} {amt ? money(Math.max(0, amt - FEE), "TZS") : ""}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <p className="-mt-2 text-sm text-p-muted">{tr("Send money from your WisoPay balance to your payout account.")}</p>

          <div className={cx("rounded-2xl border bg-p-soft p-4", amountError ? "border-p-bad" : "border-transparent")}>
            <div className="flex items-center gap-3">
              <span className="text-lg font-medium text-p-muted">TZS</span>
              <input
                autoFocus
                inputMode="numeric"
                aria-label={tr("Amount (TZS)")}
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d,]/g, ""))}
                placeholder="50,000"
                className="min-w-0 flex-1 bg-transparent text-3xl font-semibold tracking-tight tabular-nums outline-none placeholder:text-p-faint"
              />
              <Button type="button" onClick={() => setAmount(String(Math.max(0, Math.floor(available))))}>{tr("Max")}</Button>
            </div>
            <p className={cx("mt-2 text-xs", amountError ? "text-p-bad" : "text-p-muted")}>
              {amountError || `${tr("Available")}: ${money(available, "TZS")} · ${tr("minimum")} ${money(WITHDRAW_MIN, "TZS")}`}
            </p>
          </div>

          {(accounts.data?.data.length ?? 0) > 0 ? (
            <div>
              <p className="mb-2 text-[13px] font-medium">{tr("Send to")}</p>
              <div role="radiogroup" aria-label={tr("Send to")} className="space-y-2">
                {accounts.data!.data.map((a) => {
                  const selected = a.id === chosen;
                  const isBank = /bank/i.test(a.label);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setAcctId(a.id)}
                      className={cx(
                        "flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition focus:outline-none focus-visible:ring-4 focus-visible:ring-p-accent/20",
                        selected ? "border-p-accent/50 bg-p-green-soft" : "border-p-line bg-p-surface hover:bg-p-soft",
                      )}
                    >
                      <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-full bg-p-soft text-p-muted">
                        {isBank ? <Landmark className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{a.label} · {a.details.masked}</span>
                        {a.details.holderName && <span className="block truncate text-xs text-p-muted">{a.details.holderName}</span>}
                      </span>
                      {a.isDefault && <span className="text-[11px] font-medium text-p-muted">{tr("Default")}</span>}
                      <span className={cx("grid h-5 w-5 flex-shrink-0 place-items-center rounded-full border-2", selected ? "border-p-accent" : "border-p-line")}>
                        {selected && <span className="h-2.5 w-2.5 rounded-full bg-p-accent" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-p-line p-4 text-sm text-p-muted">
              {tr("Add a bank or mobile money account to withdraw to.")}
              <Link href="/portal/settings?tab=accounts" className="mt-2 flex items-center gap-1 font-medium text-p-fg">
                <Plus className="h-3.5 w-3.5" /> {tr("Add payout account")}
              </Link>
            </div>
          )}

          {amt > 0 && !amountError && (
            <dl className="space-y-2 border-t border-p-line pt-4 text-sm">
              <div className="flex justify-between"><dt className="text-p-muted">{tr("Amount")}</dt><dd className="tabular-nums">{money(amt, "TZS")}</dd></div>
              <div className="flex justify-between"><dt className="text-p-muted">{tr("Withdrawal fee")}</dt><dd className="tabular-nums">− {money(FEE, "TZS")}</dd></div>
              <div className="flex justify-between pt-1 text-base font-semibold text-p-green-ink"><dt>{tr("You receive")}</dt><dd className="tabular-nums">{money(Math.max(0, amt - FEE), "TZS")}</dd></div>
            </dl>
          )}

          <Field label={tr("Note (optional)")}>
            <Input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={tr("e.g. November payout")} />
          </Field>
          <p className="text-xs text-p-faint">{tr("The amount is held from your balance straight away. Our team sends it within one working day and adds the transfer reference here.")}</p>
        </div>
      </Modal>

      <Modal
        open={!!cancel}
        onClose={() => setCancel(null)}
        title={tr("Cancel this withdrawal?")}
        footer={
          <>
            <Button onClick={() => setCancel(null)}>{tr("Keep it")}</Button>
            <Button variant="danger" disabled={busy} onClick={() => cancel && void cancelWithdrawal(cancel)}>{tr("Cancel withdrawal")}</Button>
          </>
        }
      >
        <p className="text-sm text-p-muted">{tr("The money goes back into your available balance.")}</p>
      </Modal>
    </>
  );
}

/* ================= Analytics ================= */

/* Figma "W3 · Analytics" (89:5846). Everything is computed from the live payments and payouts already loaded. */
type Range = "7" | "30" | "90" | "365";
const RANGE_OPTS: { value: Range; label: string }[] = [
  { value: "7", label: "7d" },
  { value: "30", label: "30d" },
  { value: "90", label: "90d" },
  { value: "365", label: "12m" },
];
const DAYS_OF_WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 06:00 to 21:00 East Africa Time

export function Analytics() {
  const { payments, payouts, now, env } = useLive();
  const [range, setRange] = useState<Range>("30");
  const days = Number(range);
  const start = now - days * 86_400_000;
  const prevStart = start - days * 86_400_000;
  const inRange = useMemo(() => payments.filter((p) => p.createdAt >= start), [payments, start]);
  const prevRange = useMemo(() => payments.filter((p) => p.createdAt >= prevStart && p.createdAt < start), [payments, prevStart, start]);
  const okOf = (xs: typeof payments) => xs.filter((p) => p.status === "succeeded");
  const gross = okOf(inRange).reduce((s, p) => s + p.amount, 0);
  const grossPrev = okOf(prevRange).reduce((s, p) => s + p.amount, 0);
  const fees = okOf(inRange).reduce((s, p) => s + (p.fee || 0), 0);
  const attempted = inRange.filter((p) => p.status === "succeeded" || p.status === "failed");
  const successRate = attempted.length ? (okOf(attempted).length / attempted.length) * 100 : 0;
  const change = grossPrev ? ((gross - grossPrev) / grossPrev) * 100 : null;

  const byPhone = new Map<string, { n: number; total: number; name: string; network: string }>();
  for (const p of okOf(inRange)) {
    const cur = byPhone.get(p.phone) ?? { n: 0, total: 0, name: p.customer, network: p.network };
    cur.n += 1; cur.total += p.amount; byPhone.set(p.phone, cur);
  }
  const repeatShare = byPhone.size ? ([...byPhone.values()].filter((c) => c.n > 1).length / byPhone.size) * 100 : 0;
  const topCustomers = [...byPhone.values()].sort((x, y) => y.total - x.total).slice(0, 4);

  // Money in vs money out, per week of the range (last 12 weeks at most)
  const weeks = Math.min(12, Math.max(1, Math.ceil(days / 7)));
  const weekMs = (days / weeks) * 86_400_000;
  const weekly = Array.from({ length: weeks }, (_, i) => {
    const from = start + i * weekMs;
    const to = from + weekMs;
    const inW = (t: number) => t >= from && t < to;
    return {
      label: `W${i + 1}`,
      inAmt: okOf(payments).filter((p) => inW(p.createdAt)).reduce((s, p) => s + p.amount, 0),
      outAmt: payouts.filter((p) => p.status === "paid" && inW(p.createdAt)).reduce((s, p) => s + p.amount, 0),
    };
  });
  const weekMax = Math.max(1, ...weekly.map((w) => Math.max(w.inAmt, w.outAmt)));

  // Success rate by network
  const netStats = new Map<string, { n: number; ok: number }>();
  for (const p of attempted) {
    const cur = netStats.get(p.network) ?? { n: 0, ok: 0 };
    cur.n += 1; if (p.status === "succeeded") cur.ok += 1; netStats.set(p.network, cur);
  }
  const networks = [...netStats.entries()].sort((x, y) => y[1].n - x[1].n).slice(0, 5);

  // When customers pay: day of week × hour, East Africa Time
  const grid: number[][] = Array.from({ length: 7 }, () => Array(HOURS.length).fill(0));
  for (const p of okOf(inRange)) {
    const eat = new Date(p.createdAt + 3 * 3_600_000);
    const dow = (eat.getUTCDay() + 6) % 7;
    const hIdx = HOURS.indexOf(eat.getUTCHours());
    if (hIdx >= 0) grid[dow][hIdx] += 1;
  }
  const cellMax = Math.max(1, ...grid.flat());
  let busiest: { d: number; h: number; n: number } | null = null;
  grid.forEach((row, d) => row.forEach((n, h) => { if (n > 0 && (!busiest || n > busiest.n)) busiest = { d, h, n }; }));

  const exportCSV = () =>
    download("wisopay-analytics.csv", toCSV(weekly.map((w) => ({ week: w.label, money_in: w.inAmt, money_out: w.outAmt }))));

  return (
    <>
      <PageHeader
        title={tr("Analytics")}
        sub={tr("Understand how, where and when your customers pay you.")}
        actions={
          <>
            <div role="tablist" aria-label={tr("Range")} className="flex gap-1 rounded-full bg-p-soft p-1">
              {RANGE_OPTS.map((o) => (
                <button key={o.value} role="tab" aria-selected={range === o.value} onClick={() => setRange(o.value)}
                  className={cx("rounded-full px-4 py-1.5 text-sm font-medium transition", range === o.value ? "bg-p-surface text-p-fg shadow-[0_1px_2px_rgba(10,20,15,0.08)]" : "text-p-muted hover:text-p-fg")}>{o.label}</button>
              ))}
            </div>
            <Button onClick={exportCSV}><Download className="h-4 w-4" /> {tr("Export report")}</Button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label={tr("Gross volume")} value={money(gross, "TZS")} sub={change === null ? tr("No earlier period to compare") : `${change >= 0 ? "+" : ""}${change.toFixed(1)}% ${tr("vs previous")} ${days} ${tr("days")}`} />
        <Tile label={tr("Net after fees")} value={money(gross - fees, "TZS")} sub={`${tr("fees")} ${money(fees, "TZS")}`} />
        <Tile label={tr("Success rate")} value={attempted.length ? `${successRate.toFixed(1)}%` : "—"} sub={`${okOf(attempted).length} ${tr("of")} ${attempted.length} ${tr("payments")}`} />
        <Tile label={tr("Repeat customers")} value={byPhone.size ? `${Math.round(repeatShare)}%` : "—"} sub={tr("paid more than once")} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Panel title={tr("Money in vs money out")} sub={tr("Collections and payouts per week")} action={
          <div className="flex items-center gap-4 text-xs text-p-muted">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-p-accent" />{tr("Collections")}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-p-accent/25" />{tr("Payouts")}</span>
          </div>
        }>
          <div className="flex h-56 items-end gap-3 px-2 pb-2">
            {weekly.map((w) => (
              <div key={w.label} className="flex h-full flex-1 flex-col justify-end">
                <div className="flex flex-1 items-end justify-center gap-1.5">
                  <span title={`${tr("Collections")} ${money(w.inAmt, "TZS")}`} className="w-3 rounded-t-md bg-p-accent" style={{ height: `${(w.inAmt / weekMax) * 100}%` }} />
                  <span title={`${tr("Payouts")} ${money(w.outAmt, "TZS")}`} className="w-3 rounded-t-md bg-p-accent/25" style={{ height: `${(w.outAmt / weekMax) * 100}%` }} />
                </div>
                <span className="mt-2 text-center text-xs text-p-faint">{w.label}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title={tr("Success rate by network")} sub={tr("Share of payments that completed")}>
          <ul className="divide-y divide-p-line">
            {networks.length === 0 && <li className="px-6 py-10 text-center text-sm text-p-muted">{tr("No payments in this period.")}</li>}
            {networks.map(([name, st]) => (
              <li key={name} className="flex items-center justify-between px-6 py-3.5 text-sm">
                <span className="flex items-center gap-2.5"><NetworkDot name={name} />{name}</span>
                <span className="flex items-center gap-4 tabular-nums">
                  <span className="text-p-faint">{st.n} {tr("payments")}</span>
                  <span className="font-semibold">{((st.ok / st.n) * 100).toFixed(1)}%</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Panel title={tr("When customers pay")} sub={tr("Payments by day and hour · darker means busier")}>
          <div className="overflow-x-auto px-6 pb-6">
            <div className="inline-grid gap-1" style={{ gridTemplateColumns: `44px repeat(${HOURS.length}, 22px)` }}>
              {grid.map((row, d) => (
                <FragmentRow key={d} label={tr(DAYS_OF_WEEK[d])}>
                  {row.map((n, h) => (
                    <span key={h} title={`${DAYS_OF_WEEK[d]} ${String(HOURS[h]).padStart(2, "0")}:00 · ${n}`}
                      className="h-[22px] w-[22px] rounded-[5px]" style={{ background: n ? `rgba(14,186,129,${0.15 + 0.85 * (n / cellMax)})` : "rgb(var(--pc-panel2))" }} />
                  ))}
                </FragmentRow>
              ))}
            </div>
            <p className="mt-4 text-xs text-p-faint">
              {busiest ? `${tr("Busiest")}: ${tr(DAYS_OF_WEEK[(busiest as { d: number }).d])} ${String(HOURS[(busiest as { h: number }).h]).padStart(2, "0")}:00` : tr("No successful payments in this period.")}
            </p>
          </div>
        </Panel>

        <Panel title={tr("Top customers")} sub={`${tr("By amount paid")} · ${days} ${tr("days")}`} action={<Link href="/portal/customers" className="flex items-center gap-1.5 text-sm font-medium text-p-muted hover:text-p-fg">{tr("All customers")} <ArrowRight className="h-3.5 w-3.5" /></Link>}>
          <ul className="divide-y divide-p-line">
            {topCustomers.length === 0 && <li className="px-6 py-10 text-center text-sm text-p-muted">{tr("No payments in this period.")}</li>}
            {topCustomers.map((c) => (
              <li key={c.name + c.total} className="flex items-center justify-between gap-3 px-6 py-3.5 text-sm">
                <span className="flex min-w-0 items-center gap-3">
                  <Avatar name={c.name} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="block truncate text-xs text-p-faint">{c.network}</span>
                  </span>
                </span>
                <span className="text-right tabular-nums">
                  <span className="block text-xs text-p-faint">{c.n} {tr("payments")}</span>
                  <span className="font-semibold">{money(c.total, "TZS")}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      {env === "sandbox" && <p className="mt-4 text-xs text-p-faint">{tr("Test data is shown here. Live analytics appear once your account is live.")}</p>}
    </>
  );
}

function FragmentRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <span className="flex items-center text-xs text-p-faint">{label}</span>
      {children}
    </>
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

function Panel({ title, sub, action, children }: { title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-p-line bg-p-panel shadow-[0_2px_8px_rgba(10,20,15,0.04)]">
      <header className="flex items-start justify-between gap-3 px-6 pt-5 pb-4">
        <div>
          <h2 className="text-[17px] font-semibold">{title}</h2>
          {sub && <p className="mt-0.5 text-[13px] text-p-muted">{sub}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** Available money summed per currency; wallets in the same currency in different markets add together. */
function balanceByCurrency(bal: { currency: string; available: number; code: string }[]) {
  const by = new Map<string, { currency: string; available: number; markets: number }>();
  for (const b of bal) {
    const cur = by.get(b.currency) ?? { currency: b.currency, available: 0, markets: 0 };
    cur.available += b.available;
    cur.markets += 1;
    by.set(b.currency, cur);
  }
  return [...by.values()].sort((a, b) => b.available - a.available);
}

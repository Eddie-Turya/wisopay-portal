import { tr } from "../i18n";

import { useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { useLive } from "../live";
import { Button, Card, Drawer, Empty, Field, Input, Modal, PageHeader, Segmented, Status, cx, td, th, trHover, useToast } from "../ui";
import { download, toCSV } from "../data";

type Milestone = { id: string; position: number; label: string; amount_minor: number; status: string; released_at: string | null };
type Dispute = { id: string; reason: string; status: string; resolution_note: string | null; opened_at: string | null };
type Escrow = {
  id: string;
  payment_id: string;
  currency: string;
  amount_minor: number;
  held_minor: number;
  released_minor: number;
  status: string;
  reference: string | null;
  delivered_at: string | null;
  auto_release_at: string | null;
  milestones: Milestone[];
  disputes: Dispute[];
};

const FILTERS = [
  { value: "ALL", label: "All" },
  { value: "HELD", label: "Held" },
  { value: "DISPUTED", label: "Disputed" },
  { value: "ESCALATED", label: "Escalated" },
  { value: "REFUND_PENDING", label: "Refund pending" },
  { value: "RELEASED", label: "Released" },
  { value: "REFUNDED", label: "Refunded" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const STATUS_LABEL: Record<string, string> = {
  HELD: "Held", DISPUTED: "Disputed", ESCALATED: "Escalated", REFUND_PENDING: "Refund pending", RELEASED: "Released", REFUNDED: "Refunded",
};
const money = (minor: number, currency: string) => `${currency} ${Number(minor || 0).toLocaleString("en-US")}`;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—");

/** Escrow: customer money held until you deliver. Release it in milestones, or open a dispute to freeze it. */
export function Escrows() {
  const { env } = useLive();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [rows, setRows] = useState<Escrow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Escrow | null>(null);
  const [creating, setCreating] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setRows(null);
    setError(null);
    const q = filter === "ALL" ? "" : `?status=${filter}`;
    api<{ data: Escrow[] }>(`/dashboard/escrows${q}`, { env })
      .then((r) => setRows(r.data))
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load escrows"));
  }, [filter, env, reloadKey]);

  useEffect(() => {
    if (!selectedId) { setDetail(null); return; }
    api<Escrow>(`/dashboard/escrows/${selectedId}`, { env }).then(setDetail).catch(() => setDetail(null));
  }, [selectedId, env, reloadKey]);

  /** Exports every escrow matching the current filter, page by page. */
  const exportCsv = async () => {
    const all: Escrow[] = [];
    try {
      for (let offset = 0; offset < 5000; offset += 200) {
        const q = new URLSearchParams({ limit: "200", offset: String(offset) });
        if (filter !== "ALL") q.set("status", filter);
        const page = await api<{ data: Escrow[]; has_more: boolean }>(`/dashboard/escrows?${q}`, { env });
        all.push(...page.data);
        if (!page.has_more) break;
      }
      download(`wisopay-escrows-${env}.csv`, toCSV(all.map((e) => ({
        id: e.id,
        payment_id: e.payment_id,
        reference: e.reference ?? "",
        status: e.status,
        currency: e.currency,
        amount: e.amount_minor,
        held: e.held_minor,
        released: e.released_minor,
        delivered_at: e.delivered_at ?? "",
        auto_release_at: e.auto_release_at ?? "",
      }))));
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not export escrows", "bad");
    }
  };

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
      setReloadKey((k) => k + 1);
      return true;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Action failed", "bad");
      return false;
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Escrow"
        sub="Customer money held until you deliver. Release it by milestone, or open a dispute to freeze it."
        actions={
          <>
            <Button onClick={exportCsv} disabled={!rows || rows.length === 0}>Export CSV</Button>
            <Button variant="primary" onClick={() => setCreating(true)}>New escrow</Button>
          </>
        }
      />
      <Segmented value={filter} onChange={setFilter} options={[...FILTERS]} layoutId="portal-escrow-filter" />
      <Card pad={false}>
        {error && <div className="px-5 py-4 text-sm text-p-bad">{error}</div>}
        {!error && rows === null && <div className="px-5 py-10 text-center text-sm text-p-faint">Loading…</div>}
        {!error && rows && rows.length === 0 && <Empty title="No escrows" body="Hold a completed payment here until you deliver the goods or service." />}
        {rows && rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-p-panel2/40">
                  <th className={th}>Escrow</th>
                  <th className={th}>Held</th>
                  <th className={th}>Status</th>
                  <th className={th}>Delivered</th>
                  <th className={th}>Auto-release</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id} className={cx(trHover)} onClick={() => setSelectedId(e.id)}>
                    <td className={td}>
                      <div className="font-mono text-xs">{e.id}</div>
                      <div className="text-xs text-p-faint">Payment {e.payment_id}{e.reference ? ` · ${e.reference}` : ""}</div>
                    </td>
                    <td className={td}>{money(e.held_minor, e.currency)}</td>
                    <td className={td}><Status s={e.status.toLowerCase()} /> <span className="ml-1 text-xs text-p-muted">{tr(STATUS_LABEL[e.status] ?? e.status)}</span></td>
                    <td className={td}>{when(e.delivered_at)}</td>
                    <td className={td}>{when(e.auto_release_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Drawer open={!!selectedId} onClose={() => setSelectedId(null)} title="Escrow">
        {detail && (
          <EscrowDetail
            e={detail}
            onDeliver={() => run(() => api(`/dashboard/escrows/${detail.id}/deliver`, { method: "POST", env }), "Marked as delivered")}
            onRelease={(mid) => run(() => api(`/dashboard/escrows/${detail.id}/milestones/${mid}/release`, { method: "POST", env }), "Milestone released to your balance")}
            onDispute={(reason) => run(() => api(`/dashboard/escrows/${detail.id}/disputes`, { method: "POST", body: { reason }, env }), "Dispute opened. The money is frozen.")}
            onResolve={(outcome, note) => run(() => api(`/dashboard/escrows/${detail.id}/disputes/resolve`, { method: "POST", body: { outcome, note }, env }), outcome === "release" ? "Money released to your balance" : "Refund to the customer is pending. Issue it from the payment page.")}
            onEscalate={(note) => run(() => api(`/dashboard/escrows/${detail.id}/disputes/escalate`, { method: "POST", body: { note }, env }), "Sent to WisoPay to decide")}
          />
        )}
      </Drawer>

      <NewEscrow open={creating} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); setReloadKey((k) => k + 1); setSelectedId(id); }} />
    </div>
  );
}

function EscrowDetail({ e, onDeliver, onRelease, onDispute, onResolve, onEscalate }: {
  e: Escrow;
  onDeliver: () => Promise<boolean>;
  onRelease: (milestoneId: string) => Promise<boolean>;
  onDispute: (reason: string) => Promise<boolean>;
  onResolve: (outcome: "release" | "refund", note: string) => Promise<boolean>;
  onEscalate: (note: string) => Promise<boolean>;
}) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const open = e.disputes.at(-1);
  const isHeld = e.status === "HELD";
  const disputed = e.status === "DISPUTED";
  const escalated = e.status === "ESCALATED";
  return (
    <div className="space-y-5 text-sm">
      <div className="rounded-lg bg-p-panel2 p-4">
        <div className="font-mono text-xs">{e.id}</div>
        <div className="mt-2">Held: <b>{money(e.held_minor, e.currency)}</b> of {money(e.amount_minor, e.currency)}</div>
        <div className="text-p-muted">Released so far: {money(e.released_minor, e.currency)}</div>
        <div className="mt-2"><Status s={e.status.toLowerCase()} /> <span className="ml-1">{tr(STATUS_LABEL[e.status] ?? e.status)}</span></div>
        <div className="mt-2 text-p-muted">Delivered: {when(e.delivered_at)} · Auto-release: {when(e.auto_release_at)}</div>
      </div>

      {isHeld && !e.delivered_at && <Button variant="primary" onClick={onDeliver}>Mark as delivered</Button>}

      <div>
        <div className="mb-2 font-medium">Milestones</div>
        <ul className="space-y-2">
          {e.milestones.map((m) => (
            <li key={m.id} className="flex items-center justify-between rounded-lg border border-p-line p-3">
              <div>
                <div>{m.position}. {m.label}</div>
                <div className="text-xs text-p-muted">{money(m.amount_minor, e.currency)} · {m.status === "RELEASED" ? `Released ${when(m.released_at)}` : "Held"}</div>
              </div>
              {m.status !== "RELEASED" && isHeld && e.delivered_at && (
                <Button size="sm" onClick={() => onRelease(m.id)}>Release</Button>
              )}
            </li>
          ))}
        </ul>
        {isHeld && !e.delivered_at && <p className="mt-2 text-xs text-p-faint">Mark the escrow delivered before you release a milestone.</p>}
      </div>

      {isHeld && (
        <div className="space-y-2 rounded-lg border border-p-line p-3">
          <div className="font-medium">Open a dispute</div>
          <p className="text-xs text-p-muted">The held money is frozen until the dispute is settled.</p>
          <Field label="Reason"><Input value={reason} maxLength={1000} onChange={(ev) => setReason(ev.target.value)} placeholder="What is the problem?" /></Field>
          <Button disabled={!reason.trim()} onClick={() => onDispute(reason.trim())}>Open dispute</Button>
        </div>
      )}

      {open && (disputed || escalated) && (
        <div className="space-y-3 rounded-lg border border-p-line p-3">
          <div className="font-medium">Dispute</div>
          <div className="text-p-muted">{open.reason}</div>
          <Field label="Note (optional)"><Input value={note} maxLength={1000} onChange={(ev) => setNote(ev.target.value)} /></Field>
          {disputed && (
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => onResolve("release", note)}>Settle: release to me</Button>
              <Button onClick={() => onResolve("refund", note)}>Settle: refund customer</Button>
              <Button onClick={() => onEscalate(note)}>Ask WisoPay to decide</Button>
            </div>
          )}
          {escalated && <p className="text-p-muted">WisoPay is reviewing this dispute. You’ll be notified of the decision.</p>}
        </div>
      )}
    </div>
  );
}

function NewEscrow({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const { env } = useLive();
  const toast = useToast();
  const [paymentId, setPaymentId] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const e = await api<Escrow>(`/dashboard/escrows`, { method: "POST", body: { paymentId: paymentId.trim() }, env });
      setPaymentId("");
      onCreated(e.id);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Could not create the escrow", "bad");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New escrow"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !paymentId.trim()} onClick={submit}>{busy ? "Creating…" : "Hold this payment"}</Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="text-p-muted">Pick a completed TZS payment. Its money is held until you deliver, and it starts as one milestone. You can split it later.</p>
        <Field label="Payment ID"><Input value={paymentId} onChange={(ev) => setPaymentId(ev.target.value)} placeholder="pay_…" /></Field>
      </div>
    </Modal>
  );
}

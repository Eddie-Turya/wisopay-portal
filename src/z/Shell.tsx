import { tr } from "./i18n";


import Link from "./next";
import { usePathname, useRouter } from "./next";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDownToLine,
  BarChart3,
  Bell,
  Code2,
  FileText,
  HelpCircle,
  LayoutGrid,
  Link2,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  Users,
  Wallet,
  X,
  CornerDownLeft,
  Lock,
  Clock,
  AlertTriangle,
  PartyPopper,
  Smartphone,
  Gavel,
  Split,
  BookOpen,
  ArrowUpRight,
  Zap,
  ShieldCheck,
  Check,
  Info,
  PanelLeft,
} from "lucide-react";
import { useEnv } from "../context/EnvContext";
import { useTheme } from "../context/ThemeContext";
import { useIdleTimeout } from "../hooks/useIdleTimeout";
import { useAccount, useHydrated } from "./account";
import { ToastProvider, cx, Toggle, Button, useToast } from "./ui";
import { api, getSession, setSession } from "./api";
import { SupportChat } from "./SupportChat";
import { LiveProvider, useLive } from "./live";

const NAV = [
  {
    group: "Overview",
    items: [
      { href: "/portal", label: tr("Home"), icon: LayoutGrid },
      { href: "/portal/analytics", label: tr("Analytics"), icon: BarChart3 },
    ],
  },
  {
    group: "Money",
    items: [
      { href: "/portal/payments", label: tr("Payments"), icon: ArrowDownToLine },
      { href: "/portal/disputes", label: tr("Disputes"), icon: Gavel },
      { href: "/portal/escrows", label: tr("Escrow"), icon: Lock },
      { href: "/portal/balances", label: tr("Balances & payouts"), icon: Wallet },
      { href: "/portal/statements", label: tr("Statements"), icon: FileText },
      { href: "/portal/customers", label: tr("Customers"), icon: Users },
    ],
  },
  {
    group: "Get paid",
    items: [
      { href: "/portal/collect", label: tr("Collect"), icon: Smartphone },
      { href: "/portal/payment-links", label: tr("Payment links"), icon: Link2 },
      { href: "/portal/invoices", label: tr("Invoices"), icon: FileText },
      { href: "/portal/bill-splits", label: tr("Bill splits"), icon: Split },
    ],
  },
  {
    group: "Build",
    items: [{ href: "/portal/developers", label: tr("Developers"), icon: Code2 }],
  },
];
const FOOTER_NAV = [
  { href: "/portal/settings", label: tr("Settings"), icon: Settings },
  { href: "/portal/support", label: tr("Help & support"), icon: HelpCircle },
];
const ALL = [...NAV.flatMap((g) => g.items), ...FOOTER_NAV];

const PortalCtx = createContext({ testMode: true, business: "", verified: false });
export const usePortal = () => useContext(PortalCtx);

/** Signed-in gate + live data. Pages render only with a session; otherwise go to the login page. */
export function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const { mode } = useEnv();
  const signedIn = hydrated && !!getSession();
  useEffect(() => {
    if (hydrated && !getSession()) router.replace("/portal/login");
    const h = () => !getSession() && router.replace("/portal/login");
    window.addEventListener("zp-session", h);
    return () => window.removeEventListener("zp-session", h);
  }, [hydrated, router]);
  if (!signedIn) return <div className="min-h-screen bg-p-bg" />;
  return (
    <LiveProvider wantLive={mode === "live"}>
      <ShellInner>{children}</ShellInner>
    </LiveProvider>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const live = useLive();
  const { theme, toggle: toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  // Desktop sidebar can be hidden; the choice is remembered on this browser only.
  const [sidebarHidden, setSidebarHidden] = useState(() => {
    try { return localStorage.getItem("wp-sidebar") === "hidden"; } catch { return false; }
  });
  const toggleSidebar = () => {
    setSidebarHidden((h) => {
      const next = !h;
      try { localStorage.setItem("wp-sidebar", next ? "hidden" : "shown"); } catch { /* storage blocked */ }
      return next;
    });
  };
  const [lastPath, setLastPath] = useState(pathname);
  const acct = useAccount();
  // Live mode is only available once the account is verified
  const testMode = live.env === "sandbox";
  const role = live.me?.user.role ?? "";
  const business = { name: acct.info.business || "Your business", sub: `${acct.info.plan === "business" ? "Business" : "Developer"} account`, color: "from-[#34d399] to-[#0a8f64]" };
  const signOut = async () => {
    await api("/auth/logout", { body: {} }).catch(() => {});
    setSession(null);
    router.replace("/portal/login");
  };
  // Sign out after a stretch of inactivity (kept from the WisoPay portal)
  useIdleTimeout(() => void signOut(), () => {});

  // Close the mobile menu when the route changes
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const current = ALL.find((i) => (i.href === "/portal" ? pathname === "/portal" : pathname.startsWith(i.href)));
  // One confirmation for every mode change (Figma W15). Going live needs a verified account.
  const [modal, setModal] = useState<null | "live" | "test" | "setup">(null);
  const closeModal = useCallback(() => setModal(null), []);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 pt-6 pb-5">
        <img src="/logo.png" alt="" className="h-8 w-8 rounded-[10px]" />
        <span className="text-[18px] font-semibold tracking-[-0.02em]">{tr("WisoPay")}</span>
        <span className="rounded-md bg-p-soft px-1.5 py-0.5 text-[11px] font-medium text-p-muted">{tr("Portal")}</span>
      </div>

      <BusinessSwitcher business={business} />

      <nav aria-label={tr("Main")} className="mt-5 min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {NAV.map((g) => (
          <div key={g.group}>
            <p className="mb-1.5 px-3 text-[11px] font-medium tracking-wide text-p-faint uppercase">{g.group}</p>
            <ul className="space-y-0.5">
              {g.items.map((it) => (
                <NavRow key={it.href} item={it} active={current?.href === it.href} />
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="space-y-1 px-3 pb-2">
        {FOOTER_NAV.map((it) => (
          <NavRow key={it.href} item={it} active={current?.href === it.href} />
        ))}
      </div>

      <div className="space-y-2 border-t border-p-line p-3">
        <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2" title={acct.verified ? undefined : tr("Live mode unlocks once your account is verified")}>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[13px] font-medium">
              {tr("Test mode")} {!acct.verified && <Lock className="h-3.5 w-3.5 text-p-faint" />}
            </span>
            <span className="block text-[11px] text-p-faint">{testMode ? tr("No real money moves") : tr("Live payments are on")}</span>
          </span>
          {acct.verified ? (
            <Toggle on={testMode} onChange={(v) => setModal(v ? "test" : "live")} label={tr("Test mode")} />
          ) : (
            <span className="rounded-full bg-p-warn/15 px-2 py-0.5 text-[11px] font-medium text-p-warn">{tr("Locked on")}</span>
          )}
        </div>
        <div className="flex items-center gap-2.5 rounded-xl px-2.5 py-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-p-soft text-xs font-semibold ring-1 ring-p-line">{(live.me?.user.name ?? "?").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase()}</span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[13px] font-medium">{live.me?.user.name ?? ""}</p>
            <p className="truncate text-[11px] text-p-faint">{role ? role[0] + role.slice(1).toLowerCase() : ""}</p>
          </div>
          <button onClick={signOut} aria-label={tr("Sign out")} className="rounded-lg p-1.5 text-p-faint hover:bg-p-soft hover:text-p-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const barTop = testMode ? "top-9" : "top-0";

  return (
    <div className="portal min-h-screen bg-p-bg text-p-fg" data-theme={theme}>
      <PortalCtx.Provider value={{ testMode, business: business.name, verified: acct.verified }}>
        <ToastProvider>
          {/* Test-mode bar (amber), only in test mode (Figma W2.2) */}
          {testMode && (
            <div className="sticky top-0 z-50 flex h-9 items-center justify-between gap-3 border-b border-p-warn/25 bg-p-warn/10 px-4 text-[13px] text-p-warn sm:px-8">
              <span className="flex min-w-0 items-center gap-2">
                <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                <span className="truncate">{acct.verified ? tr("Test mode — you’re viewing test data. No real money moves.") : tr("Sandbox — live payments switch on after verification. No real money moves.")}</span>
              </span>
              <button onClick={() => setModal(acct.verified ? "live" : "setup")} className="flex flex-shrink-0 items-center gap-1 font-medium hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-p-warn">
                {tr("Switch to live")} <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Desktop sidebar: 248px, glass */}
          <aside className={cx("fixed bottom-0 left-0 z-40 hidden w-[248px] border-r border-p-line bg-p-surface/75 backdrop-blur-xl", !sidebarHidden && "lg:block", barTop === "top-9" ? "top-9" : "top-0")}>{sidebar}</aside>

          {/* Mobile sidebar */}
          <AnimatePresence>
            {mobileOpen && (
              <div className="fixed inset-0 z-[60] lg:hidden">
                <motion.div className="absolute inset-0 bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
                <motion.aside initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 400, damping: 40 }} className="absolute inset-y-0 left-0 w-[248px] border-r border-p-line bg-p-surface">
                  <button aria-label={tr("Close menu")} onClick={() => setMobileOpen(false)} className="absolute top-5 right-3 rounded-lg p-1.5 text-p-muted hover:bg-p-soft">
                    <X className="h-4 w-4" />
                  </button>
                  {sidebar}
                </motion.aside>
              </div>
            )}
          </AnimatePresence>

          <div className={cx(!sidebarHidden && "lg:pl-[248px]")} style={{ background: "radial-gradient(980px 480px at 96% -8%, var(--p-glow), transparent 74%)" }}>
            {/* Top bar: 64px */}
            <header className={cx("sticky z-30 flex h-16 items-center gap-3 border-b border-p-line bg-p-bg/80 px-4 backdrop-blur-xl sm:px-8", barTop)}>
              <button aria-label={tr("Open menu")} onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-p-muted hover:bg-p-soft lg:hidden">
                <Menu className="h-5 w-5" />
              </button>
              <button
                onClick={toggleSidebar}
                aria-label={sidebarHidden ? tr("Show sidebar") : tr("Hide sidebar")}
                aria-pressed={sidebarHidden}
                title={sidebarHidden ? tr("Show sidebar") : tr("Hide sidebar")}
                className="hidden h-9 w-9 flex-shrink-0 place-items-center rounded-xl text-p-muted transition hover:bg-p-soft hover:text-p-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent lg:grid"
              >
                <PanelLeft className="h-4 w-4" />
              </button>
              <nav aria-label={tr("Breadcrumb")} className="hidden min-w-0 items-center gap-2 text-sm whitespace-nowrap sm:flex">
                <span className="min-w-0 max-w-[120px] truncate text-p-faint">{business.name}</span>
                <span className="text-p-faint">/</span>
                <span className="font-medium">{current?.label ?? tr("Portal")}</span>
              </nav>

              <button
                onClick={() => setPalette(true)}
                aria-label={tr("Search payments, customers, pages")}
                className="ml-auto flex h-10 w-full max-w-[420px] items-center gap-2 rounded-xl border border-p-line bg-p-surface px-3.5 text-sm text-p-faint transition hover:border-p-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent"
              >
                <Search className="h-4 w-4" />
                <span className="flex-1 truncate text-left">{tr("Search payments, customers, pages…")}</span>
                <kbd className="hidden rounded-md border border-p-line px-1.5 py-0.5 font-mono text-[10px] text-p-muted sm:inline">{tr("⌘K")}</kbd>
              </button>

              <span
                className={cx(
                  "hidden items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium md:inline-flex",
                  testMode ? "bg-p-warn/15 text-p-warn" : "bg-p-good/10 text-p-good",
                )}
              >
                <span className={cx("h-1.5 w-1.5 rounded-full", testMode ? "bg-p-warn" : "bg-p-good")} />
                {testMode ? tr("Test mode") : tr("Live")}
              </span>

              <Notifications />
              <button
                aria-label={tr("Toggle theme")}
                onClick={toggleTheme}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-p-muted transition hover:bg-p-soft hover:text-p-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <a href="/support" aria-label={tr("Help")} className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl text-p-muted transition hover:bg-p-soft hover:text-p-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent sm:grid">
                <HelpCircle className="h-4 w-4" />
              </a>
            </header>

            <motion.main key={pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="mx-auto max-w-[1400px] px-4 py-6 sm:px-8 sm:py-8">
              {/* Page content depends on browser-stored account state, so render it client-side only */}
              {!live.ready ? (
                <div className="h-[60vh] animate-pulse rounded-2xl bg-p-panel" />
              ) : live.error && !live.me ? (
                <div className="grid h-[50vh] place-items-center rounded-2xl border border-p-line bg-p-panel text-center">
                  <div>
                    <p className="text-sm font-semibold">{tr("We couldn’t load your account")}</p>
                    <p className="mt-1 text-sm text-p-muted">{live.error}</p>
                    <Button className="mt-4" onClick={() => void live.reload()}>
                      {tr("Try again")}
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  {live.me?.announcement && <div className="mb-4 rounded-2xl border border-p-line bg-p-panel px-5 py-3 text-sm">📣 {live.me.announcement}</div>}
                  <StatusBanner />
                  <div className="contents">{children}</div>
                </>
              )}
            </motion.main>
            <SupportChat />
          </div>

          <ModeModal kind={modal} onClose={closeModal} status={acct.status} />
          <CommandPalette open={palette} onClose={() => setPalette(false)} />
        </ToastProvider>
      </PortalCtx.Provider>
    </div>
  );
}

/** One row of the sidebar navigation (Figma: active row is a raised white card). */
function NavRow({ item, active }: { item: { href: string; label: string; icon: React.ComponentType<{ className?: string }> }; active: boolean }) {
  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cx(
          "flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-p-accent",
          active ? "bg-p-surface text-p-fg shadow-[0_1px_3px_rgba(10,20,15,0.08)] ring-1 ring-p-line" : "text-p-muted hover:bg-p-soft hover:text-p-fg",
        )}
      >
        <item.icon className={cx("h-4 w-4", active && "text-p-green-ink")} />
        <span>{item.label}</span>
      </Link>
    </li>
  );
}

/** Confirmation for switching modes, and the "Finish setup to go live" state (Figma W15.1, W15.3, W15.5). */
function ModeModal({ kind, onClose, status }: { kind: null | "live" | "test" | "setup"; onClose: () => void; status: string }) {
  const { setMode } = useEnv();
  const toast = useToast();
  const router = useRouter();
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!kind || !el) return;
    const focusables = () => Array.from(el.querySelectorAll<HTMLElement>("button, a[href]")).filter((n) => !n.hasAttribute("disabled"));
    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [kind, onClose]);

  if (!kind) return null;

  const apply = (next: "live" | "test") => {
    setMode(next === "live" ? "live" : "sandbox");
    onClose();
    toast(next === "live" ? tr("Live mode is on. Payments now go to your WisoPay balance.") : tr("Test mode is on. You’re viewing test data."), "good");
  };

  const created = status !== "not_submitted";
  const verifying = status === "in_review" || status === "action_needed";

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="mode-modal-title" className="w-full max-w-[420px] rounded-3xl border border-p-line bg-p-surface p-6 shadow-[0_24px_48px_-8px_rgba(10,20,15,0.25)]">
        {kind === "setup" ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-p-warn/15 text-p-warn"><ShieldCheck className="h-5 w-5" /></span>
              <button onClick={onClose} aria-label={tr("Close")} className="rounded-lg p-1.5 text-p-muted hover:bg-p-soft"><X className="h-4 w-4" /></button>
            </div>
            <h2 id="mode-modal-title" className="mt-4 text-[20px] font-semibold tracking-tight">{tr("Finish setup to go live")}</h2>
            <p className="mt-1 text-sm text-p-muted">{tr("Finish these steps before customers can pay real money.")}</p>
            <ul className="mt-5 space-y-2.5">
              <SetupRow title={tr("Create your account")} sub={tr("Done")} state={created ? "done" : "todo"} />
              <SetupRow title={tr("Verify your business")} sub={tr("Documents are checked, usually within 1–2 working days")} state={status === "approved" ? "done" : verifying ? "review" : "todo"} />
              <SetupRow title={tr("Add a payout account")} sub={tr("Where we send your money")} state="todo" action={<button onClick={() => { onClose(); router.push("/portal/settings"); }} className="rounded-xl bg-p-soft px-3 py-1.5 text-xs font-medium hover:bg-p-line">{tr("Add")}</button>} />
            </ul>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button onClick={onClose} className="h-10 rounded-full px-4 text-sm font-medium text-p-muted hover:text-p-fg">{tr("Later")}</button>
              <button onClick={() => { onClose(); router.push("/portal/settings"); }} className="inline-flex h-10 items-center gap-2 rounded-full bg-p-accent px-5 text-sm font-semibold text-p-accent-ink hover:opacity-90">
                {tr("Continue setup")}
              </button>
            </div>
          </>
        ) : (
          <div className="text-center">
            <span className={cx("mx-auto grid h-14 w-14 place-items-center rounded-full", kind === "live" ? "bg-p-accent/15 text-p-green-ink" : "bg-p-warn/15 text-p-warn")}>
              <Zap className="h-6 w-6" />
            </span>
            <h2 id="mode-modal-title" className="mt-4 text-[20px] font-semibold tracking-tight">
              {kind === "live" ? tr("Switch to live mode?") : tr("Switch to test mode?")}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-p-muted">
              {kind === "live"
                ? tr("Customers will be charged real money, and payments go to your WisoPay balance. Your test data stays separate.")
                : tr("You’ll see simulated data. Live payments stop until you switch back.")}
            </p>
            <p className="mx-auto mt-4 inline-flex items-center gap-1.5 rounded-full bg-p-soft px-3 py-1.5 text-xs text-p-muted">
              <Info className="h-3.5 w-3.5" /> {tr("You can switch back to test mode at any time.")}
            </p>
            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button onClick={onClose} className="h-11 rounded-full border border-p-line text-sm font-medium hover:bg-p-soft">{tr("Cancel")}</button>
              <button onClick={() => apply(kind)} className="h-11 rounded-full bg-p-accent text-sm font-semibold text-p-accent-ink hover:opacity-90">
                {kind === "live" ? tr("Switch to live") : tr("Switch to test")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SetupRow({ title, sub, state, action }: { title: string; sub: string; state: "done" | "review" | "todo"; action?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-p-soft px-4 py-3">
      <span className={cx("grid h-7 w-7 flex-shrink-0 place-items-center rounded-full", state === "done" ? "bg-p-accent text-p-accent-ink" : "bg-p-warn/15 text-p-warn")}>
        {state === "done" ? <Check className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-p-muted">{sub}</span>
      </span>
      {action ?? <span className={cx("rounded-full px-2 py-0.5 text-[11px] font-medium", state === "done" ? "bg-p-good/10 text-p-good" : "bg-p-warn/15 text-p-warn")}>{state === "done" ? tr("Done") : state === "review" ? tr("In review") : tr("To do")}</span>}
    </li>
  );
}

/* ---------- Business switcher ---------- */

function BusinessSwitcher({ business: b }: { business: { name: string; sub: string; color: string } }) {
  return (
    <div className="px-3">
      <div className="flex w-full items-center gap-2.5 rounded-xl border border-p-line bg-p-panel2 px-2.5 py-2 text-left">
        <span className={cx("grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br text-xs font-bold text-white", b.color)}>{b.name[0]}</span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-semibold">{b.name}</span>
          <span className="block truncate text-[11px] text-p-faint">{b.sub}</span>
        </span>
      </div>
    </div>
  );
}

/* ---------- Notifications ---------- */

function Notifications() {
  const { notifications, reload } = useLive();
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const unread = read ? 0 : notifications.filter((n) => n.unread).length;
  const router = useRouter();
  const markAll = async () => {
    setRead(true);
    await api("/dashboard/notifications/read-all", { body: {} }).catch(() => {});
    await reload();
    setRead(false);
  };
  const openNote = async (n: { id: string; unread: boolean; link?: string | null }) => {
    setOpen(false);
    if (n.unread) await api(`/dashboard/notifications/${n.id}/read`, { body: {} }).catch(() => {});
    if (n.link) router.push(`/portal${n.link === "/" ? "" : n.link}`);
    void reload();
  };
  return (
    <div ref={ref} className="relative">
      <button aria-label={tr("Notifications")} onClick={() => setOpen((o) => !o)} className="relative grid h-9 w-9 place-items-center rounded-xl text-p-muted transition hover:bg-p-panel2 hover:text-p-fg">
        <Bell className="h-4 w-4" />
        {unread > 0 && <span className="absolute top-1.5 right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-p-accent px-1 text-[10px] font-bold text-p-accent-ink">{unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 top-full z-50 mt-3 w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-p-line bg-p-panel shadow-[0_24px_48px_-8px_rgba(10,20,15,0.18)]">
            <div className="flex items-center justify-between gap-3 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <p className="text-[15px] font-semibold">{tr("Notifications")}</p>
                {unread > 0 && <span className="rounded-full bg-p-green-soft px-2 py-0.5 text-[11px] font-medium text-p-green-ink">{unread} {tr("new")}</span>}
              </div>
              <button onClick={() => void markAll()} className="text-sm font-medium text-p-green-ink hover:underline">
                {tr("Mark all read")}
              </button>
            </div>
            <ul className="max-h-96 overflow-y-auto border-t border-p-line">
              {notifications.length === 0 && <li className="px-5 py-10 text-center text-sm text-p-muted">{tr("You’re all caught up.")}</li>}
              {notifications.map((n) => {
                const isNew = n.unread && !read;
                return (
                  <li key={n.id} className="border-b border-p-line last:border-0">
                    <button onClick={() => void openNote(n)} className={cx("flex w-full gap-3 px-5 py-3.5 text-left transition hover:bg-p-soft", isNew && "bg-p-green-soft/60")}>
                      <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-full bg-p-surface ring-1 ring-p-line text-p-muted"><Bell className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className={cx("truncate text-sm", isNew ? "font-semibold" : "font-medium")}>{n.title}</span>
                          <span className="flex-shrink-0 text-[11px] text-p-faint">{n.time}</span>
                        </span>
                        <span className="line-clamp-2 block text-xs text-p-muted">{n.body}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <button onClick={() => { setOpen(false); router.push("/portal/settings?tab=notifications"); }}
              className="block w-full border-t border-p-line px-5 py-3 text-center text-sm font-medium text-p-muted hover:bg-p-soft hover:text-p-fg">
              {tr("Notification settings")}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Command palette ---------- */

const ACTIONS = [
  { label: tr("Collect a payment"), href: "/portal/collect", icon: Smartphone },
  { label: tr("Create a payment link"), href: "/portal/payment-links", icon: Link2 },
  { label: tr("Create an invoice"), href: "/portal/invoices/new", icon: FileText },
  { label: tr("Test in the playground"), href: "/portal/playground", icon: Code2 },
  { label: tr("Get help"), href: "/portal/support", icon: HelpCircle },
  { label: tr("View API keys"), href: "/portal/developers", icon: Code2 },
  { label: tr("Read the API docs"), href: "/portal/docs", icon: BookOpen },
  { label: tr("Invite a team member"), href: "/portal/settings?tab=team", icon: Users },
];

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const items = useMemo(() => {
    const all = [...ALL.map((i) => ({ ...i, kind: "Pages" })), ...ACTIONS.map((a) => ({ ...a, kind: "Actions" }))];
    const s = q.trim().toLowerCase();
    return s ? all.filter((i) => i.label.toLowerCase().includes(s)) : all;
  }, [q]);

  const close = () => {
    setQ("");
    setSel(0);
    onClose();
  };
  const go = (href: string) => {
    router.push(href);
    close();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center p-4 pt-[12vh]">
          <motion.div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} />
          <motion.div initial={{ opacity: 0, scale: 0.97, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.18 }} role="dialog" aria-modal="true" aria-label={tr("Command menu")} className="relative w-full max-w-[600px] overflow-hidden rounded-2xl border border-p-line bg-p-panel shadow-[0_24px_48px_-8px_rgba(10,20,15,0.25)]">
            <div className="flex items-center gap-3 border-b border-p-line px-5">
              <Search className="h-4 w-4 text-p-faint" />
              <input
                autoFocus
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSel(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSel((s) => Math.min(items.length - 1, s + 1));
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSel((s) => Math.max(0, s - 1));
                  }
                  if (e.key === "Enter" && items[sel]) go(items[sel].href);
                }}
                placeholder={tr("Search pages and actions…")}
                className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-p-faint"
              />
              <kbd className="rounded-full border border-p-line bg-p-soft px-2.5 py-0.5 text-[11px] text-p-muted">{tr("esc")}</kbd>
            </div>
            <ul className="max-h-[50vh] overflow-y-auto p-2">
              {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-p-muted">{tr("No results for “")}{q}”</li>}
              {items.map((it, i) => (
                <li key={it.kind + it.label}>
                  {(i === 0 || items[i - 1].kind !== it.kind) && <p className="px-3 pt-3 pb-1.5 text-xs font-medium text-p-faint">{tr(it.kind)}</p>}
                  <button
                    onMouseEnter={() => setSel(i)}
                    onClick={() => go(it.href)}
                    className={cx("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition", sel === i ? "bg-p-green-soft text-p-fg" : "text-p-muted")}
                  >
                    <span className={cx("grid h-8 w-8 flex-shrink-0 place-items-center rounded-lg", sel === i ? "bg-p-surface text-p-green-ink" : "bg-p-soft")}><it.icon className="h-4 w-4" /></span>
                    <span className="flex-1">{it.label}</span>
                    {sel === i && <CornerDownLeft className="h-3.5 w-3.5 text-p-green-ink" />}
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-5 border-t border-p-line bg-p-soft px-5 py-2.5 text-xs text-p-muted">
              <span>↑↓ {tr("to move")}</span>
              <span>↵ {tr("to open")}</span>
              <span>{tr("esc to close")}</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function useClickOutside(ref: React.RefObject<HTMLElement | null>, cb: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) cb();
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, cb]);
}

/* ---------- Account status banner ---------- */

function StatusBanner() {
  const acct = useAccount();
  if (acct.status === "approved") return null; // the "You’re live" banner is retired
  const views = {
    not_submitted: { tone: "border-p-warn/30 bg-p-warn/10", icon: <Clock className="h-5 w-5 text-p-warn" />, title: tr("Verify your business to go live"), body: tr("Upload your documents to start accepting real payments. The sandbox works now.") },
    in_review: { tone: "border-p-warn/30 bg-p-warn/10", icon: <Clock className="h-5 w-5 text-p-warn" />, title: tr("Your account is under review"), body: tr("We’re checking your documents — usually within one working day. You can build and test in the sandbox meanwhile.") },
    action_needed: { tone: "border-p-bad/30 bg-p-bad/10", icon: <AlertTriangle className="h-5 w-5 text-p-bad" />, title: tr("Action needed on your account"), body: acct.reason ?? "One of your documents couldn’t be verified. Upload a new copy to continue your review." },
    suspended: { tone: "border-p-bad/30 bg-p-bad/10", icon: <AlertTriangle className="h-5 w-5 text-p-bad" />, title: tr("Your account is suspended"), body: tr("Payments are paused. Contact support to resolve this.") },
    rejected: { tone: "border-p-bad/30 bg-p-bad/10", icon: <AlertTriangle className="h-5 w-5 text-p-bad" />, title: tr("Verification wasn’t approved"), body: acct.reason ?? "Contact support for details." },
    approved: { tone: "border-p-good/30 bg-p-good/10", icon: <PartyPopper className="h-5 w-5 text-p-good" />, title: tr("You’re live! 🎉"), body: tr("Your account is verified. Switch off test mode to start accepting real payments.") },
  } as const;
  const view = views[acct.status];
  return (
    <div className={cx("mb-6 flex flex-wrap items-center gap-4 rounded-2xl border px-5 py-4", view.tone)}>
      {view.icon}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{view.title}</p>
        <p className="mt-0.5 text-sm text-p-muted">{view.body}</p>
      </div>
      <Link href="/portal" className="rounded-xl bg-p-panel px-4 py-2 text-sm font-medium ring-1 ring-p-line hover:bg-p-panel2">
        {acct.status === "action_needed" || acct.status === "not_submitted" ? tr("Fix now") : tr("View status")}
      </Link>
    </div>
  );
}

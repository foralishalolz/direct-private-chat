"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity, ArrowLeft, Bell, BellRing, Check, ChevronRight, CircleSlash, Clock, Eye, EyeOff, Fingerprint, Gauge, Globe2,
  KeyRound, LogOut, MapPin, MessageSquare, Phone, Power, RefreshCw, Search, ShieldAlert, ShieldCheck,
  Smartphone, Timer, Trash2, Users, UserX, X,
} from "lucide-react";
import {
  AdminAuthError, adminApi, adminLogin, adminLoginWithAccount, adminLogout, adminStatus, clearAdminToken,
  currentAccount, savedAdminToken,
  type AdminAccount, type AdminAlertRow, type AdminAppealRow, type AdminAuditRow, type AdminBanRow, type AdminCallRow,
  type AdminConsoleUser, type AdminDeletedRow, type AdminLoginRow, type AdminMe, type AdminMessageRow,
  type AdminOverview, type AdminSessionRow, type AdminUsage, type AdminUserDetail, type AdminUserRow, type Page,
} from "@/lib/admin";

type Tab = "overview" | "messages" | "deleted" | "calls" | "logins" | "sessions" | "users" | "bans" | "appeals" | "alerts" | "audit";
type Toast = { id: number; text: string; tone: "ok" | "bad" };

const NAV: { id: Tab; label: string; icon: typeof Activity }[] = [
  { id: "overview", label: "Overview", icon: Gauge },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "deleted", label: "Deleted", icon: Trash2 },
  { id: "calls", label: "Calls", icon: Phone },
  { id: "logins", label: "Login history", icon: Fingerprint },
  { id: "sessions", label: "Sessions", icon: Smartphone },
  { id: "users", label: "Accounts", icon: Users },
  { id: "bans", label: "Bans", icon: UserX },
  { id: "appeals", label: "Appeals", icon: ShieldAlert },
  { id: "alerts", label: "Security", icon: BellRing },
  { id: "audit", label: "Admin log", icon: KeyRound },
];

const TITLES: Record<Tab, string> = {
  overview: "Operations overview",
  messages: "Message log",
  deleted: "Deleted messages",
  calls: "Call log",
  logins: "Login history",
  sessions: "Active sessions",
  users: "Accounts",
  bans: "Suspensions",
  appeals: "Ban appeals",
  alerts: "Security alerts",
  audit: "Admin activity",
};

function when(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
function ago(value?: string | null) {
  if (!value) return "never";
  const diff = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(diff)) return "never";
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days < 31 ? `${days}d ago` : `${Math.round(days / 30)}mo ago`;
}
function where(row: { city?: string | null; region?: string | null; country?: string | null }) {
  const parts = [row.city, row.region, row.country].filter(Boolean);
  return parts.length ? parts.join(", ") : "Unknown";
}
function duration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return m ? `${m}m ${s}s` : `${s}s`;
}
function long(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${Math.max(1, m)}m`;
}
const FEATURE_LABELS: Record<string, string> = {
  app: "App open", chat: "Chat", inbox: "Inbox", calls: "Calls", journal: "Journal", stories: "Stories",
  games: "Games", polls: "Polls", capsules: "Time capsules", listening: "Listening together", drawing: "Drawing",
  reels: "Reels", saved: "Saved", discover: "Discover", profile: "Profile", notifications: "Notifications",
  arcade: "Arcade", arcade3d: "Arcade 3D", settings: "Settings",
};
function featureName(key: string) { return FEATURE_LABELS[key] ?? key.replace(/_/g, " ").replace(/^./, c => c.toUpperCase()); }
function number(value: number | undefined) {
  return typeof value === "number" ? value.toLocaleString() : "—";
}
function initials(name?: string | null) {
  return (name || "??").replace(/^@/, "").slice(0, 2).toUpperCase();
}
function tone(outcome: string) {
  return outcome === "success" ? "success" : outcome === "blocked" ? "blocked" : "failed";
}

function Login({ onDone, account, notice }: {
  onDone: (me: AdminMe) => void;
  account: AdminAccount | null;
  notice: string;
}) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [error, setError] = useState("");
  const [accountError, setAccountError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      onDone(await adminLogin(password));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function viaAccount() {
    if (accountBusy) return;
    setAccountBusy(true);
    setAccountError("");
    try {
      onDone(await adminLoginWithAccount());
    } catch (cause) {
      setAccountError(cause instanceof Error ? cause.message : "Sign-in failed.");
    } finally {
      setAccountBusy(false);
    }
  }

  return (
    <main className="admin-login">
      <section className="admin-login-card">
        <div className="admin-login-mark">
          <span><ShieldCheck size={20} aria-hidden="true" /></span>
          <div><strong>BitchAt</strong><small>Operations console</small></div>
        </div>
        <h1>Administrator sign-in</h1>

        {account && (
          <div className="admin-account">
            <div className="admin-account-who">
              <span className="admin-avatar">{initials(account.username)}</span>
              <div><strong>@{account.username}</strong></div>
            </div>
            {notice && !accountError && <p className="admin-error" role="status">{notice}</p>}
            <button type="button" className={notice ? "admin-submit ghost" : "admin-submit"}
              onClick={() => void viaAccount()} disabled={accountBusy}>
              {accountBusy ? "Checking access…" : `Continue as @${account.username}`}
            </button>
            {accountError && <p className="admin-error" role="alert">{accountError}</p>}
          </div>
        )}

        {account && <div className="admin-or"><span /></div>}

        <form onSubmit={submit}>
          <div className="admin-field">
            <label htmlFor="admin-password">{account ? "Console password" : "Admin password"}</label>
            <div className="with-icon">
              <KeyRound size={16} aria-hidden="true" />
              <input id="admin-password" name="password" type={show ? "text" : "password"} autoComplete="current-password"
                required autoFocus={!account} value={password} onChange={event => setPassword(event.target.value)} />
              <button type="button" className="admin-reveal" onClick={() => setShow(value => !value)}
                aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
                title={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
              </button>
            </div>
          </div>
          {error && <p className="admin-error" role="alert">{error}</p>}
          <button className="admin-submit" disabled={busy || password.length < 1}>
            {busy ? "Checking…" : "Open console"}
          </button>
        </form>
      </section>
    </main>
  );
}

function Stat({ label, value, hint, icon: Icon, tone: t }: { label: string; value: number | string; hint?: string; icon: typeof Activity; tone?: "alert" | "danger" | "good" }) {
  return (
    <div className={`admin-stat ${t ?? ""}`}>
      <span><Icon size={14} aria-hidden="true" />{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

function Bars({ rows, color, empty }: { rows: { day: string; count: number }[]; color: string; empty: string }) {
  const max = Math.max(1, ...rows.map(row => row.count));
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <div className="admin-chart">
      <div className="bars-wrap">
        {total === 0 ? (
          <p className="chart-empty" role="img" aria-label="Activity for the last 14 days">{empty}</p>
        ) : (
          <div className="admin-bars" role="img" aria-label="Activity for the last 14 days">
            {rows.map(row => (
              <div key={row.day} data-label={row.day.slice(5)} title={`${row.day}: ${row.count}`}
                style={{ height: `${Math.max(3, Math.round((row.count / max) * 100))}%`, background: color }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

async function desktopNotify(title: string, body: string) {
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification(title, { body, icon: "/icon-192.png", tag: "bitchat-admin" });
    }
  } catch { /* notifications are optional */ }
}

export default function AdminPage() {
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [me, setMe] = useState<AdminMe | null>(null);
  const [account, setAccount] = useState<AdminAccount | null>(null);
  const [loginNotice, setLoginNotice] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [messages, setMessages] = useState<Page<AdminMessageRow> | null>(null);
  const [deleted, setDeleted] = useState<Page<AdminDeletedRow> | null>(null);
  const [usage, setUsage] = useState<AdminUsage | null>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [detailName, setDetailName] = useState("");
  const [detailBusy, setDetailBusy] = useState(false);
  const [calls, setCalls] = useState<Page<AdminCallRow> | null>(null);
  const [logins, setLogins] = useState<Page<AdminLoginRow> | null>(null);
  const [sessions, setSessions] = useState<Page<AdminSessionRow> | null>(null);
  const [users, setUsers] = useState<{ rows: AdminUserRow[]; total: number } | null>(null);
  const [bans, setBans] = useState<AdminBanRow[] | null>(null);
  const [appeals, setAppeals] = useState<{ rows: AdminAppealRow[]; pending: number } | null>(null);
  const [alerts, setAlerts] = useState<{ rows: AdminAlertRow[]; unread: number } | null>(null);
  const [audit, setAudit] = useState<AdminAuditRow[] | null>(null);
  const [consoleUsers, setConsoleUsers] = useState<AdminConsoleUser[] | null>(null);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filter, setFilter] = useState("");
  const [activeOnly, setActiveOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [banTarget, setBanTarget] = useState<AdminUserRow | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banDays, setBanDays] = useState("0");
  const [unbanTarget, setUnbanTarget] = useState<AdminUserRow | null>(null);
  const [unbanNote, setUnbanNote] = useState("");
  const [appealTarget, setAppealTarget] = useState<AdminAppealRow | null>(null);
  const [appealNote, setAppealNote] = useState("");
  const [saving, setSaving] = useState(false);
  const seenUnread = useRef<number | null>(null);
  const toastId = useRef(0);

  const notify = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = ++toastId.current;
    setToasts(list => [...list.slice(-3), { id, text, tone }]);
    window.setTimeout(() => setToasts(list => list.filter(item => item.id !== id)), 5200);
  }, []);

  const signOut = useCallback(async () => {
    await adminLogout().catch(() => {});
    setAuthed(false);
    setMe(null);
    setOverview(null);
    setReady(true);
  }, []);

  const fail = useCallback((cause: unknown) => {
    if (cause instanceof AdminAuthError) { setAuthed(false); notify("Session expired — sign in again.", "bad"); return; }
    setError(cause instanceof Error ? cause.message : "The request failed.");
  }, [notify]);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (savedAdminToken()) {
        try {
          const status = await adminStatus();
          if (alive) { setMe({ actor: status.actor, role: status.role }); setAuthed(true); }
        } catch {
          clearAdminToken();
        }
      }
      // A signed-in BitchAt account on the allowlist opens the console directly;
      // everyone else sees why and can still use the console password.
      const signedIn = await currentAccount();
      if (!alive) return;
      setAccount(signedIn);
      if (signedIn && !savedAdminToken()) {
        try {
          const identity = await adminLoginWithAccount();
          if (alive) { setMe(identity); setAuthed(true); }
        } catch (cause) {
          if (alive) setLoginNotice(cause instanceof Error ? cause.message : "");
        }
      }
      if (alive) setReady(true);
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => { setSearch(""); setFilter(""); setActiveOnly(false); setError(""); }, [tab]);

  const loadOverview = useCallback(async (quiet = false) => {
    if (!quiet) setBusy(true);
    try {
      const [data, pulse] = await Promise.all([adminApi.overview(), adminApi.usage().catch(() => null)]);
      setOverview(data);
      if (pulse) setUsage(pulse);
      setError("");
      if (seenUnread.current !== null && data.unreadAlerts > seenUnread.current) {
        const latest = data.alerts[0];
        notify(latest ? `Security: ${latest.title}` : "New security alert", "bad");
        if (latest) void desktopNotify("BitchAt security alert", `${latest.title}${latest.username ? " · @" + latest.username : ""}`);
      }
      seenUnread.current = data.unreadAlerts;
    } catch (cause) { fail(cause); } finally { if (!quiet) setBusy(false); }
  }, [fail, notify]);

  const loadTab = useCallback(async (quiet = false) => {
    if (!authed) return;
    if (tab === "overview") return loadOverview(quiet);
    if (!quiet) { setBusy(true); setError(""); }
    try {
      if (tab === "messages") setMessages(await adminApi.messages({ query: deferredSearch, before: null, limit: 40 }));
      if (tab === "deleted") setDeleted(await adminApi.deleted({ query: deferredSearch, before: null, limit: 40 }));
      if (tab === "calls") setCalls(await adminApi.calls({ query: deferredSearch, status: filter, before: null, limit: 40 }));
      if (tab === "logins") setLogins(await adminApi.logins({ query: deferredSearch, outcome: filter, before: null, limit: 50 }));
      if (tab === "sessions") setSessions(await adminApi.sessions({ query: deferredSearch, active: activeOnly, before: null, limit: 50 }));
      if (tab === "users") setUsers(await adminApi.users({ query: deferredSearch, offset: 1, limit: 40 }));
      if (tab === "bans") setBans((await adminApi.bans()).rows);
      if (tab === "appeals") setAppeals(await adminApi.appeals({ status: filter }));
      if (tab === "alerts") setAlerts(await adminApi.alerts());
      if (tab === "audit") {
        const [log, consoles] = await Promise.all([adminApi.audit(), adminApi.consoleUsers()]);
        setAudit(log.rows);
        setConsoleUsers(consoles.rows);
      }
      setError("");
    } catch (cause) { fail(cause); } finally { setBusy(false); }
  }, [authed, tab, deferredSearch, filter, activeOnly, loadOverview, fail]);

  useEffect(() => {
    if (!authed) return;
    const timer = window.setTimeout(() => { void loadTab(); }, deferredSearch !== search ? 320 : 0);
    return () => window.clearTimeout(timer);
  }, [authed, loadTab, deferredSearch, search]);

  useEffect(() => {
    if (!authed) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (tab === "overview") void loadOverview(true);
      if (tab === "alerts") void adminApi.alerts().then(setAlerts).catch(() => {});
    }, 20000);
    return () => window.clearInterval(timer);
  }, [authed, tab, loadOverview]);

  const pendingAppeals = overview?.pendingAppeals ?? appeals?.pending ?? 0;
  const unreadAlerts = overview?.unreadAlerts ?? alerts?.unread ?? 0;
  const activeCount = overview?.activeSessions ?? 0;

  async function loadMore() {
    setSaving(true);
    try {
      if (tab === "messages" && messages?.next) {
        const next = await adminApi.messages({ query: deferredSearch, before: messages.next, limit: 40 });
        setMessages({ ...next, rows: [...messages.rows, ...next.rows] });
      }
      if (tab === "deleted" && deleted?.next) {
        const next = await adminApi.deleted({ query: deferredSearch, before: deleted.next, limit: 40 });
        setDeleted({ ...next, rows: [...deleted.rows, ...next.rows] });
      }
      if (tab === "calls" && calls?.next) {
        const next = await adminApi.calls({ query: deferredSearch, status: filter, before: calls.next, limit: 40 });
        setCalls({ ...next, rows: [...calls.rows, ...next.rows] });
      }
      if (tab === "logins" && logins?.next) {
        const next = await adminApi.logins({ query: deferredSearch, outcome: filter, before: logins.next, limit: 50 });
        setLogins({ ...next, rows: [...logins.rows, ...next.rows] });
      }
      if (tab === "sessions" && sessions?.next) {
        const next = await adminApi.sessions({ query: deferredSearch, active: activeOnly, before: sessions.next, limit: 50 });
        setSessions({ ...next, rows: [...sessions.rows, ...next.rows] });
      }
      if (tab === "users" && users && users.rows.length < users.total) {
        const next = await adminApi.users({ query: deferredSearch, offset: users.rows.length + 1, limit: 40 });
        setUsers({ rows: [...users.rows, ...next.rows], total: next.total });
      }
    } catch (cause) { fail(cause); } finally { setSaving(false); }
  }

  async function doBan() {
    if (!banTarget || saving) return;
    setSaving(true);
    try {
      const days = banDays === "0" ? null : Number(banDays);
      const result = await adminApi.ban({ userId: banTarget.id, reason: banReason.trim(), days });
      notify(`@${banTarget.username} suspended${result.warning ? " — " + result.warning : ""}`, result.warning ? "bad" : "ok");
      setBanTarget(null); setBanReason(""); setBanDays("0");
      await loadTab(true);
      if (tab !== "overview") void loadOverview(true);
    } catch (cause) { fail(cause); } finally { setSaving(false); }
  }

  async function doUnban() {
    if (!unbanTarget || saving) return;
    setSaving(true);
    try {
      const result = await adminApi.unban({ userId: unbanTarget.id, note: unbanNote.trim() });
      notify(`@${unbanTarget.username} restored${result.warning ? " — " + result.warning : ""}`, result.warning ? "bad" : "ok");
      setUnbanTarget(null); setUnbanNote("");
      await loadTab(true);
      void loadOverview(true);
    } catch (cause) { fail(cause); } finally { setSaving(false); }
  }

  async function doAppeal(approve: boolean) {
    if (!appealTarget || saving) return;
    setSaving(true);
    try {
      const result = await adminApi.resolveAppeal({ appealId: appealTarget.id, approve, note: appealNote.trim() });
      notify(approve ? `Appeal approved for @${appealTarget.username}` : `Appeal rejected for @${appealTarget.username}`, result.warning ? "bad" : "ok");
      setAppealTarget(null); setAppealNote("");
      await loadTab(true);
      void loadOverview(true);
    } catch (cause) { fail(cause); } finally { setSaving(false); }
  }

  async function markAlerts() {
    try {
      await adminApi.alertsRead();
      notify("Security alerts marked read");
      await loadTab(true);
      void loadOverview(true);
    } catch (cause) { fail(cause); }
  }

  async function enableDesktopAlerts() {
    try {
      if (typeof Notification === "undefined") { notify("This browser has no notification support.", "bad"); return; }
      const permission = await Notification.requestPermission();
      notify(permission === "granted" ? "Desktop alerts enabled" : "Notification permission was not granted", permission === "granted" ? "ok" : "bad");
    } catch { notify("Notification permission is unavailable.", "bad"); }
  }

  useEffect(() => {
    if (!detail && !detailBusy) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") { setDetail(null); setDetailName(""); } };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [detail, detailBusy]);

  async function openAccount(userId: string, username: string) {
    setDetailName(username);
    setDetailBusy(true);
    setDetail(null);
    try {
      setDetail(await adminApi.userDetail(userId));
    } catch (cause) { fail(cause); setDetailName(""); } finally { setDetailBusy(false); }
  }

  function rowFor(userId: string, username: string, banned = false): AdminUserRow {
    const known = users?.rows.find(row => row.id === userId);
    if (known) return known;
    return {
      id: userId, username, display_name: username, created_at: "", is_pro: false, banned,
      ban_reason: null, banned_at: null, last_login: null, messages: 0, calls: 0,
    };
  }

  async function doForceLogout(userId: string) {
    if (detailBusy) return;
    setDetailBusy(true);
    try {
      const result = await adminApi.forceLogout({ userId });
      notify(result.sessions > 0 ? `${result.sessions} session${result.sessions === 1 ? "" : "s"} ended` : "No live sessions");
      if (detail) setDetail(await adminApi.userDetail(userId));
      void loadTab(true);
    } catch (cause) { fail(cause); } finally { setDetailBusy(false); }
  }

  const totalBadge = useMemo(() => pendingAppeals + unreadAlerts, [pendingAppeals, unreadAlerts]);
  const title = TITLES[tab];

  if (!ready) {
    return <main className="admin-app admin-login"><div className="admin-skeleton" style={{ width: 220 }} /></main>;
  }
  if (!authed) {
    return <div className="admin-app"><Login account={account} notice={loginNotice}
      onDone={identity => { setMe(identity); setAuthed(true); setReady(true); setLoginNotice(""); }} /></div>;
  }

  return (
    <div className="admin-app">
      <div className="admin-shell">
        <aside className="admin-side">
          <div className="admin-logo"><span><ShieldCheck size={18} aria-hidden="true" /></span><div><strong>BitchAt</strong><small>Admin</small></div></div>
          <nav className="admin-nav" aria-label="Console sections">
            {NAV.map(item => {
              const Icon = item.icon;
              const badge = item.id === "appeals" ? pendingAppeals : item.id === "alerts" ? unreadAlerts : 0;
              return (
                <button key={item.id} className={tab === item.id ? "active" : ""} onClick={() => setTab(item.id)}
                  aria-label={item.label} aria-current={tab === item.id ? "page" : undefined}>
                  <Icon size={15} aria-hidden="true" />{item.label}
                  {badge > 0 && <span className="count">{badge}</span>}
                </button>
              );
            })}
          </nav>
          <div className="admin-side-foot">
            <button onClick={() => { void loadTab(); }}><RefreshCw size={14} /> Refresh</button>
            <button onClick={() => void signOut()}><LogOut size={14} /> Sign out</button>
            <Link className="admin-return" href="/"><ArrowLeft size={14} /> Return to App</Link>
            {totalBadge > 0 && <small>{totalBadge} alert{totalBadge === 1 ? "" : "s"}</small>}
          </div>
        </aside>

        <div className="admin-main">
          <header className="admin-top">
            <div className="title">
              <h1>{title}</h1>
            </div>
            <div className="tools">
              {["messages", "logins", "sessions", "users", "calls"].includes(tab) && (
                <div className="search">
                  <Search size={14} aria-hidden="true" />
                  <input value={search} onChange={event => setSearch(event.target.value)}
                    aria-label="Search" />
                </div>
              )}
              <span className="admin-connection"><i />{busy ? "Syncing" : "Live"}</span>
              <button className="admin-iconbtn" aria-label="Refresh" onClick={() => void loadTab()}><RefreshCw size={15} /></button>
              <div className="admin-who" title={me ? `${me.role} · signed in as ${me.actor}` : "Administrator"}>
                <div><strong>{me ? (me.actor === "password" ? "Password session" : `@${me.actor}`) : "Administrator"}</strong>
                  <small>{me?.role ?? "admin"}</small></div>
                <span className="admin-avatar">{me ? initials(me.actor) : "AD"}</span>
              </div>
            </div>
          </header>

          <div className="admin-body">
            {error && <div className="admin-panel"><div className="admin-panel-body" style={{ color: "var(--ad-danger)" }} role="alert">{error}</div></div>}

            {tab === "overview" && (
              <>
                <div className="admin-stats">
                  <Stat label="Accounts" value={number(overview?.users)} hint={`${number(overview?.banned)} suspended`} icon={Users} />
                  <Stat label="Messages" value={number(overview?.messages)} hint={`${number(overview?.messagesToday)} today`} icon={MessageSquare} />
                  <Stat label="Calls" value={number(overview?.calls)} hint={`${number(overview?.activeCalls)} live now`} icon={Phone} />
                  <Stat label="Active sessions" value={number(overview?.activeSessions)} hint={`${number(overview?.consoles)} admin console${Number(overview?.consoles ?? 0) === 1 ? "" : "s"}`} icon={Smartphone} tone="good" />
                  <Stat label="Sign-ins today" value={number(overview?.loginsToday)} hint={`${number(overview?.failedLogins24h)} failed in 24h`} icon={Fingerprint} />
                  <Stat label="Failed logins" value={number(overview?.failedLogins24h)} hint="Last 24 hours" icon={CircleSlash} tone={overview && overview.failedLogins24h > 0 ? "alert" : undefined} />
                  <Stat label="Open appeals" value={number(overview?.pendingAppeals)} hint="Waiting for a decision" icon={ShieldAlert} tone={pendingAppeals > 0 ? "alert" : undefined} />
                  <Stat label="Security alerts" value={number(overview?.unreadAlerts)} hint="Unread" icon={Bell} tone={unreadAlerts > 0 ? "danger" : undefined} />
                </div>

                <div className="admin-grid">
                  <div className="admin-panel">
                    <div className="admin-panel-head"><h2>Messages · last 14 days</h2><span className="meta">{number(overview?.messagesToday)} today</span></div>
                    <div className="admin-panel-body">
                      {overview ? <Bars rows={overview.messagesPerDay} color="linear-gradient(180deg, #8fb0ff, #5d75c4)" empty="No messages in the last 14 days." /> : <div className="admin-skeleton" />}
                    </div>
                  </div>
                  <div className="admin-panel">
                    <div className="admin-panel-head"><h2>Sign-ins · last 14 days</h2><span className="meta">{number(overview?.loginsToday)} today</span></div>
                    <div className="admin-panel-body">
                      {overview ? <Bars rows={overview.loginsPerDay} color="linear-gradient(180deg, #7fe3c0, #3f9f84)" empty="No sign-ins in the last 14 days." /> : <div className="admin-skeleton" />}
                    </div>
                  </div>
                </div>

                <div className="admin-grid">
                  <div className="admin-panel">
                    <div className="admin-panel-head"><h2>Security feed</h2><button className="admin-btn ghost" onClick={() => setTab("alerts")}>Open</button></div>
                    {overview?.alerts.length ? (
                      <div className="admin-alert-list">
                        {overview.alerts.slice(0, 6).map(alert => (
                          <div key={alert.id} className={`admin-alert ${alert.read_at ? "" : "unread"}`}>
                            <div className="head"><BellRing size={13} aria-hidden="true" /><strong>{alert.title}</strong><small>{ago(alert.created_at)}</small></div>
                            {alert.detail && <p>{alert.detail}</p>}
                            <div className="where">
                              {alert.username && <span>@{alert.username}</span>}
                              {alert.ip && <span><Globe2 size={11} />{alert.ip}</span>}
                              <span><MapPin size={11} />{where(alert)}</span>
                              {alert.device && <span><Smartphone size={11} />{alert.device}</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : <div className="admin-empty">No security events yet.</div>}
                  </div>

                  <div className="admin-panel">
                    <div className="admin-panel-head"><h2>Recent sign-ins</h2><span className="meta">Live</span></div>
                    {overview?.recentLogins.length ? (
                      <div className="admin-table-wrap" style={{ maxHeight: 300 }}>
                        <table className="admin-table">
                          <thead><tr><th>Account</th><th>Result</th><th>Location</th><th>When</th></tr></thead>
                          <tbody>
                            {overview.recentLogins.map(row => (
                              <tr key={row.id}>
                                <td>@{row.username ?? "unknown"}</td>
                                <td><span className={`admin-badge ${tone(row.outcome)}`}>{row.outcome}</span></td>
                                <td className="muted">{where(row)}</td>
                                <td className="num muted">{ago(row.created_at)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : <div className="admin-empty">No sign-ins yet.</div>}
                  </div>
                </div>
              </>
            )}

            {tab === "overview" && (
              <div className="admin-grid">
                <div className="admin-panel">
                  <div className="admin-panel-head"><h2>Time in app · 7 days</h2><span className="meta">{long(usage?.seconds ?? 0)}</span></div>
                  <div className="admin-panel-body">
                    {usage?.features?.length ? (
                      <div className="admin-usage">
                        {usage.features.map(item => (
                          <div key={item.feature} className="admin-usage-row">
                            <span>{featureName(item.feature)}</span>
                            <i><b style={{ width: `${Math.max(3, Math.round((item.seconds / (usage.features[0]?.seconds || 1)) * 100))}%` }} /></i>
                            <strong>{long(item.seconds)}</strong>
                            <small>{item.people}</small>
                          </div>
                        ))}
                      </div>
                    ) : <div className="admin-empty">Collecting the first timings.</div>}
                  </div>
                </div>
                <div className="admin-panel">
                  <div className="admin-panel-head"><h2>Most active</h2><span className="meta">7 days</span></div>
                  <div className="admin-panel-body">
                    {usage?.top?.length ? (
                      <div className="admin-people">
                        {usage.top.map((person, index) => (
                          <button key={`${person.username ?? "unknown"}-${index}`} className="admin-person"
                            onClick={() => person.user_id && void openAccount(person.user_id, person.username ?? "unknown")}>
                            <i>{initials(person.username)}</i>
                            <span>@{person.username ?? "unknown"}</span>
                            <strong>{long(person.seconds)}</strong>
                            <ChevronRight size={13} aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    ) : <div className="admin-empty">No activity yet.</div>}
                  </div>
                </div>
              </div>
            )}

            {tab === "messages" && (
              <div className="admin-panel">
                <div className="admin-toolbar">
                  <span className="admin-badge info">{number(messages?.total)} messages</span>
                  <span className="spacer" />
                  <span className="meta">{busy ? "Loading…" : "Newest first"}</span>
                </div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Time</th><th>From</th><th>Conversation</th><th>Message</th><th className="hide-sm">Type</th></tr></thead>
                    <tbody>
                      {messages?.rows.map(row => (
                        <tr key={row.id}>
                          <td className="num muted nowrap">{when(row.created_at)}</td>
                          <td className="nowrap"><span className="admin-user"><i>{initials(row.username)}</i>@{row.username}</span></td>
                          <td className="muted">
                            {row.conversation_kind === "group" ? row.conversation_title || "Group" : row.members || "Direct chat"}
                            <div className="nowrap" style={{ fontSize: 10.5, opacity: .7 }}>{row.conversation_kind}</div>
                          </td>
                          <td className={`message-cell ${row.content ? "" : "empty"}`}>{row.content || (row.has_media ? `(${row.media_kind ?? "media"} attachment)` : "(empty)")}</td>
                          <td className="hide-sm"><span className="admin-badge">{row.kind}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!busy && !messages?.rows.length && <div className="admin-empty">No messages match that search.</div>}
                  {busy && !messages && <div className="admin-empty">Loading messages…</div>}
                </div>
                {messages?.next && <div className="admin-loadmore"><button className="admin-btn" disabled={saving} onClick={() => void loadMore()}>Load older messages</button></div>}
              </div>
            )}

            {tab === "deleted" && (
              <div className="admin-panel">
                <div className="admin-toolbar">
                  <span className="admin-badge info">{number(deleted?.total)} deleted</span>
                  <span className="spacer" />
                  <span className="meta">{busy ? "Syncing" : "Newest first"}</span>
                </div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Deleted</th><th>Sender</th><th>Conversation</th><th>Message</th><th className="hide-sm">Type</th></tr></thead>
                    <tbody>
                      {deleted?.rows.map(row => (
                        <tr key={row.message_id}>
                          <td className="num muted nowrap">{when(row.deleted_at)}</td>
                          <td className="nowrap">
                            <button className="admin-link" onClick={() => void openAccount(row.user_id, row.username)}>
                              <span className="admin-user"><i>{initials(row.username)}</i>@{row.username}</span>
                            </button>
                          </td>
                          <td className="muted">
                            {row.conversation_kind === "group" ? row.conversation_title || "Group" : row.members || "Direct chat"}
                          </td>
                          <td className={`message-cell ${row.content ? "" : "empty"}`}>{row.content || (row.media_kind ? `(${row.media_kind} attachment)` : "(empty)")}</td>
                          <td className="hide-sm"><span className="admin-badge">{row.kind}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!busy && !deleted?.rows.length && <div className="admin-empty">No deleted messages.</div>}
                </div>
                {deleted?.next && <div className="admin-loadmore"><button className="admin-btn" disabled={saving} onClick={() => void loadMore()}>Load older</button></div>}
              </div>
            )}

            {tab === "calls" && (
              <div className="admin-panel">
                <div className="admin-toolbar">
                  <select aria-label="Filter calls by status" value={filter} onChange={event => setFilter(event.target.value)}>
                    <option value="">All statuses</option>
                    {["ringing", "active", "ended", "declined", "missed", "failed"].map(status => <option key={status} value={status}>{status}</option>)}
                  </select>
                  <span className="admin-badge info">{number(calls?.total)} calls</span>
                  <span className="spacer" />
                  <span className="meta">{overview ? `${overview.activeCalls} live` : ""}</span>
                </div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Started</th><th>Caller</th><th>Callee</th><th className="hide-sm">Type</th><th>Status</th><th>Duration</th></tr></thead>
                    <tbody>
                      {calls?.rows.map(row => (
                        <tr key={row.id}>
                          <td className="num muted nowrap">{when(row.started_at)}</td>
                          <td>@{row.caller ?? "deleted"}</td>
                          <td>@{row.callee ?? "deleted"}</td>
                          <td className="hide-sm"><span className="admin-badge">{row.kind}</span></td>
                          <td><span className={`admin-badge ${row.status === "ended" ? "success" : row.status === "failed" || row.status === "declined" ? "failed" : row.status === "active" || row.status === "ringing" ? "info" : "warn"}`}>{row.status}</span></td>
                          <td className="num muted">{row.answered_at ? duration(row.duration) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!busy && !calls?.rows.length && <div className="admin-empty">No calls match this filter.</div>}
                </div>
                {calls?.next && <div className="admin-loadmore"><button className="admin-btn" disabled={saving} onClick={() => void loadMore()}>Load older calls</button></div>}
              </div>
            )}

            {tab === "logins" && (
              <div className="admin-panel">
                <div className="admin-toolbar">
                  <select aria-label="Filter sign-ins" value={filter} onChange={event => setFilter(event.target.value)}>
                    <option value="">All results</option>
                    <option value="success">Successful</option>
                    <option value="failed">Failed</option>
                    <option value="blocked">Blocked (suspended)</option>
                  </select>
                  <span className="admin-badge info">{number(logins?.total)} attempts</span>
                  <span className="spacer" />
                  <span className="meta">IP, device and location are captured on every attempt.</span>
                </div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Time</th><th>Account</th><th>Result</th><th>IP</th><th>Location</th><th className="hide-sm">Device</th><th className="hide-sm">Session</th></tr></thead>
                    <tbody>
                      {logins?.rows.map(row => (
                        <tr key={row.id}>
                          <td className="num muted nowrap">{when(row.created_at)}</td>
                          <td>@{row.username ?? (row.email?.split("@")[0] ?? "unknown")}</td>
                          <td><span className={`admin-badge ${tone(row.outcome)}`}>{row.outcome}</span>{row.reason && <div className="muted" style={{ fontSize: 10.5 }}>{row.reason}</div>}</td>
                          <td className="num nowrap">{row.ip || "—"}</td>
                          <td className="muted">{where(row)}</td>
                          <td className="muted hide-sm">{row.device || "—"}<div style={{ fontSize: 10.5, opacity: .75 }}>{[row.os, row.browser].filter(Boolean).join(" · ") || "Unknown"}</div></td>
                          <td className="muted hide-sm num">{row.session_id ? row.session_id.slice(0, 8) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!busy && !logins?.rows.length && <div className="admin-empty">No sign-ins recorded yet. New attempts appear here immediately.</div>}
                </div>
                {logins?.next && <div className="admin-loadmore"><button className="admin-btn" disabled={saving} onClick={() => void loadMore()}>Load older attempts</button></div>}
              </div>
            )}

            {tab === "sessions" && (
              <div className="admin-panel">
                <div className="admin-toolbar">
                  <label className="admin-badge" style={{ gap: 7, padding: "5px 10px" }}>
                    <input type="checkbox" checked={activeOnly} onChange={event => setActiveOnly(event.target.checked)} style={{ width: 13, height: 13, padding: 0 }} />
                    Only active
                  </label>
                  <span className="admin-badge info">{number(sessions?.total)} sessions</span>
                  <span className="spacer" />
                  <span className="meta">Active means seen in the last 10 minutes.</span>
                </div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Account</th><th>Status</th><th>Started</th><th>Last seen</th><th>IP</th><th>Location</th><th className="hide-sm">Device</th></tr></thead>
                    <tbody>
                      {sessions?.rows.map(row => (
                        <tr key={row.session_id}>
                          <td><button className="admin-link" onClick={() => void openAccount(row.user_id, row.username ?? "unknown")}>@{row.username ?? "unknown"}</button></td>
                          <td><span className={`admin-badge ${row.revoked ? "failed" : row.active ? "success" : "warn"}`}>{row.revoked ? "revoked" : row.active ? "active" : "idle"}</span></td>
                          <td className="num muted nowrap">{when(row.started_at)}</td>
                          <td className="num muted nowrap">{ago(row.last_seen)}</td>
                          <td className="num nowrap">{long(row.seconds)}</td>
                          <td className="num nowrap">{row.ip || "—"}</td>
                          <td className="muted">{where(row)}</td>
                          <td className="muted hide-sm">{row.device || "—"}<div style={{ fontSize: 10.5, opacity: .75 }}>{[row.os, row.browser].filter(Boolean).join(" · ")}</div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!busy && !sessions?.rows.length && <div className="admin-empty">No sessions recorded yet.</div>}
                </div>
                {sessions?.next && <div className="admin-loadmore"><button className="admin-btn" disabled={saving} onClick={() => void loadMore()}>Load more sessions</button></div>}
              </div>
            )}

            {tab === "users" && (
              <div className="admin-panel">
                <div className="admin-toolbar">
                  <span className="admin-badge info">{number(users?.total)} accounts</span>
                  <span className="spacer" />
                  <span className="meta">{busy ? "Syncing" : "Live"}</span>
                </div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Account</th><th>Joined</th><th>Messages</th><th className="hide-sm">Calls</th><th>Last sign-in</th><th>Status</th><th>Actions</th></tr></thead>
                    <tbody>
                      {users?.rows.map(row => (
                        <tr key={row.id} className="clickable" onClick={() => void openAccount(row.id, row.username)}>
                          <td><span className="admin-user"><i>{initials(row.username)}</i>@{row.username}<span className="muted" style={{ fontSize: 10.5 }}>{row.display_name && row.display_name !== row.username ? row.display_name : ""}</span></span></td>
                          <td className="num muted nowrap">{when(row.created_at)}</td>
                          <td className="num">{number(row.messages)}</td>
                          <td className="num hide-sm">{number(row.calls)}</td>
                          <td className="muted nowrap">{ago(row.last_login)}</td>
                          <td>{row.banned ? <span className="admin-badge failed" title={row.ban_reason ?? ""}>suspended</span> : <span className="admin-badge success">active</span>}</td>
                          <td>
                            <div className="actions" onClick={event => event.stopPropagation()}>
                              <button className="admin-btn ghost" onClick={() => void openAccount(row.id, row.username)}><Timer size={13} /> Activity</button>
                              {row.banned
                                ? <button className="admin-btn good" onClick={() => { setUnbanTarget(row); setUnbanNote(""); }}><ShieldCheck size={13} /> Restore</button>
                                : <button className="admin-btn danger" onClick={() => { setBanTarget(row); setBanReason(""); setBanDays("0"); }}><UserX size={13} /> Suspend</button>}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!busy && !users?.rows.length && <div className="admin-empty">No accounts found.</div>}
                </div>
                {users && users.rows.length < users.total && <div className="admin-loadmore"><button className="admin-btn" disabled={saving} onClick={() => void loadMore()}>Load more accounts</button></div>}
              </div>
            )}

            {tab === "bans" && (
              <div className="admin-panel">
                <div className="admin-toolbar"><span className="admin-badge info">{bans?.length ?? 0} records</span><span className="spacer" /><span className="meta">{busy ? "Syncing" : "Live"}</span></div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Account</th><th>Reason</th><th>Banned</th><th className="hide-sm">Expires</th><th>Status</th><th>Appeals</th><th>Actions</th></tr></thead>
                    <tbody>
                      {bans?.map(row => (
                        <tr key={row.id}>
                          <td>@{row.username ?? "deleted account"}</td>
                          <td className="message-cell" style={{ maxWidth: 300 }}>{row.reason}</td>
                          <td className="num muted nowrap">{when(row.created_at)}</td>
                          <td className="num muted hide-sm nowrap">{row.expires_at ? when(row.expires_at) : "Indefinite"}</td>
                          <td><span className={`admin-badge ${row.active ? "failed" : "warn"}`}>{row.active ? "active" : "lifted"}</span></td>
                          <td className="num">{row.appeals}</td>
                          <td>{row.active && <button className="admin-btn good" onClick={() => { setUnbanTarget({ id: row.user_id, username: row.username ?? "account" } as AdminUserRow); setUnbanNote(""); }}><ShieldCheck size={13} /> Restore</button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!busy && !bans?.length && <div className="admin-empty">No accounts have been suspended.</div>}
                </div>
              </div>
            )}

            {tab === "appeals" && (
              <div className="admin-panel">
                <div className="admin-toolbar">
                  <select aria-label="Filter appeals" value={filter} onChange={event => setFilter(event.target.value)}>
                    <option value="">All appeals</option>
                    <option value="pending">Waiting for review</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <span className="admin-badge warn">{number(pendingAppeals)} pending</span>
                  <span className="spacer" />
                  <span className="meta">Approving a ban appeal restores the account.</span>
                </div>
                {appeals?.rows.map(row => (
                  <div className="admin-appeal" key={row.id}>
                    <div className="head">
                      <span className="admin-user"><i>{initials(row.username)}</i>@{row.username ?? "unknown"}</span>
                      <span className={`admin-badge ${row.status === "pending" ? "warn" : row.status === "approved" ? "success" : "failed"}`}>{row.status}</span>
                      {row.appeal_count > 1 && <span className="admin-badge">{row.appeal_count} appeals</span>}
                      <small>{when(row.created_at)}</small>
                    </div>
                    <blockquote>{row.message}</blockquote>
                    <div className="meta">
                      <span>Ban reason: {row.ban_reason || "not recorded"}</span>
                      <span><MapPin size={11} /> {where(row)}</span>
                      {row.ip && <span>{row.ip}</span>}
                      {row.device && <span>{row.device}</span>}
                      {row.contact && <span>Contact: {row.contact}</span>}
                    </div>
                    {row.status === "pending" ? (
                      <div className="actions">
                        <button className="admin-btn good" onClick={() => { setAppealTarget(row); setAppealNote(""); }}><Check size={13} /> Review</button>
                      </div>
                    ) : row.resolution_note ? <div className="meta">Decision: {row.resolution_note}</div> : null}
                  </div>
                ))}
                {!busy && !appeals?.rows.length && <div className="admin-empty">No appeals yet.</div>}
              </div>
            )}

            {tab === "alerts" && (
              <div className="admin-panel">
                <div className="admin-panel-head">
                  <h2>Security alerts</h2>
                  <span className="admin-badge danger">{number(unreadAlerts)} unread</span>
                  <button className="admin-btn" onClick={() => void markAlerts()} disabled={!unreadAlerts}>Mark all read</button>
                  <button className="admin-btn ghost" onClick={() => void enableDesktopAlerts()}><BellRing size={13} /> Desktop alerts</button>
                </div>
                {alerts?.rows.length ? (
                  <div className="admin-alert-list">
                    {alerts.rows.map(alert => (
                      <div key={alert.id} className={`admin-alert ${alert.read_at ? "" : "unread"}`}>
                        <div className="head">
                          <BelIcon kind={alert.kind} />
                          <strong>{alert.title}</strong>
                          <small>{when(alert.created_at)}</small>
                        </div>
                        {alert.detail && <p>{alert.detail}</p>}
                        <div className="where">
                          {alert.username && <span>@{alert.username}</span>}
                          {alert.ip && <span><Globe2 size={11} />{alert.ip}</span>}
                          <span><MapPin size={11} />{where(alert)}</span>
                          {alert.device && <span><Smartphone size={11} />{alert.device}</span>}
                          <span><Clock size={11} />{ago(alert.created_at)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : !busy ? <div className="admin-empty">No security alerts. Suspended sign-in attempts and appeals appear here.</div> : <div className="admin-empty">Loading…</div>}
              </div>
            )}

            {tab === "audit" && (
              <div className="admin-panel">
                <div className="admin-panel-head"><h2>Console access</h2><span className="meta">{consoleUsers?.length ?? 0} administrator{consoleUsers?.length === 1 ? "" : "s"}</span></div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Person</th><th>Role</th><th>Granted</th><th>Last console visit</th></tr></thead>
                    <tbody>
                      {consoleUsers?.map(user => (
                        <tr key={user.user_id}>
                          <td><strong>@{user.username ?? "unknown"}</strong></td>
                          <td><span className={`admin-badge ${user.role === "owner" ? "danger" : "info"}`}>{user.role}</span></td>
                          <td className="num muted nowrap">{when(user.created_at)}</td>
                          <td className="num muted nowrap">{user.last_seen ? ago(user.last_seen) : "never"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!busy && !consoleUsers?.length && <div className="admin-empty">No accounts have console access yet.</div>}
                </div>
              </div>
            )}

            {tab === "audit" && (
              <div className="admin-panel">
                <div className="admin-panel-head"><h2>Admin activity</h2><span className="meta">Every action is attributed</span></div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead><tr><th>Time</th><th>Action</th><th>Target</th><th>Detail</th><th className="hide-sm">IP</th></tr></thead>
                    <tbody>
                      {audit?.map(row => (
                        <tr key={row.id}>
                          <td className="num muted nowrap">{when(row.created_at)}</td>
                          <td><span className="admin-badge info">{row.action}</span></td>
                          <td>{row.target ?? "—"}</td>
                          <td className="muted message-cell">{Object.keys(row.detail ?? {}).length ? JSON.stringify(row.detail) : "—"}</td>
                          <td className="num muted hide-sm">{row.ip || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!busy && !audit?.length && <div className="admin-empty">Console actions will be listed here.</div>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {(detail || detailBusy) && (
        <div className="admin-drawer-backdrop" onClick={event => { if (event.target === event.currentTarget) { setDetail(null); setDetailName(""); } }}>
          <aside className="admin-drawer" role="dialog" aria-modal="true" aria-label={`Activity for @${detailName || "account"}`}>
            <header className="admin-drawer-head">
              <div className="who">
                <span className="admin-avatar">{initials(detail?.profile.username ?? detailName)}</span>
                <div>
                  <strong>@{detail?.profile.username ?? detailName}</strong>
                  <small>{detail?.profile.display_name || ""}</small>
                </div>
              </div>
              <button className="admin-iconbtn" aria-label="Close" onClick={() => { setDetail(null); setDetailName(""); }}><X size={16} /></button>
            </header>

            {detailBusy && !detail ? (
              <div className="admin-drawer-body"><div className="admin-skeleton" /><div className="admin-skeleton" style={{ height: 120 }} /></div>
            ) : detail ? (
              <div className="admin-drawer-body">
                <div className="drawer-chips">
                  <span className={`admin-badge ${detail.stats.live ? "success" : "warn"}`}>{detail.stats.live ? "online now" : "offline"}</span>
                  {detail.profile.banned && <span className="admin-badge failed">suspended</span>}
                  {detail.profile.is_pro && <span className="admin-badge info">pro</span>}
                  <span className="admin-badge">joined {when(detail.profile.created_at)}</span>
                </div>

                <div className="drawer-stats">
                  <div><span>App opens</span><strong>{number(detail.stats.app_opens)}</strong></div>
                  <div><span>Time in app</span><strong>{long(detail.stats.active_seconds)}</strong></div>
                  <div><span>Last active</span><strong>{ago(detail.stats.last_active)}</strong></div>
                  <div><span>First opened</span><strong>{when(detail.stats.first_seen)}</strong></div>
                  <div><span>Messages</span><strong>{number(detail.stats.messages)}</strong></div>
                  <div><span>Deleted</span><strong>{number(detail.stats.deleted)}</strong></div>
                  <div><span>Calls</span><strong>{number(detail.stats.calls)}</strong></div>
                  <div><span>Call time</span><strong>{long(detail.stats.call_seconds)}</strong></div>
                </div>

                <section className="drawer-section">
                  <h3>Feature use</h3>
                  {detail.features?.length ? (
                    <div className="admin-usage">
                      {detail.features.map(item => (
                        <div key={item.feature} className="admin-usage-row">
                          <span>{featureName(item.feature)}</span>
                          <i><b style={{ width: `${Math.max(3, Math.round((item.seconds / (detail.features[0]?.seconds || 1)) * 100))}%` }} /></i>
                          <strong>{long(item.seconds)}</strong>
                        </div>
                      ))}
                    </div>
                  ) : <p className="drawer-empty">No timings yet.</p>}
                </section>

                <section className="drawer-section">
                  <h3>Sessions</h3>
                  {detail.sessions.length ? (
                    <ul className="drawer-list">
                      {detail.sessions.map(session => (
                        <li key={session.session_id}>
                          <div className="line">
                            <strong>{when(session.started_at)}</strong>
                            <span className={`admin-badge ${session.revoked ? "failed" : session.active ? "success" : "warn"}`}>
                              {session.revoked ? "ended by admin" : session.active ? "active" : "closed"}
                            </span>
                            <em>{long(session.seconds)}</em>
                          </div>
                          <div className="sub">
                            <span>{session.device || "Device"}{session.os ? ` · ${session.os}` : ""}{session.browser ? ` · ${session.browser}` : ""}</span>
                            <span>{session.ip || "no ip"} · {where(session)}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="drawer-empty">No sessions recorded.</p>}
                </section>

                <section className="drawer-section">
                  <h3>Calls</h3>
                  {detail.calls.length ? (
                    <ul className="drawer-list">
                      {detail.calls.map(call => (
                        <li key={call.id}>
                          <div className="line">
                            <strong>{call.kind === "video" ? "Video" : "Audio"}</strong>
                            <span className={`admin-badge ${call.status === "ended" ? "success" : call.status === "failed" || call.status === "declined" ? "failed" : "info"}`}>{call.status}</span>
                            <em>{long(call.seconds)}</em>
                          </div>
                          <div className="sub"><span>@{call.caller ?? "unknown"} → @{call.callee ?? "unknown"}</span><span>{when(call.started_at)}</span></div>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="drawer-empty">No calls.</p>}
                </section>

                <section className="drawer-section">
                  <h3>Deleted messages</h3>
                  {detail.deleted.length ? (
                    <ul className="drawer-list">
                      {detail.deleted.map(message => (
                        <li key={message.message_id}>
                          <div className="line"><strong>{message.content || `(${message.kind})`}</strong><em>{when(message.deleted_at)}</em></div>
                          <div className="sub"><span>sent {when(message.created_at)}</span></div>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="drawer-empty">None deleted.</p>}
                </section>

                <section className="drawer-section">
                  <h3>Sign-ins</h3>
                  {detail.logins.length ? (
                    <ul className="drawer-list">
                      {detail.logins.map((login, index) => (
                        <li key={index}>
                          <div className="line">
                            <strong className={`admin-badge ${login.outcome === "success" ? "success" : "failed"}`}>{login.outcome}</strong>
                            <em>{when(login.created_at)}</em>
                          </div>
                          <div className="sub"><span>{login.ip || "no ip"} · {where(login)}</span><span>{[login.device, login.os, login.browser].filter(Boolean).join(" · ")}</span></div>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="drawer-empty">No sign-ins recorded.</p>}
                </section>
              </div>
            ) : null}

            {detail && (
              <footer className="admin-drawer-foot">
                <button className="admin-btn danger" disabled={detailBusy} onClick={() => void doForceLogout(detail.profile.id)}>
                  <Power size={13} /> {detailBusy ? "Ending…" : "End sessions"}
                </button>
                {detail.profile.banned
                  ? <button className="admin-btn good" onClick={() => { setUnbanTarget(rowFor(detail.profile.id, detail.profile.username, true)); setUnbanNote(""); }}>
                      <ShieldCheck size={13} /> Restore
                    </button>
                  : <button className="admin-btn" onClick={() => { setBanTarget(rowFor(detail.profile.id, detail.profile.username)); setBanReason(""); setBanDays("0"); }}>
                      <UserX size={13} /> Suspend
                    </button>}
              </footer>
            )}
          </aside>
        </div>
      )}

      {banTarget && (
        <div className="admin-modal-backdrop" onClick={event => { if (event.target === event.currentTarget) setBanTarget(null); }}>
          <div className="admin-modal" role="dialog" aria-modal="true" aria-label={`Suspend @${banTarget.username}`}>
            <header>
              <div><h2>Suspend @{banTarget.username}</h2></div>
              <button className="admin-iconbtn" aria-label="Close" onClick={() => setBanTarget(null)}><X size={15} /></button>
            </header>
            <div className="row">
              <span>Reason</span>
              <input aria-label="Reason" maxLength={500} value={banReason} onChange={event => setBanReason(event.target.value)} autoFocus />
            </div>
            <div className="row">
              <span>Duration</span>
              <select value={banDays} onChange={event => setBanDays(event.target.value)}>
                <option value="0">Indefinite</option>
                <option value="1">1 day</option>
                <option value="7">7 days</option>
                <option value="30">30 days</option>
                <option value="90">90 days</option>
              </select>
            </div>
            <div className="footer">
              <button className="admin-btn ghost" onClick={() => setBanTarget(null)}>Cancel</button>
              <button className="admin-btn danger" disabled={saving || banReason.trim().length < 3} onClick={() => void doBan()}>
                {saving ? "Suspending…" : "Suspend account"}
              </button>
            </div>
          </div>
        </div>
      )}

      {unbanTarget && (
        <div className="admin-modal-backdrop" onClick={event => { if (event.target === event.currentTarget) setUnbanTarget(null); }}>
          <div className="admin-modal" role="dialog" aria-modal="true" aria-label={`Restore @${unbanTarget.username}`}>
            <header>
              <div><h2>Restore @{unbanTarget.username}</h2></div>
              <button className="admin-iconbtn" aria-label="Close" onClick={() => setUnbanTarget(null)}><X size={15} /></button>
            </header>
            <div className="row">
              <span>Note</span>
              <input maxLength={500} value={unbanNote} onChange={event => setUnbanNote(event.target.value)} autoFocus />
            </div>
            <div className="footer">
              <button className="admin-btn ghost" onClick={() => setUnbanTarget(null)}>Cancel</button>
              <button className="admin-btn good" disabled={saving} onClick={() => void doUnban()}>{saving ? "Restoring…" : "Restore access"}</button>
            </div>
          </div>
        </div>
      )}

      {appealTarget && (
        <div className="admin-modal-backdrop" onClick={event => { if (event.target === event.currentTarget) setAppealTarget(null); }}>
          <div className="admin-modal" role="dialog" aria-modal="true" aria-label="Review appeal">
            <header>
              <div><h2>Appeal from @{appealTarget.username}</h2><small>{when(appealTarget.created_at)} · {where(appealTarget)}</small></div>
              <button className="admin-iconbtn" aria-label="Close" onClick={() => setAppealTarget(null)}><X size={15} /></button>
            </header>
            <blockquote style={{ margin: 0, padding: "11px 13px", borderLeft: "2px solid rgba(127,162,255,.5)", background: "rgba(255,255,255,.03)", borderRadius: "0 9px 9px 0", whiteSpace: "pre-wrap" }}>{appealTarget.message}</blockquote>
            <div className="row"><span>Decision note</span><input maxLength={500} value={appealNote} onChange={event => setAppealNote(event.target.value)} /></div>
            <div className="footer">
              <button className="admin-btn ghost" onClick={() => setAppealTarget(null)}>Cancel</button>
              <button className="admin-btn danger" disabled={saving} onClick={() => void doAppeal(false)}>Reject</button>
              <button className="admin-btn good" disabled={saving} onClick={() => void doAppeal(true)}>Approve & restore</button>
            </div>
          </div>
        </div>
      )}

      <div className="admin-toast" aria-live="polite">
        {toasts.map(toast => (
          <div key={toast.id}><span className={toast.tone}>{toast.tone === "ok" ? <Check size={15} /> : <ShieldAlert size={15} />}</span><span>{toast.text}</span></div>
        ))}
      </div>
    </div>
  );
}

function BelIcon({ kind }: { kind: string }) {
  if (kind === "appeal" || kind === "appeal_result") return <ShieldAlert size={13} aria-hidden="true" />;
  if (kind === "banned_login") return <CircleSlash size={13} aria-hidden="true" />;
  if (kind === "ban" || kind === "unban") return <UserX size={13} aria-hidden="true" />;
  return <BellRing size={13} aria-hidden="true" />;
}

import { SUPABASE_KEY, SUPABASE_URL } from "./config";
import { db } from "./supabase";

export type Page<T> = { rows: T[]; next: string | null; total: number };
export type AdminRole = "owner" | "admin" | "viewer";
export type AdminMe = { actor: string; role: AdminRole; expiresAt?: string };
export type AdminAccount = { id: string; username: string };
export type AdminConsoleUser = {
  user_id: string; username: string | null; role: AdminRole; created_at: string; last_seen: string | null;
};
export type AdminSessionRow = {
  session_id: string; user_id: string; username: string | null; ip: string | null; country: string | null;
  region: string | null; city: string | null; device: string | null; os: string | null; browser: string | null;
  started_at: string; last_seen: string; ended_at: string | null; revoked: boolean; active: boolean;
  seconds: number;
};
export type AdminLoginRow = {
  id: number; username: string | null; email: string | null; outcome: "success" | "failed" | "blocked";
  reason: string | null; ip: string | null; country: string | null; region: string | null; city: string | null;
  isp: string | null; device: string | null; os: string | null; browser: string | null; session_id: string | null; created_at: string;
};
export type AdminMessageRow = {
  id: string; created_at: string; content: string; kind: string; media_kind: string | null; has_media: boolean;
  user_id: string; username: string; display_name: string; conversation_id: string;
  conversation_kind: "direct" | "group"; conversation_title: string; members: string | null;
};
export type AdminDeletedRow = {
  message_id: string; conversation_id: string; user_id: string; username: string; content: string;
  kind: string; media_kind: string | null; media_url: string | null; created_at: string; deleted_at: string;
  conversation_title: string; conversation_kind: "direct" | "group"; members: string | null;
};
export type AdminUsage = {
  seconds: number;
  features: { feature: string; seconds: number; people: number }[];
  top: { user_id: string | null; username: string | null; seconds: number }[];
};
export type AdminUserDetail = {
  ok: boolean;
  profile: { id: string; username: string; display_name: string; is_pro: boolean; created_at: string; banned: boolean };
  stats: {
    app_opens: number; first_seen: string | null; last_active: string | null; active_seconds: number;
    usage_seconds: number; messages: number; deleted: number; calls: number; call_seconds: number; live: boolean;
  };
  sessions: { session_id: string; started_at: string; last_seen: string; ended_at: string | null; revoked: boolean;
    ip: string | null; country: string | null; region: string | null; city: string | null; device: string | null;
    os: string | null; browser: string | null; seconds: number; active: boolean }[];
  features: { feature: string; seconds: number; sessions: number; last_at: string }[];
  calls: { id: string; kind: string; status: string; started_at: string; ended_at: string | null; seconds: number;
    caller: string | null; callee: string | null }[];
  deleted: { message_id: string; conversation_id: string; content: string; kind: string; created_at: string; deleted_at: string }[];
  logins: { outcome: string; reason: string | null; ip: string | null; country: string | null; city: string | null;
    device: string | null; os: string | null; browser: string | null; created_at: string }[];
};
export type AdminCallRow = {
  id: string; kind: string; status: string; started_at: string; answered_at: string | null; ended_at: string | null;
  conversation_id: string; caller: string | null; caller_name: string | null; callee: string | null;
  callee_name: string | null; duration: number;
};
export type AdminUserRow = {
  id: string; username: string; display_name: string; created_at: string; is_pro: boolean; banned: boolean;
  ban_reason: string | null; banned_at: string | null; last_login: string | null; messages: number; calls: number;
};
export type AdminAppealRow = {
  id: string; ban_id: string | null; user_id: string | null; username: string | null; email: string | null;
  message: string; contact: string | null; status: "pending" | "approved" | "rejected"; created_at: string;
  resolved_at: string | null; resolution_note: string | null; ip: string | null; country: string | null;
  city: string | null; device: string | null; ban_reason: string | null; banned_at: string | null; appeal_count: number;
};
export type AdminBanRow = {
  id: string; user_id: string; username: string | null; reason: string; ip: string | null; created_by: string;
  created_at: string; expires_at: string | null; lifted_at: string | null; lifted_reason: string | null;
  active: boolean; appeals: number;
};
export type AdminAlertRow = {
  id: number; kind: string; title: string; detail: string | null; user_id: string | null; username: string | null;
  ip: string | null; country: string | null; region: string | null; city: string | null; device: string | null;
  payload: Record<string, unknown>; created_at: string; read_at: string | null;
};
export type AdminAuditRow = {
  id: number; actor: string; action: string; target: string | null; detail: Record<string, unknown>;
  ip: string | null; created_at: string;
};
export type AdminOverview = {
  users: number; messages: number; messagesToday: number; conversations: number; calls: number; callsToday: number;
  activeCalls: number; loginsToday: number; failedLogins24h: number; activeSessions: number; banned: number;
  pendingAppeals: number; unreadAlerts: number; consoles: number;
  loginsPerDay: { day: string; count: number }[];
  messagesPerDay: { day: string; count: number }[];
  countries: { country: string; count: number }[];
  alerts: AdminAlertRow[];
  recentLogins: Pick<AdminLoginRow, "id" | "username" | "outcome" | "reason" | "ip" | "country" | "city" | "device" | "os" | "browser" | "created_at">[];
};

const endpoint = SUPABASE_URL + "/functions/v1/admin-api";
const TOKEN_KEY = "bitchat-admin-token";

export class AdminAuthError extends Error {
  constructor() {
    super("Your admin session expired. Sign in again.");
  }
}

export function savedAdminToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

function saveAdminToken(token: string) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch { /* private mode */ }
}

async function call<T>(action: string, body: Record<string, unknown> = {}, token = savedAdminToken()): Promise<T> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_KEY,
      ...(token ? { "x-admin-token": token } : {}),
    },
    body: JSON.stringify({ action, ...body }),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => ({ error: "The admin console is briefly unavailable." }));
  if (response.status === 401 && action !== "login") {
    saveAdminToken("");
    throw new AdminAuthError();
  }
  if (!response.ok) throw new Error(typeof data?.error === "string" ? data.error : "The request failed.");
  return data as T;
}

function deviceName() {
  if (typeof navigator === "undefined") return "Dashboard";
  return /iPhone|iPad/i.test(navigator.userAgent) ? "iPhone / iPad" : /Android/i.test(navigator.userAgent) ? "Android" : "Desktop browser";
}

/** The signed-in BitchAt account for this browser, if any. */
export async function currentAccount(): Promise<AdminAccount | null> {
  try {
    const { data } = await db().auth.getSession();
    const user = data.session?.user;
    if (!user) return null;
    const { data: profile } = await db().from("profiles").select("username").eq("id", user.id).maybeSingle();
    const username = typeof profile?.username === "string" ? profile.username : "";
    return username ? { id: user.id, username } : null;
  } catch {
    return null;
  }
}

/** Trade a signed-in account for a console token; only allowlisted accounts succeed. */
export async function adminLoginWithAccount(): Promise<AdminMe> {
  const { data } = await db().auth.getSession();
  const accessToken = data.session?.access_token ?? "";
  if (!accessToken) throw new Error("Sign in to BitchAt first, then open the console again.");
  const result = await call<AdminMe & { token: string; hours: number }>("login", { accessToken, device: deviceName() }, "");
  saveAdminToken(result.token);
  return { actor: result.actor, role: result.role, expiresAt: result.expiresAt };
}

export async function adminLogin(password: string): Promise<AdminMe> {
  const result = await call<AdminMe & { token: string; hours: number }>("login", { password, device: deviceName() }, "");
  saveAdminToken(result.token);
  return { actor: result.actor, role: result.role, expiresAt: result.expiresAt };
}

export async function adminStatus(): Promise<AdminMe & { ok: boolean; expiresInHours: number }> {
  return call<AdminMe & { ok: boolean; expiresInHours: number }>("status");
}

export async function adminLogout() {
  try {
    await call<{ ok: boolean }>("logout");
  } finally {
    saveAdminToken("");
  }
}

export function clearAdminToken() {
  saveAdminToken("");
}

export const adminApi = {
  overview: () => call<AdminOverview>("overview"),
  messages: (input: { query?: string; user?: string; before?: string | null; limit?: number }) =>
    call<Page<AdminMessageRow>>("messages", input),
  deleted: (input: { query?: string; before?: string | null; limit?: number }) =>
    call<Page<AdminDeletedRow>>("deleted", input),
  userDetail: (userId: string) => call<AdminUserDetail>("userDetail", { userId }),
  usage: (days = 7) => call<AdminUsage>("usage", { days }),
  forceLogout: (input: { userId: string }) => call<{ ok: boolean; sessions: number }>("forceLogout", input),
  calls: (input: { query?: string; status?: string; before?: string | null; limit?: number }) =>
    call<Page<AdminCallRow>>("calls", input),
  logins: (input: { query?: string; outcome?: string; before?: string | null; limit?: number }) =>
    call<Page<AdminLoginRow>>("logins", input),
  sessions: (input: { query?: string; active?: boolean; before?: string | null; limit?: number }) =>
    call<Page<AdminSessionRow>>("sessions", input),
  users: (input: { query?: string; offset?: number; limit?: number }) =>
    call<{ rows: AdminUserRow[]; total: number }>("users", input),
  appeals: (input: { status?: string; limit?: number }) => call<{ rows: AdminAppealRow[]; pending: number }>("appeals", input),
  bans: () => call<{ rows: AdminBanRow[] }>("bans"),
  alerts: () => call<{ rows: AdminAlertRow[]; unread: number }>("alerts"),
  alertsRead: () => call<{ ok: boolean; marked: number }>("alertsRead"),
  audit: () => call<{ rows: AdminAuditRow[] }>("audit"),
  consoleUsers: () => call<{ rows: AdminConsoleUser[] }>("admins"),
  ban: (input: { userId: string; reason: string; days: number | null }) =>
    call<{ ok: boolean; authBan: boolean; warning: string }>("ban", input),
  unban: (input: { userId: string; note: string }) => call<{ ok: boolean; authUnban: boolean; warning: string }>("unban", input),
  resolveAppeal: (input: { appealId: string; approve: boolean; note: string }) =>
    call<{ ok: boolean; approved: boolean; warning?: string }>("appeal", input),
};

// Administrator API. Two ways in: a BitchAt account listed in private.admin_users,
// or the break-glass ADMIN_PASSWORD secret. Both mint a random server-side session
// token that gates every read and action. No password, user token or service key
// is ever stored in the browser beyond that opaque console token.
import { createClient } from "npm:@supabase/supabase-js@2.116.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-admin-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function adminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  const key = keys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Server configuration missing");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

async function readJson(req: Request, limit = 4096): Promise<Record<string, unknown>> {
  if (!req.body) throw new Error("Empty request");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) { await reader.cancel(); throw new Error("Request too large"); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const part of chunks) { bytes.set(part, offset); offset += part.length; }
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (!data || Array.isArray(data) || typeof data !== "object") throw new Error("Invalid request");
  return data;
}

const SESSION_HOURS = 12;

const reply = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...cors, "Content-Type": "application/json" } });
const bad = (error: string, status = 400) => reply({ error }, status);
const unauthorized = () => bad("Your admin session expired. Sign in again.", 401);

function clientIp(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const raw = req.headers.get("cf-connecting-ip") || forwarded || req.headers.get("x-real-ip") || "";
  const value = raw.replace(/^::ffff:/, "");
  return /^[0-9a-fA-F:.]{3,45}$/.test(value) ? value : "";
}

function text(value: unknown, max = 120) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function uuid(value: unknown) {
  const candidate = text(value, 40);
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(candidate) ? candidate : "";
}

async function digest(value: string) {
  const bytes = new TextEncoder().encode(value);
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

function equal(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index++) diff |= a[index] ^ b[index];
  return diff === 0;
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function tokenHash(token: string) {
  return [...await digest(token)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function authorised(req: Request) {
  const token = req.headers.get("x-admin-token") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const db = adminClient();
  const { data, error } = await db.rpc("admin_session_check", { p_token_hash: await tokenHash(token), p_ip: clientIp(req) });
  if (error || !data?.valid) return null;
  return {
    hash: await tokenHash(token), session: data.session as string,
    actor: text(data.actor, 60) || "admin", role: text(data.role, 12) || "admin",
  };
}

function before(value: unknown) {
  const candidate = text(value, 40);
  return /^\d{4}-\d{2}-\d{2}T/.test(candidate) && Number.isFinite(Date.parse(candidate)) ? candidate : null;
}

function count(value: unknown, fallback: number, max: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(1, Math.min(Math.trunc(parsed), max)) : fallback;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return bad("Method not allowed", 405);
  try {
    const body = await readJson(req, 4096);
    const action = text(body.action, 24);
    const db = adminClient();
    const ip = clientIp(req);

    if (action === "login") {
      // Account path: a signed-in BitchAt user who is on the admin allowlist.
      // The browser sends its short-lived access token; it is verified here.
      const access = text(body.accessToken, 4000);
      if (access) {
        const { data: account, error: accountError } = await db.auth.getUser(access);
        if (accountError || !account?.user) return bad("Sign in to BitchAt first.", 401);
        const identity = await db.rpc("admin_identity", { p_user: account.user.id });
        if (identity.error) return bad("Sign-in is temporarily unavailable.", 503);
        if (!identity.data?.admin) return bad("This account does not have console access.", 403);
        const token = randomToken();
        const created = await db.rpc("admin_session_create", {
          p_token_hash: await tokenHash(token), p_actor: text(identity.data.username, 60) || "admin",
          p_role: text(identity.data.role, 12) || "admin",
          p_ip: ip, p_country: text(body.country, 60) || null, p_device: text(body.device, 120) || null,
          p_ua: req.headers.get("user-agent") ?? null, p_hours: SESSION_HOURS,
        });
        if (created.error || !created.data?.id) return bad("Could not open a session.", 503);
        return reply({
          token, actor: text(identity.data.username, 60) || "admin", role: text(identity.data.role, 12) || "admin",
          expiresAt: created.data?.expires_at, hours: SESSION_HOURS,
        });
      }

      const configured = Deno.env.get("ADMIN_PASSWORD") ?? "";
      if (configured.length < 10) return bad("The admin console is not configured.", 503);
      const guard = await db.rpc("admin_login_guard", { p_bucket: "admin:" + (ip || "unknown"), p_success: false });
      if (guard.error) return bad("Sign-in is temporarily unavailable.", 503);
      if (!guard.data?.allowed) return reply({ error: "Too many attempts. Try again shortly.", retry: guard.data?.retry ?? 900 }, 429);
      const supplied = text(body.password, 200);
      const valid = supplied.length > 0 && equal(await digest(supplied), await digest(configured));
      if (!valid) return bad("That password is not correct.", 401);
      await db.rpc("admin_login_guard", { p_bucket: "admin:" + (ip || "unknown"), p_success: true });
      const token = randomToken();
      const created = await db.rpc("admin_session_create", {
        p_token_hash: await tokenHash(token), p_actor: "password", p_role: "owner",
        p_ip: ip, p_country: text(body.country, 60) || null,
        p_device: text(body.device, 120) || null, p_ua: req.headers.get("user-agent") ?? null, p_hours: SESSION_HOURS,
      });
      if (created.error || !created.data?.id) return bad("Could not open a session.", 503);
      return reply({ token, actor: "password", role: "owner", expiresAt: created.data?.expires_at, hours: SESSION_HOURS });
    }

    const auth = await authorised(req);
    if (!auth) return unauthorized();

    if (action === "status") {
      return reply({ ok: true, expiresInHours: SESSION_HOURS, actor: auth.actor, role: auth.role });
    }
    if (action === "logout") {
      await db.rpc("admin_session_revoke", { p_token_hash: auth.hash });
      return reply({ ok: true });
    }

    if (action === "admins") {
      const { data, error } = await db.rpc("admin_console_users");
      if (error) throw error;
      return reply({ rows: Array.isArray(data) ? data : [] });
    }
    if (action === "overview") {
      const { data, error } = await db.rpc("admin_overview");
      if (error) throw error;
      return reply({ ...data, consoles: (await db.rpc("admin_active_consoles")).data ?? 0 });
    }
    if (action === "messages") {
      const { data, error } = await db.rpc("admin_messages", {
        p_query: text(body.query, 120), p_user: text(body.user, 60),
        p_before: before(body.before), p_limit: count(body.limit, 30, 100),
      });
      if (error) throw error;
      return reply(data);
    }
    if (action === "calls") {
      const { data, error } = await db.rpc("admin_calls", {
        p_query: text(body.query, 120), p_status: text(body.status, 20),
        p_before: before(body.before), p_limit: count(body.limit, 30, 100),
      });
      if (error) throw error;
      return reply(data);
    }
    if (action === "logins") {
      const { data, error } = await db.rpc("admin_logins", {
        p_query: text(body.query, 120), p_outcome: text(body.outcome, 12),
        p_before: before(body.before), p_limit: count(body.limit, 40, 150),
      });
      if (error) throw error;
      return reply(data);
    }
    if (action === "sessions") {
      const { data, error } = await db.rpc("admin_sessions", {
        p_query: text(body.query, 120), p_active: body.active === true,
        p_before: before(body.before), p_limit: count(body.limit, 40, 150),
      });
      if (error) throw error;
      return reply(data);
    }
    if (action === "users") {
      const offset = Number(body.offset);
      const { data, error } = await db.rpc("admin_users", {
        p_query: text(body.query, 60),
        p_offset: Number.isFinite(offset) ? Math.max(0, Math.min(Math.trunc(offset), 100000)) : 0,
        p_limit: count(body.limit, 30, 100),
      });
      if (error) throw error;
      return reply(data);
    }
    if (action === "appeals") {
      const { data, error } = await db.rpc("admin_appeals", { p_status: text(body.status, 12), p_limit: count(body.limit, 40, 100) });
      if (error) throw error;
      return reply(data);
    }
    if (action === "bans") {
      const { data, error } = await db.rpc("admin_bans", { p_limit: count(body.limit, 50, 200) });
      if (error) throw error;
      return reply(data);
    }
    if (action === "alerts") {
      const events = await db.rpc("admin_alerts", { p_limit: count(body.limit, 60, 200) });
      if (events.error) throw events.error;
      return reply(events.data);
    }
    if (action === "alertsRead") {
      const { data, error } = await db.rpc("admin_mark_alerts_read");
      if (error) throw error;
      await db.rpc("admin_audit_write", { p_actor: auth.actor, p_action: "alerts_read", p_target: "console", p_detail: { count: data }, p_ip: ip });
      return reply({ ok: true, marked: data });
    }
    if (action === "audit") {
      const { data, error } = await db.rpc("admin_audit", { p_limit: count(body.limit, 100, 300) });
      if (error) throw error;
      return reply(data);
    }

    if (action === "deleted") {
      const { data, error } = await db.rpc("admin_deleted", {
        p_query: text(body.query, 120), p_before: before(body.before), p_limit: count(body.limit, 40, 150),
      });
      if (error) throw error;
      return reply(data);
    }
    if (action === "userDetail") {
      const target = uuid(body.userId);
      if (!target) return bad("Choose an account.");
      const { data, error } = await db.rpc("admin_user_detail", { p_user: target });
      if (error) throw error;
      if (!data?.ok) return bad("That account no longer exists.", 404);
      await db.rpc("admin_audit_write", { p_actor: auth.actor, p_action: "view_account", p_target: target, p_detail: {}, p_ip: ip });
      return reply(data);
    }
    if (action === "usage") {
      const days = count(body.days, 7, 90);
      const { data, error } = await db.rpc("admin_usage", { p_days: days });
      if (error) throw error;
      return reply(data);
    }
    if (action === "forceLogout") {
      const target = uuid(body.userId);
      if (!target) return bad("Choose an account.");
      const { data, error } = await db.rpc("admin_force_logout", { p_user: target, p_actor: auth.actor, p_ip: ip });
      if (error) throw error;
      if (!data?.ok) return bad(String(data?.error ?? "Could not end those sessions."));
      // Best effort: also drop the refresh token if the owner token is available.
      return reply({ ok: true, sessions: Number(data.sessions ?? 0) });
    }

    if (action === "ban") {
      const target = uuid(body.userId);
      const reason = text(body.reason, 500);
      const days = Number.isFinite(Number(body.days)) ? Math.max(0, Math.min(Math.trunc(Number(body.days)), 3650)) : null;
      if (!target) return bad("Choose an account to suspend.");
      if (reason.length < 3) return bad("Add a short reason for the ban.");
      const { data, error } = await db.rpc("admin_ban", { p_user: target, p_reason: reason, p_days: days, p_actor: auth.actor, p_ip: ip });
      if (error) throw error;
      if (!data?.ok) return bad(String(data?.error ?? "Could not suspend that account."));
      // GoTrue-level ban makes the suspension authoritative for new tokens too.
      const duration = days && days > 0 ? `${days * 24}h` : "876000h";
      const banned = await db.auth.admin.updateUserById(target, { ban_duration: duration });
      await db.rpc("admin_audit_write", {
        p_actor: auth.actor, p_action: "auth_ban", p_target: target,
        p_detail: { duration, ok: !banned.error }, p_ip: ip,
      });
      return reply({ ok: true, ban: data.ban, authBan: !banned.error, warning: banned.error ? "The account is blocked in the app, but the sign-in service did not confirm the ban." : "" });
    }

    if (action === "unban") {
      const target = uuid(body.userId);
      const note = text(body.note, 500);
      if (!target) return bad("Choose an account to restore.");
      const { data, error } = await db.rpc("admin_unban", { p_user: target, p_note: note, p_actor: auth.actor, p_ip: ip });
      if (error) throw error;
      if (!data?.ok) return bad(String(data?.error ?? "Could not restore that account."));
      const restored = await db.auth.admin.updateUserById(target, { ban_duration: "none" });
      await db.rpc("admin_audit_write", { p_actor: auth.actor, p_action: "auth_unban", p_target: target, p_detail: { ok: !restored.error }, p_ip: ip });
      return reply({ ok: true, authUnban: !restored.error, warning: restored.error ? "Unbanned in the app, but the sign-in service needs a retry." : "" });
    }

    if (action === "appeal") {
      const appeal = uuid(body.appealId);
      const approve = body.approve === true;
      const note = text(body.note, 500);
      if (!appeal) return bad("Choose an appeal.");
      const target = await db.rpc("admin_appeal_target", { p_appeal: appeal });
      const { data, error } = await db.rpc("admin_resolve_appeal", { p_appeal: appeal, p_approve: approve, p_note: note, p_actor: auth.actor, p_ip: ip });
      if (error) throw error;
      if (!data?.ok) return bad(String(data?.error ?? "Could not update that appeal."));
      if (approve && typeof target.data === "string") {
        const restored = await db.auth.admin.updateUserById(target.data, { ban_duration: "none" });
        if (restored.error) return reply({ ok: true, approved: true, warning: "The appeal is approved, but the sign-in service needs a retry." });
      }
      return reply({ ok: true, approved: approve });
    }

    return bad("Unknown action", 400);
  } catch (error) {
    const message = error instanceof Error && /too large|Invalid request|Empty request/.test(error.message) ? "Invalid request" : "The admin console is briefly unavailable.";
    return bad(message, 400);
  }
});

// Public access-log endpoint. Records sign-in attempts, device/location and
// live sessions, then reports whether an account is suspended. No message
// content is read here; privileged reads live in admin-api.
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

function publishableRequest(req: Request): boolean {
  const supplied = req.headers.get("apikey");
  if (!supplied) return false;
  const keys: Record<string, string> = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
  return Object.values(keys).includes(supplied) || supplied === Deno.env.get("SUPABASE_ANON_KEY");
}


const GEO_TIMEOUT = 2500;

function clientIp(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const raw = req.headers.get("cf-connecting-ip") || forwarded || req.headers.get("x-real-ip") || "";
  const value = raw.replace(/^::ffff:/, "");
  return /^[0-9a-fA-F:.]{3,45}$/.test(value) ? value : "";
}

function device(req: Request) {
  const ua = (req.headers.get("user-agent") || "").slice(0, 400);
  const os = /iPhone|iPad|iPod/i.test(ua) ? "iOS"
    : /Android/i.test(ua) ? "Android"
    : /Windows/i.test(ua) ? "Windows"
    : /Mac OS X|Macintosh/i.test(ua) ? "macOS"
    : /CrOS/i.test(ua) ? "ChromeOS"
    : /Linux/i.test(ua) ? "Linux" : "Unknown";
  const browser = /EdgA?\/|Edg\//i.test(ua) ? "Edge"
    : /OPR\/|Opera/i.test(ua) ? "Opera"
    : /CriOS|Chrome\//i.test(ua) ? "Chrome"
    : /FxiOS|Firefox\//i.test(ua) ? "Firefox"
    : /Safari\//i.test(ua) ? "Safari" : "Unknown";
  const mobile = /iPhone|Android.*Mobile|Windows Phone/i.test(ua);
  const tablet = /iPad|Android(?!.*Mobile)|Tablet/i.test(ua);
  const deviceName = /iPhone/i.test(ua) ? "iPhone"
    : /iPad/i.test(ua) ? "iPad"
    : /Android/i.test(ua) ? "Android device"
    : /Macintosh/i.test(ua) ? "Mac"
    : /Windows/i.test(ua) ? "Windows PC"
    : /Linux/i.test(ua) ? "Linux PC" : "Unknown device";
  return { device: `${deviceName}${tablet ? " (tablet)" : mobile ? " (phone)" : " (desktop)"}`, os, browser, userAgent: ua };
}

async function lookupGeo(ip: string, req: Request) {
  const headerCountry = req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country") || "";
  if (!ip || /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd)/.test(ip)) {
    return { country: "Local network", country_code: "", region: "", city: "", isp: "", latitude: "", longitude: "" };
  }
  const db = adminClient();
  let cached: Record<string, string> | null = null;
  try {
    const hit = await db.rpc("access_geo_cache", { p_ip: ip });
    if (hit.data) cached = hit.data as Record<string, string>;
  } catch { /* a missing cache is never fatal */ }
  if (cached && cached.ip) {
    return {
      country: cached.country ?? (headerCountry ? headerCountry : "Unknown"),
      country_code: cached.country_code ?? "", region: cached.region ?? "", city: cached.city ?? "",
      isp: cached.isp ?? "", latitude: cached.latitude ?? "", longitude: cached.longitude ?? "",
    };
  }
  try {
    const response = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, {
      headers: { "User-Agent": "BitchAt access log" }, signal: AbortSignal.timeout(GEO_TIMEOUT),
    });
    if (response.ok) {
      const data = await response.json();
      const geo = {
        country: String(data.country_name || headerCountry || "Unknown").slice(0, 80),
        country_code: String(data.country_code || "").slice(0, 4),
        region: String(data.region || "").slice(0, 80),
        city: String(data.city || "").slice(0, 80),
        isp: String(data.org || "").slice(0, 120),
        latitude: Number.isFinite(data.latitude) ? String(data.latitude).slice(0, 20) : "",
        longitude: Number.isFinite(data.longitude) ? String(data.longitude).slice(0, 20) : "",
      };
      if (!data.error) {
        try { await db.rpc("access_geo_save", { p_ip: ip, p_geo: geo }); } catch { /* best effort */ }
      }
      return geo;
    }
  } catch { /* best effort: the IP is still recorded */ }
  return { country: headerCountry || "Unknown", country_code: headerCountry.slice(0, 4), region: "", city: "", isp: "", latitude: "", longitude: "" };
}

function clean(value: unknown, max = 120) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-admin-token", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!publishableRequest(req)) return json({ error: "Unauthorized" }, 401);
  try {
    const body = await readJson(req, 6144);
    const action = clean(body.action, 20);
    const ip = clientIp(req);
    const db = adminClient();
    const info = device(req);
    const sessionId = clean(body.sessionId, 80);

    if (action === "check") {
      const { data, error } = await db.rpc("access_ban_status", { p_username: clean(body.username, 40) });
      if (error) throw error;
      return json(data ?? { banned: false });
    }

    if (action === "attempt") {
      const geo = await lookupGeo(ip, req);
      const outcome = ["success", "failed"].includes(clean(body.outcome, 10)) ? clean(body.outcome, 10) : "failed";
      const { data, error } = await db.rpc("access_login_attempt", {
        p_email: clean(body.email, 160), p_username: clean(body.username, 40), p_outcome: outcome,
        p_reason: clean(body.reason, 240), p_ip: ip, p_geo: geo, p_device: info, p_session: sessionId,
      });
      if (error) throw error;
      return json(data ?? { banned: false });
    }

    if (action === "session") {
      const geo = await lookupGeo(ip, req);
      const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1] ?? "";
      const { data: { user }, error } = await db.auth.getUser(token);
      if (error || !user) return json({ error: "Unauthorized" }, 401);
      const { data: profile } = await db.from("profiles").select("username").eq("id", user.id).single();
      const { data, error: rpcError } = await db.rpc("access_session", {
        p_user: user.id, p_username: profile?.username ?? null, p_session: sessionId,
        p_ip: ip, p_geo: geo, p_device: info,
      });
      if (rpcError) throw rpcError;
      return json(data ?? { banned: false });
    }

    if (action === "usage") {
      const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1] ?? "";
      const { data: { user }, error } = await db.auth.getUser(token);
      if (error || !user) return json({ error: "Unauthorized" }, 401);
      const features = body.features && typeof body.features === "object" && !Array.isArray(body.features)
        ? body.features as Record<string, unknown> : {};
      const { error: rpcError } = await db.rpc("access_usage", {
        p_user: user.id, p_session: sessionId, p_features: features,
      });
      if (rpcError) throw rpcError;
      return json({ ok: true });
    }

    if (action === "appeal") {
      const geo = await lookupGeo(ip, req);
      const { data, error } = await db.rpc("access_appeal", {
        p_username: clean(body.username, 40), p_email: clean(body.email, 160),
        p_message: clean(body.message, 2000), p_contact: clean(body.contact, 160),
        p_ip: ip, p_geo: geo, p_device: info,
      });
      if (error) throw error;
      return json(data ?? { ok: false, error: "Please try again." });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    const message = error instanceof Error && /too large|Invalid request|Empty request/.test(error.message) ? "Invalid request" : "Access log unavailable";
    return json({ error: message }, 400);
  }
});

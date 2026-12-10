import { SUPABASE_KEY, SUPABASE_URL } from "./config";

export type BanDetails = {
  id?: string;
  reason?: string;
  created_at?: string;
  expires_at?: string | null;
};

export type BanState = {
  banned: boolean;
  loggedOut?: boolean;
  userId?: string;
  ban?: BanDetails;
  appealPending?: boolean;
};

const endpoint = SUPABASE_URL + "/functions/v1/access-log";

function headers(token?: string) {
  return {
    "Content-Type": "application/json",
    apikey: SUPABASE_KEY,
    ...(token ? { Authorization: "Bearer " + token } : {}),
  };
}

/** One id per browser session so the console can group a real visit. */
export function visitId() {
  try {
    const saved = sessionStorage.getItem("bitchat-visit");
    if (saved && /^[a-zA-Z0-9-]{8,64}$/.test(saved)) return saved;
    const next = crypto.randomUUID();
    sessionStorage.setItem("bitchat-visit", next);
    return next;
  } catch {
    return crypto.randomUUID();
  }
}

async function call<T>(body: Record<string, unknown>, token?: string): Promise<T | null> {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: headers(token),
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function checkBan(username: string) {
  return call<BanState>({ action: "check", username });
}

export function recordLoginAttempt(input: {
  username: string;
  email: string;
  outcome: "success" | "failed";
  reason?: string;
}) {
  return call<BanState>({
    action: "attempt",
    username: input.username,
    email: input.email,
    outcome: input.outcome,
    reason: input.reason ?? "",
    sessionId: visitId(),
  });
}

export function heartbeatSession(token: string) {
  return call<BanState>({ action: "session", sessionId: visitId() }, token);
}

export function sendBanAppeal(input: { username: string; email: string; message: string; contact?: string }) {
  return call<{ ok: boolean; pending?: boolean; error?: string }>({
    action: "appeal",
    username: input.username,
    email: input.email,
    message: input.message,
    contact: input.contact ?? "",
  });
}

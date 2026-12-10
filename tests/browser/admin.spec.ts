import { test, expect } from "@playwright/test";

const token = "a".repeat(64);
const user = { id: "11111111-1111-4111-8111-111111111111", username: "alex", display_name: "Alex", created_at: new Date(Date.now() - 86400000).toISOString(), is_pro: false, banned: false, ban_reason: null, banned_at: null, last_login: new Date(Date.now() - 3600000).toISOString(), messages: 42, calls: 3 };
const overview = {
  users: 16, messages: 7900, messagesToday: 6, conversations: 19, calls: 100, callsToday: 2, activeCalls: 1,
  loginsToday: 9, failedLogins24h: 2, activeSessions: 2, banned: 1, pendingAppeals: 1, unreadAlerts: 2, consoles: 1,
  loginsPerDay: Array.from({ length: 14 }, (_, index) => ({ day: `2026-11-${String(index + 1).padStart(2, "0")}`, count: index })),
  messagesPerDay: Array.from({ length: 14 }, (_, index) => ({ day: `2026-11-${String(index + 1).padStart(2, "0")}`, count: index * 4 })),
  countries: [{ country: "India", count: 6 }],
  alerts: [{ id: 1, kind: "banned_login", title: "Suspended account tried to sign in", detail: "A suspended account attempted to log in.", username: "alex", ip: "203.0.113.9", country: "India", region: "Delhi", city: "Delhi", device: "iPhone (phone)", created_at: new Date().toISOString(), read_at: null }],
  recentLogins: [{ id: 1, username: "alex", outcome: "failed", reason: "Wrong password", ip: "203.0.113.9", country: "India", city: "Delhi", device: "iPhone (phone)", os: "iOS", browser: "Safari", created_at: new Date().toISOString() }],
};

test("admin console requires the password and manages bans and appeals", async ({ page }, testInfo) => {
  const calls: { action: string; body: Record<string, unknown> }[] = [];
  await page.route("**/functions/v1/admin-api", async route => {
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
    calls.push({ action: String(body.action), body });
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
    if (body.action === "login") {
      if (body.password !== "correct-horse-battery") return send({ error: "That password is not correct." }, 401);
      return send({ token, expiresAt: new Date(Date.now() + 43200000).toISOString(), hours: 12 });
    }
    if (route.request().headers()["x-admin-token"] !== token) return send({ error: "expired" }, 401);
    if (body.action === "overview") return send(overview);
    if (body.action === "messages") return send({ rows: [{ id: "m1", created_at: new Date().toISOString(), content: "Hey there", kind: "message", media_kind: null, has_media: false, user_id: user.id, username: "alex", display_name: "Alex", conversation_id: "c1", conversation_kind: "direct", conversation_title: "", members: "sam, alex" }], next: null, total: 1 });
    if (body.action === "users") return send({ rows: [user], total: 1 });
    if (body.action === "ban") return send({ ok: true, authBan: true, warning: "" });
    if (body.action === "unban") return send({ ok: true, authUnban: true, warning: "" });
    if (body.action === "appeals") return send({ rows: [{ id: "22222222-2222-4222-8222-222222222222", ban_id: "b1", user_id: user.id, username: "alex", email: "alex@chat.local", message: "Please unban me, I did not mean to spam.", contact: "@alex", status: "pending", created_at: new Date().toISOString(), resolved_at: null, resolution_note: null, ip: "203.0.113.9", country: "India", city: "Delhi", device: "iPhone (phone)", ban_reason: "Spam", banned_at: new Date().toISOString(), appeal_count: 1 }], pending: 1 });
    if (body.action === "appeal") return send({ ok: true, approved: true });
    if (body.action === "alerts") return send({ rows: overview.alerts, unread: 2 });
    if (body.action === "bans") return send({ rows: [] });
    if (body.action === "audit") return send({ rows: [] });
    if (body.action === "status") return send({ ok: true, expiresInHours: 12 });
    return send({ rows: [], next: null, total: 0, pending: 0 });
  });

  await page.goto("/admin/");
  await expect(page.getByRole("heading", { name: "Administrator sign-in" })).toBeVisible();
  await page.getByLabel("Admin password").fill("wrong-password");
  await page.getByRole("button", { name: "Open console" }).click();
  await expect(page.locator("p.admin-error")).toContainText("not correct");

  await page.getByLabel("Admin password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Open console" }).click();
  await expect(page.getByRole("heading", { name: "Operations overview" })).toBeVisible();
  await expect(page.getByText("7,900").first()).toBeVisible();
  await expect(page.getByText("Suspended account tried to sign in").first()).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("admin-overview.png") });

  await page.getByRole("button", { name: "Messages", exact: true }).click();
  await expect(page.getByText("Hey there")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("admin-messages.png") });

  await page.getByRole("button", { name: "Accounts", exact: true }).click();
  await page.getByRole("button", { name: "Suspend" }).first().click();
  await expect(page.getByRole("dialog", { name: "Suspend @alex" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("admin-ban.png") });
  await page.getByPlaceholder("Spam, harassment, policy violation…").fill("Harassment");
  await page.getByRole("button", { name: "Suspend account" }).click();
  await expect(page.getByText("@alex suspended")).toBeVisible();
  expect(calls.some(call => call.action === "ban" && call.body.reason === "Harassment")).toBe(true);

  await page.getByRole("button", { name: "Appeals", exact: true }).click();
  await expect(page.getByText("Please unban me, I did not mean to spam.")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("admin-appeals.png") });
  await page.getByRole("button", { name: "Review" }).click();
  await page.getByRole("button", { name: "Approve & restore" }).click();
  await expect(page.getByText("Appeal approved for @alex")).toBeVisible();
  expect(calls.some(call => call.action === "appeal" && call.body.approve === true)).toBe(true);
});

test("an allowlisted account opens the console without the password", async ({ page }, testInfo) => {
  const calls: { action: string; body: Record<string, unknown> }[] = [];
  await page.addInitScript(({ id }) => {
    const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = btoa(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600, role: "authenticated", aud: "authenticated" }));
    localStorage.setItem("sb-llweydgvtpwgnslvgnqm-auth-token", JSON.stringify({ access_token: header + "." + payload + ".test", refresh_token: "test", expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: "bearer", user: { id, aud: "authenticated", role: "authenticated", email: "soeren@chat.local", app_metadata: {}, user_metadata: {} } }));
  }, { id: "33333333-3333-4333-8333-333333333333" });

  await page.route("**/rest/v1/profiles**", async route => {
    const accept = route.request().headers()["accept"] ?? "";
    const row = { username: "soeren" };
    const body = accept.includes("pgrst.object") ? row : [row];
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  await page.route("**/functions/v1/admin-api", async route => {
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
    calls.push({ action: String(body.action), body });
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
    if (body.action === "login") {
      if (typeof body.accessToken !== "string" || !body.accessToken) return send({ error: "Sign in to BitchAt first." }, 401);
      if (body.password) return send({ error: "Password must not be sent for account sign-in." }, 400);
      return send({ token, actor: "soeren", role: "owner", expiresAt: new Date(Date.now() + 43200000).toISOString(), hours: 12 });
    }
    if (route.request().headers()["x-admin-token"] !== token) return send({ error: "expired" }, 401);
    if (body.action === "overview") return send(overview);
    if (body.action === "audit") return send({ rows: [{ id: 1, actor: "soeren", action: "admin_login", target: "console", detail: {}, ip: "203.0.113.9", created_at: new Date().toISOString() }] });
    if (body.action === "admins") return send({ rows: [{ user_id: "33333333-3333-4333-8333-333333333333", username: "soeren", role: "owner", created_at: new Date().toISOString(), last_seen: new Date().toISOString() }] });
    if (body.action === "alerts") return send({ rows: [], unread: 0 });
    return send({ rows: [], next: null, total: 0, pending: 0 });
  });

  await page.goto("/admin/");
  await expect(page.getByRole("heading", { name: "Operations overview" })).toBeVisible();
  await expect(page.locator(".admin-who .admin-avatar")).toHaveText("SO");
  if (testInfo.project.name === "desktop") {
    await expect(page.locator(".admin-who strong")).toHaveText("@soeren");
    await expect(page.locator(".admin-who small")).toHaveText("owner");
  }
  const login = calls.find(call => call.action === "login");
  expect(login?.body.accessToken).toBeTruthy();
  expect(login?.body.password).toBeUndefined();
  await page.screenshot({ path: testInfo.outputPath("admin-account-login.png") });

  await page.getByRole("button", { name: "Admin log" }).click();
  await expect(page.getByRole("heading", { name: "Console access" })).toBeVisible();
  await expect(page.locator(".admin-table .admin-badge").first()).toHaveText("owner");
  await expect(page.locator(".admin-table").getByText("@soeren")).toBeVisible();
});

test("a signed-in account without console access is told why", async ({ page }, testInfo) => {
  await page.addInitScript(({ id }) => {
    const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = btoa(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600, role: "authenticated", aud: "authenticated" }));
    localStorage.setItem("sb-llweydgvtpwgnslvgnqm-auth-token", JSON.stringify({ access_token: header + "." + payload + ".test", refresh_token: "test", expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: "bearer", user: { id, aud: "authenticated", role: "authenticated", email: "alex@chat.local", app_metadata: {}, user_metadata: {} } }));
  }, { id: "11111111-1111-4111-8111-111111111111" });
  await page.route("**/rest/v1/profiles**", async route => {
    const accept = route.request().headers()["accept"] ?? "";
    const row = { username: "alex" };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(accept.includes("pgrst.object") ? row : [row]) });
  });
  await page.route("**/functions/v1/admin-api", async route => {
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
    if (body.action === "login") return route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: "This account does not have console access." }) });
    return route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "expired" }) });
  });

  await page.goto("/admin/");
  await expect(page.getByRole("heading", { name: "Administrator sign-in" })).toBeVisible();
  await expect(page.getByText("This account does not have console access.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue as @alex" })).toBeVisible();
  await expect(page.getByLabel("Console password")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("admin-account-denied.png") });
});

test("a banned account sees the appeal screen instead of the app", async ({ page }, testInfo) => {
  const profile = { id: "11111111-1111-4111-8111-111111111111", username: "alex", display_name: "Alex", avatar_url: null, mood: null, is_pro: false };
  await page.addInitScript(({ id }) => {
    const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = btoa(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600, role: "authenticated", aud: "authenticated" }));
    localStorage.setItem("sb-llweydgvtpwgnslvgnqm-auth-token", JSON.stringify({ access_token: header + "." + payload + ".test", refresh_token: "test", expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: "bearer", user: { id, aud: "authenticated", role: "authenticated", email: "alex@chat.local", app_metadata: {}, user_metadata: {} } }));
  }, { id: profile.id });
  let appealSent = false;
  await page.route("**/rest/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const body = path.endsWith("/profiles") ? profile : path.endsWith("/rpc/inbox_page") ? [] : null;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  await page.route("**/functions/v1/access-log", async route => {
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
    if (body.action === "appeal") { appealSent = true; return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, pending: true }) }); }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ banned: true, userId: profile.id, appealPending: false, ban: { id: "b1", reason: "Harassment", created_at: new Date().toISOString(), expires_at: null } }) });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "This account is paused" })).toBeVisible();
  await expect(page.getByText("Harassment")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("ban-gate.png") });
  await page.getByPlaceholder("I think this was a mistake because…").fill("I am sorry, it will not happen again.");
  await page.getByRole("button", { name: "Send appeal" }).click();
  await expect(page.getByText("Appeal received")).toBeVisible();
  expect(appealSent).toBe(true);
});

import { test, expect } from "@playwright/test";
test("Together signs in with a styled form and loads local art", async ({
  page,
}) => {
  const failed: string[] = [];
  page.on("response", (r) => {
    if (
      r.request().resourceType() === "stylesheet" &&
      (!r.ok() || !r.headers()["content-type"]?.includes("text/css"))
    )
      failed.push(r.url());
  });
  await page.goto("/together/");
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await expect(page.locator(".du-welcome")).toHaveCSS("display", /grid|flex/);
  await expect(page.locator(".du-main")).toHaveCSS("border-radius", "17px");
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Make it yours" }),
  ).toBeVisible();
  expect(failed).toEqual([]);
});
test("Together paired member can chat, use the board, play, care and lock", async ({
  page,
}) => {
  // Test fixtures stay inside this browser session. No real login or chat data.
  const uid = "00000000-0000-4000-8000-000000000001",
    peer = "00000000-0000-4000-8000-000000000002";
  const state = {
    id: "mock-space",
    rev: 1,
    seat: 1,
    pace: 0,
    total: 0,
    today: 0,
    coins: 20,
    xp: 0,
    gear: [],
    wear: "",
    pet: "Mochi",
    game: "",
    turn: 1,
    winner: 0,
    board: ".".repeat(16),
    stars: 15,
    notes: [] as object[],
    messages: [] as object[],
    members: [
      { id: uid, seat: 1, name: "A", wins: 0 },
      { id: peer, seat: 2, name: "B", wins: 0 },
    ],
  };
  await page.route("**/functions/v1/**", (r) =>
    r.fulfill({ json: { banned: false } }),
  );
  await page.route("**/auth/v1/token**", (r) =>
    r.fulfill({
      json: {
        access_token: "fixture",
        refresh_token: "test",
        token_type: "bearer",
        expires_in: 3600,
        user: { id: uid, app_metadata: {}, user_metadata: {} },
      },
    }),
  );
  await page.route("**/rest/v1/rpc/together", (r) => {
    const { op, p } = r.request().postDataJSON();
    if (op === "send")
      state.messages.push({
        id: p.id,
        sender_id: uid,
        body: p.body,
        created_at: new Date().toISOString(),
        reactions: [],
      });
    if (op === "note")
      state.notes.push({
        id: "test",
        author_id: uid,
        body: p.body,
        color: p.n,
      });
    if (op === "start") state.game = p.item;
    if (op === "care") state.xp += 5;
    state.rev++;
    return r.fulfill({ json: state });
  });
  await page.goto("/together/");
  await page.getByLabel("Username").fill("testuser");
  await page.getByLabel("Password", { exact: true }).fill("only-a-fixture");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Message", { exact: true }).fill("Hello there");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Hello there")).toBeVisible();
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await page.getByLabel("Write a note").fill("Our list");
  await page.getByText("Add note").click();
  await expect(page.getByText("Our list", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Games", exact: true }).click();
  await page.getByText("Starline").click();
  await expect(page.getByLabel("Tile 1", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Pet", exact: true }).click();
  await page.getByText("Feed", { exact: true }).click();
  await expect(page.getByText("5 XP", { exact: true })).toBeVisible();
  await page.getByLabel("Lock space").click();
  await expect(page.getByText("Space locked")).toBeVisible();
  await page.getByText("Resume").click();
  await expect(page.getByText("Hello there")).toBeVisible();
});

// realtime-notify-kit: live notifications in every tab, the bell, toasts and read state.
import { expect, test } from "@playwright/test";
import { signIn, signUp, turnOnTwoFactor, watchConsole } from "./helpers.js";

const bell = (page) => page.getByRole("button", { name: /^Notifications, \d+ unread$/ });
const unread = (page) => page.getByTestId("unread-count");
const live = (page) => expect(page.getByTestId("connection")).toHaveText("Live");
const sendTest = (page) => page.getByRole("button", { name: "Send a test notification" }).click();

let checkConsole;
test.beforeEach(({ page }) => {
  checkConsole = watchConsole(page);
});
test.afterEach(() => checkConsole());

test("a test notification arrives live: toast, bell count and list", async ({ page }) => {
  await signUp(page, "/notifications");
  await live(page);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 0 unread");
  await sendTest(page);
  await expect(page.getByTestId("toast")).toContainText("Test notification");
  await expect(unread(page)).toHaveText("1");
  await expect(page.getByRole("list", { name: "Notifications" }).locator("li")).toHaveCount(1);
});

test("every open tab gets it, and reading it in one tab updates the other", async ({ page, context }) => {
  await signUp(page, "/notifications");
  const second = await context.newPage();
  await second.goto("/billing");
  await live(page);
  await expect(bell(second)).toBeVisible();

  await sendTest(page);
  await expect(unread(page)).toHaveText("1");
  await expect(unread(second)).toHaveText("1");

  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(unread(page)).toHaveCount(0);
  await expect(unread(second)).toHaveCount(0);
});

test("the bell lists the latest, and marks one read", async ({ page }) => {
  await signUp(page, "/notifications");
  await live(page);
  await sendTest(page);
  await sendTest(page);
  await expect(unread(page)).toHaveText("2");
  await bell(page).click();
  const first = page.locator("header li button").first();
  await expect(first).toContainText("Test notification");
  await first.click();
  await expect(unread(page)).toHaveText("1");
  await page.keyboard.press("Escape");
  await expect(page.locator("header li")).toHaveCount(0);
});

test("billing events notify, and notifications wait for you while you're away", async ({ page, context }) => {
  await signUp(page, "/billing");
  await page.getByRole("button", { name: "Subscribe", exact: true }).click();
  await expect(page.locator("[role=status] tbody tr")).toHaveCount(2);

  // Close every tab, then come back: the notifications are there.
  const back = await context.newPage();
  await page.close();
  await back.goto("/notifications");
  await live(back);
  const titles = await back.getByRole("list", { name: "Notifications" }).locator("li span.font-medium").allTextContents();
  expect(titles).toEqual(["Payment received", "You're subscribed to Playground Pro"]);
  await expect(unread(back)).toHaveText("2");
});

test("2FA changes notify; the tab reconnects with its fresh session", async ({ page }) => {
  await signUp(page, "/notifications");
  await live(page);
  await turnOnTwoFactor(page);
  await page.goto("/notifications");
  await live(page);
  await expect(page.getByRole("list", { name: "Notifications" }).locator("li").first()).toContainText(
    "Two-factor authentication is on",
  );
  // Still connected after the session change: a new notification arrives live.
  await sendTest(page);
  await expect(page.getByTestId("toast")).toContainText("Test notification");
});

test("signing in with a backup code notifies, with how many are left", async ({ page, browser }) => {
  const account = await signUp(page, "/security");
  const { backupCodes } = await turnOnTwoFactor(page);
  const other = await browser.newContext();
  const elsewhere = await other.newPage();
  await signIn(elsewhere, account, "/notifications");
  await elsewhere.getByLabel("Code").fill(backupCodes[0]);
  await elsewhere.getByRole("button", { name: "Verify" }).click();
  await expect(elsewhere).toHaveURL(/\/notifications$/);
  await expect(elsewhere.getByRole("list", { name: "Notifications" }).locator("li").first()).toContainText(
    "Signed in with a backup code9 backup codes left.",
  );
  await other.close();
});

test("signed-out pages have no bell and open no socket", async ({ page }) => {
  const sockets = [];
  page.on("websocket", (ws) => sockets.push(ws.url()));
  await page.goto("/customers");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Notifications,/ })).toHaveCount(0);
  expect(sockets).toEqual([]);
});

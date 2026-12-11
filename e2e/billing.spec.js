// stripe-webhook-kit: accounts, and a subscription driven only by signed webhook events.
import { expect, test } from "@playwright/test";
import { signUp, watchConsole } from "./helpers.js";

const plan = (page) => page.locator("section span.rounded-full").first();
const results = async (page) =>
  (await page.locator("[role=status] tbody tr td:last-child").allTextContents()).map((t) => t.trim());
const payments = (page) => page.locator("h2:has-text('Payments') + ul li");

async function simulate(page, label, deliveries) {
  await page.getByRole("button", { name: label, exact: true }).click();
  await expect(page.locator("[role=status] tbody tr")).toHaveCount(deliveries);
  await page.waitForLoadState("networkidle");
}

let checkConsole;
test.beforeEach(({ page }) => {
  checkConsole = watchConsole(page);
});
test.afterEach(() => checkConsole());

test("signed out, Billing asks to sign in first", async ({ page }) => {
  await page.goto("/billing");
  await expect(page).toHaveURL(/\/login\?next=%2Fbilling/);
});

test("a wrong password shows an error; the demo account signs in", async ({ page, context }) => {
  await page.goto("/login?next=%2Fbilling");
  await page.getByLabel("Email").fill("demo@playground.test");
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("form [role=alert]")).toHaveText("Wrong email or password");

  await page.getByLabel("Password").fill("playground-demo");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/billing$/);
  const session = (await context.cookies()).find((c) => c.name === "playground_session");
  expect(session?.httpOnly).toBe(true);
});

test("a crafted ?next= link can't send people to another site", async ({ page }) => {
  await page.goto(`/login?next=${encodeURIComponent("//evil.example/steal")}`);
  await page.getByLabel("Email").fill("demo@playground.test");
  await page.getByLabel("Password").fill("playground-demo");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/billing$/);
});

test("the subscription's life cycle, through the webhook simulator", async ({ page }) => {
  await signUp(page, "/billing");
  await expect(plan(page)).toHaveText("No subscription");
  await expect(page.getByRole("button", { name: /Subscribe with Stripe/ })).toBeDisabled();

  await simulate(page, "Subscribe", 2);
  expect(await results(page)).toEqual(["processed", "processed"]);
  await expect(plan(page)).toHaveText("Active");
  await expect(payments(page)).toHaveCount(1);

  await simulate(page, "Payment fails", 1);
  await expect(plan(page)).toHaveText("Past due");

  await simulate(page, "Cancel", 1);
  await expect(plan(page)).toHaveText("Canceled");
});

test("a duplicate delivery is skipped, and 10 simultaneous ones are processed once", async ({ page }) => {
  // Payments only count for a known customer, so subscribe first (its first payment: 1).
  await signUp(page, "/billing");
  await simulate(page, "Subscribe", 2);
  await expect(payments(page)).toHaveCount(1);

  await simulate(page, "Duplicate delivery", 2);
  expect(await results(page)).toEqual(["processed", "skipped: already processed"]);
  await expect(payments(page)).toHaveCount(2);

  await simulate(page, "10 at once", 10);
  const outcomes = await results(page);
  expect(outcomes.filter((r) => r === "processed")).toHaveLength(1);
  expect(outcomes.every((r) => r === "processed" || r.startsWith("skipped") || r.startsWith("busy"))).toBe(true);
  await expect(payments(page)).toHaveCount(3);
  for (const badge of await page.locator("h2:has-text('Webhook events') ~ ul li span.font-mono").allTextContents()) {
    expect(badge).toBe("processed once");
  }
});

import { expect } from "@playwright/test";
import { generateTotp } from "two-factor-kit";

let counter = 0;

/** Creates a new account through the sign-up page, and returns its details. */
export async function signUp(page, next = "/billing") {
  const account = { name: "E2E Person", email: `e2e${Date.now()}${++counter}@example.com`, password: "a long password" };
  await page.goto(`/signup?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Name").fill(account.name);
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(new RegExp(`${next}$`));
  return account;
}

/** Signs in with email and password (the first step, when 2FA is on). */
export async function signIn(page, account, next = "/security") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function signOut(page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
}

/**
 * Plays an authenticator app. Codes work once, so each code comes from a newer 30-second
 * period than the last one used; the server accepts one period either side of now.
 */
export class AuthenticatorApp {
  constructor(key) {
    this.secret = key.replace(/\s/g, "");
    this.lastStep = -1;
  }

  async code() {
    for (;;) {
      const current = Math.floor(Date.now() / 30_000);
      const step = Math.max(current - 1, this.lastStep + 1);
      if (step <= current + 1) {
        this.lastStep = step;
        return generateTotp(this.secret, { now: step * 30_000 + 1_000 });
      }
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
  }
}

/** Turns 2FA on from the Security page; returns the app and the backup codes. */
export async function turnOnTwoFactor(page) {
  await page.goto("/security");
  await page.getByRole("button", { name: "Turn on two-factor authentication" }).click();
  const app = new AuthenticatorApp(await page.getByTestId("setup-key").textContent());
  await page.getByLabel("Code from the app").fill(await app.code());
  await page.getByRole("button", { name: "Turn on" }).click();
  const list = page.getByRole("list", { name: "Backup codes" });
  await expect(list).toBeVisible();
  const backupCodes = (await list.locator("li").allTextContents()).map((c) => c.trim());
  await page.getByRole("button", { name: "I've saved them" }).click();
  await expect(page.getByTestId("backup-codes-left")).toBeVisible();
  return { app, backupCodes };
}

/** Fails the test on browser console errors and warnings. */
export function watchConsole(page) {
  const problems = [];
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && problems.push(`${m.type()}: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  return () => expect(problems, "browser console errors").toEqual([]);
}

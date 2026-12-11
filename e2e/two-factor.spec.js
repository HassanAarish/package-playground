// two-factor-kit: optional 2FA, the two-step sign-in, backup codes and the lockout.
import { expect, test } from "@playwright/test";
import { signIn, signOut, signUp, turnOnTwoFactor, watchConsole } from "./helpers.js";

const codeError = (page) => page.locator("form [role=alert]");
const enterCode = async (page, code) => {
  await page.getByLabel("Code").fill(code);
  await page.getByRole("button", { name: "Verify" }).click();
};

let checkConsole;
test.beforeEach(({ page }) => {
  checkConsole = watchConsole(page);
});
test.afterEach(() => checkConsole());

test("setup: a QR code and key; a wrong first code is refused; backup codes are shown once", async ({ page }) => {
  await signUp(page, "/security");
  await expect(page.getByRole("heading", { name: "Two-factor authentication is off" })).toBeVisible();
  await page.getByRole("button", { name: "Turn on two-factor authentication" }).click();
  await expect(page.getByAltText("QR code for your authenticator app")).toHaveAttribute("src", /^data:image\/png;base64,/);
  await page.getByLabel("Code from the app").fill("000000");
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.locator("section [role=alert]")).toHaveText("That code isn't right. 4 attempts left.");
  await page.getByRole("button", { name: "Cancel" }).click();

  const { backupCodes } = await turnOnTwoFactor(page);
  expect(backupCodes).toHaveLength(10);
  for (const code of backupCodes) expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  await expect(page.getByTestId("backup-codes-left")).toHaveText("10");
});

test("sign-in asks for a code; codes work once; backup codes work instead", async ({ page, context }) => {
  const account = await signUp(page, "/security");
  const { app, backupCodes } = await turnOnTwoFactor(page);
  await signOut(page);

  await signIn(page, account);
  await expect(page).toHaveURL(/\/login\/2fa/);
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === "playground_2fa_ticket")?.httpOnly).toBe(true);
  expect(cookies.some((c) => c.name === "playground_session")).toBe(false);

  await enterCode(page, "000000");
  await expect(codeError(page)).toHaveText("That code isn't right. 4 attempts left.");
  const code = await app.code();
  await enterCode(page, code);
  await expect(page).toHaveURL(/\/security$/);

  await signOut(page);
  await signIn(page, account);
  await enterCode(page, code);
  await expect(codeError(page)).toContainText("That code was already used.");

  await enterCode(page, backupCodes[0].toLowerCase().replace(/-/g, " ")); // typed casually
  await expect(page).toHaveURL(/\/security$/);
  await expect(page.getByTestId("backup-codes-left")).toHaveText("9");
});

test("new backup codes need an app code; turning 2FA off needs a code", async ({ page }) => {
  const account = await signUp(page, "/security");
  const { app, backupCodes } = await turnOnTwoFactor(page);

  const regenerate = page.locator("section", { has: page.getByRole("heading", { name: "New backup codes" }) });
  await regenerate.getByLabel("Code from the app").fill(backupCodes[0]);
  await regenerate.getByRole("button", { name: "Make new codes" }).click();
  await expect(regenerate.getByRole("alert")).toContainText("That code isn't right.");
  await regenerate.getByLabel("Code from the app").fill(await app.code());
  await regenerate.getByRole("button", { name: "Make new codes" }).click();
  await expect(page.getByRole("list", { name: "Backup codes" }).locator("li")).toHaveCount(10);
  const fresh = (await page.getByRole("list", { name: "Backup codes" }).locator("li").allTextContents()).map((c) => c.trim());
  expect(fresh.filter((c) => backupCodes.includes(c))).toEqual([]);
  await page.getByRole("button", { name: "I've saved them" }).click();

  const off = page.locator("section", { has: page.getByRole("heading", { name: "Turn off" }) });
  await off.getByLabel("App code or backup code").fill(fresh[0]);
  await off.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByRole("button", { name: "Turn on two-factor authentication" })).toBeVisible();
  await signOut(page);
  await signIn(page, account);
  await expect(page).toHaveURL(/\/security$/); // the password is enough again
});

test("5 wrong codes lock the account, even against the right code", async ({ page }) => {
  const account = await signUp(page, "/security");
  const { app } = await turnOnTwoFactor(page);
  await signOut(page);
  await signIn(page, account);
  for (const left of [4, 3, 2, 1]) {
    await enterCode(page, "000000");
    await expect(codeError(page)).toHaveText(`That code isn't right. ${left} attempt${left === 1 ? "" : "s"} left.`);
  }
  await enterCode(page, "000000");
  await expect(codeError(page)).toHaveText("Too many wrong codes. Try again in 15 minutes.");
  await enterCode(page, await app.code());
  await expect(codeError(page)).toHaveText("Too many wrong codes. Try again in 15 minutes.");
  await expect(page).toHaveURL(/\/login\/2fa/);
});

test("the code page needs the password step first", async ({ page }) => {
  await page.goto("/login/2fa?next=%2Fsecurity");
  await expect(page).toHaveURL(/\/login\?next=%2Fsecurity$/);
});

test("turning 2FA on signs out other browsers; a pending code step is sent back to sign in", async ({ page, browser }) => {
  const account = await signUp(page, "/security");
  const other = await browser.newContext();
  const elsewhere = await other.newPage();
  await signIn(elsewhere, account);
  await expect(elsewhere).toHaveURL(/\/security$/);

  const { backupCodes } = await turnOnTwoFactor(page);
  await page.reload();
  await expect(page.getByTestId("backup-codes-left")).toBeVisible(); // this browser stays signed in
  await elsewhere.goto("/security");
  await expect(elsewhere).toHaveURL(/\/login/); // the other one is signed out

  // The other browser gets to the code step; meanwhile 2FA is turned off here.
  await signIn(elsewhere, account);
  await expect(elsewhere).toHaveURL(/\/login\/2fa/);
  const off = page.locator("section", { has: page.getByRole("heading", { name: "Turn off" }) });
  await off.getByLabel("App code or backup code").fill(backupCodes[0]);
  await off.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByRole("button", { name: "Turn on two-factor authentication" })).toBeVisible();

  await enterCode(elsewhere, backupCodes[1]);
  await expect(elsewhere).toHaveURL(/\/login\?.*expired=1/);
  await expect(elsewhere.getByRole("status").filter({ hasText: "expired" })).toHaveText(
    "Your sign-in expired, or your two-factor settings changed. Enter your password again.",
  );
  expect((await other.cookies()).some((c) => c.name === "playground_2fa_ticket")).toBe(false);
  await other.close();
});

// dynamic-table-pkg: the Customers page, with pages loaded by the API and the state in the URL.
import { expect, test } from "@playwright/test";
import { watchConsole } from "./helpers.js";

const summary = (page) => page.locator(".dt-pagination-summary");
const settled = (page) => expect(page.locator(".dt-loading")).toHaveCount(0);
const firstNames = (page) => page.locator("tbody tr td:first-child").allTextContents();

let checkConsole;
test.beforeEach(async ({ page }) => {
  checkConsole = watchConsole(page);
  await page.goto("/customers");
  await settled(page);
});
test.afterEach(() => checkConsole());

test("shows the first page of 312 customers", async ({ page }) => {
  await expect(summary(page)).toHaveText("Showing 1–25 of 312");
  await expect(page.locator("tbody tr")).toHaveCount(25);
});

test("sorts on the server, with the sort in the URL", async ({ page }) => {
  await page.getByRole("button", { name: /^Customer/ }).click();
  await expect(page).toHaveURL(/sort=name&dir=asc/);
  await settled(page);
  await expect(page.getByRole("columnheader", { name: /Customer/ })).toHaveAttribute("aria-sort", "ascending");
  const names = (await firstNames(page)).map((t) => t.split(/[a-z.]+\d+@/)[0]);
  expect(names).toEqual([...names].sort());

  await page.getByRole("button", { name: /^Monthly/ }).click();
  await page.getByRole("button", { name: /^Monthly/ }).click();
  await expect(page).toHaveURL(/sort=monthlySpend&dir=desc/);
  await settled(page);
  await expect(page.locator("tbody tr td:nth-child(6)").first()).toHaveCSS("text-align", "right");
});

test("pages, page size and the back button", async ({ page }) => {
  await page.getByLabel("Next page").click();
  await page.getByLabel("Next page").click();
  await expect(page).toHaveURL(/page=3/);
  await expect(summary(page)).toHaveText("Showing 51–75 of 312");

  await page.getByLabel("Rows per page:").selectOption("50");
  await expect(page).toHaveURL(/size=50/);
  await expect(page).not.toHaveURL(/page=/);
  await expect(summary(page)).toHaveText("Showing 1–50 of 312");

  await page.goBack();
  await expect(summary(page)).toHaveText("Showing 51–75 of 312");
});

test("search, the empty state, and Clear filters (which also empties the search box)", async ({ page }) => {
  await page.getByLabel("Search customers").fill("khan");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/q=khan/);
  await expect(summary(page)).toHaveText(/^Showing 1–\d+ of \d+$/);

  await page.getByLabel("Search customers").fill("zzz-nobody");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.locator(".dt-empty")).toContainText("No customers match these filters.");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).not.toHaveURL(/q=/);
  await expect(summary(page)).toHaveText("Showing 1–25 of 312");
  await expect(page.getByLabel("Search customers")).toHaveValue("");
});

test("the status filter", async ({ page }) => {
  await page.getByLabel("Filter by status").selectOption("past_due");
  await expect(page).toHaveURL(/status=past_due/);
  await settled(page);
  for (const status of await page.locator("tbody tr td:nth-child(5)").allTextContents()) expect(status).toBe("past due");
});

test("clicking a row, or Enter on a focused row, opens the customer", async ({ page }) => {
  const name = (await page.locator("tbody tr td:first-child span span").first().textContent()).trim();
  await page.locator("tbody tr").first().click();
  await expect(page).toHaveURL(/\/customers\/cus_\d{4}$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);

  await page.goto("/customers?sort=name");
  await settled(page);
  await page.locator("tbody tr").nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/customers\/cus_\d{4}$/);
});

test("URL values someone could type or bookmark don't break the page", async ({ page }) => {
  for (const query of ["page=2.5", "status=deleted", "size=1000", "sort=password"]) {
    const response = await page.goto(`/customers?${query}`);
    expect(response.status(), query).toBe(200);
    await expect(summary(page)).toHaveText("Showing 1–25 of 312");
  }
  await page.goto("/customers?page=99&sort=name");
  await expect(page).toHaveURL(/page=13/);
  await expect(summary(page)).toHaveText("Showing 301–312 of 312");
});

test("filters and search show the table's loading state", async ({ page }) => {
  await page.evaluate(() => {
    window.loadingSeen = false;
    new MutationObserver(() => {
      if (document.querySelector(".dt-loading")) window.loadingSeen = true;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByLabel("Filter by status").selectOption("trialing");
  await expect(page).toHaveURL(/status=trialing/);
  expect(await page.evaluate(() => window.loadingSeen)).toBe(true);
});

// The page buttons, without "Previous" and "Next".
const pageButtons = async (page) =>
  (await page.locator("nav[aria-label='Table pagination'] li").allTextContents()).map((t) => t.trim()).slice(1, -1);

// Issue #31, fixed in dynamic-table-pkg 0.4.1. Checked on the first, a middle and the last page,
// so a release that breaks the buttons again fails here before Dependabot's update is merged.
test("the page buttons: the same number on every page, and '…' never hides a single page (issue #31)", async ({ page }) => {
  expect(await pageButtons(page)).toEqual(["1", "2", "3", "4", "5", "...", "13"]);

  await page.goto("/customers?page=7");
  await settled(page);
  await expect(summary(page)).toHaveText("Showing 151–175 of 312");
  expect(await pageButtons(page)).toEqual(["1", "...", "6", "7", "8", "...", "13"]);

  await page.goto("/customers?page=13");
  await settled(page);
  await expect(summary(page)).toHaveText("Showing 301–312 of 312");
  expect(await pageButtons(page)).toEqual(["1", "...", "9", "10", "11", "12", "13"]);
});

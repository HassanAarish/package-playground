import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { CUSTOMER_COUNT, demoCustomers } from "../src/customers/seed.js";
import { startApi } from "./helpers.js";

let api;
before(async () => {
  api = await startApi();
});
after(async () => {
  await api.stop();
});

describe("demo data", () => {
  test("is the same on every seed", () => {
    assert.deepEqual(demoCustomers(), demoCustomers());
    assert.equal(demoCustomers().length, CUSTOMER_COUNT);
    assert.equal(demoCustomers()[41]._id, "cus_0042");
  });

  test("uses every plan and status", () => {
    const customers = demoCustomers();
    assert.deepEqual(new Set(customers.map((c) => c.plan)), new Set(["free", "pro", "team"]));
    assert.deepEqual(new Set(customers.map((c) => c.status)), new Set(["active", "trialing", "past_due", "canceled"]));
  });
});

describe("GET /api/customers", () => {
  test("returns one page and the total", async () => {
    const { status, body } = await api.get("/api/customers?page=2&pageSize=25");
    assert.equal(status, 200);
    assert.equal(body.rows.length, 25);
    assert.equal(body.totalCount, CUSTOMER_COUNT);
    assert.equal(body.page, 2);
  });

  test("the last page is partial", async () => {
    const { body } = await api.get("/api/customers?page=13&pageSize=25");
    assert.equal(body.rows.length, CUSTOMER_COUNT - 12 * 25);
  });

  test("newest first by default", async () => {
    const { body } = await api.get("/api/customers?pageSize=50");
    const dates = body.rows.map((r) => r.signedUpAt);
    assert.deepEqual(dates, [...dates].sort().reverse());
  });

  test("sorts on the server, across all pages", async () => {
    const all = demoCustomers().map((c) => c.monthlySpend).sort((a, b) => b - a);
    const { body } = await api.get("/api/customers?sort=monthlySpend&dir=desc&pageSize=10");
    assert.deepEqual(
      body.rows.map((r) => r.monthlySpend),
      all.slice(0, 10),
    );
  });

  test("pages never repeat or skip a customer, even with many equal values", async () => {
    const seen = new Set();
    for (let page = 1; page <= 13; page++) {
      const { body } = await api.get(`/api/customers?sort=plan&page=${page}&pageSize=25`);
      for (const row of body.rows) seen.add(row._id);
    }
    assert.equal(seen.size, CUSTOMER_COUNT);
  });

  test("searches name, email and company, and filters by status and plan", async () => {
    const { body: byName } = await api.get("/api/customers?q=khan&pageSize=100");
    assert.ok(byName.totalCount > 0);
    for (const row of byName.rows) assert.match(`${row.name} ${row.email} ${row.company}`, /khan/i);

    const { body: filtered } = await api.get("/api/customers?status=past_due&plan=team&pageSize=100");
    assert.equal(
      filtered.totalCount,
      demoCustomers().filter((c) => c.status === "past_due" && c.plan === "team").length,
    );
  });

  test("search text is treated as text, not a pattern", async () => {
    const { status, body } = await api.get("/api/customers?q=" + encodeURIComponent(".*("));
    assert.equal(status, 200);
    assert.equal(body.totalCount, 0);
  });

  test("refuses bad input", async () => {
    for (const query of ["sort=password", "dir=up", "page=0", "pageSize=abc", "status=deleted"]) {
      const { status } = await api.get(`/api/customers?${query}`);
      assert.equal(status, 400, query);
    }
  });

  test("caps the page size at 100", async () => {
    const { body } = await api.get("/api/customers?pageSize=1000");
    assert.equal(body.rows.length, 100);
  });
});

describe("GET /api/customers/:id", () => {
  test("returns one customer, or 404", async () => {
    assert.equal((await api.get("/api/customers/cus_0042")).body.name, demoCustomers()[41].name);
    assert.equal((await api.get("/api/customers/cus_9999")).status, 404);
  });
});

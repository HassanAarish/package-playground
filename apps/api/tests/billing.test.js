import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import Stripe from "stripe";
import { DEMO_ACCOUNT } from "../src/accounts/accounts.js";
import { startApi } from "./helpers.js";

let api;
let token;
const stripe = new Stripe("sk_test_not_configured");

before(async () => {
  api = await startApi();
  token = (await api.post("/api/auth/login", { email: DEMO_ACCOUNT.email, password: DEMO_ACCOUNT.password })).body.token;
});
after(async () => {
  await api.stop();
});

/** Posts a raw event to the webhook route, signed with `secret`. */
async function deliver(event, secret = api.env.stripeWebhookSecret) {
  const payload = JSON.stringify(event);
  const res = await fetch(`${api.base}/api/stripe/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": stripe.webhooks.generateTestHeaderString({ payload, secret }) },
    body: payload,
  });
  return { status: res.status, body: await res.json() };
}

const simulate = (scenario) => api.post("/api/billing/simulate", { scenario }, token);
const billing = async () => (await api.get("/api/billing", token)).body;

describe("the Stripe webhook route (stripe-webhook-kit)", () => {
  test("refuses a delivery with a wrong signature", async () => {
    const { status, body } = await deliver({ id: "evt_x", type: "invoice.paid", data: { object: {} } }, "whsec_wrong");
    assert.equal(status, 400);
    assert.equal(body.received, false);
  });

  test("refuses a delivery without a signature", async () => {
    const res = await fetch(`${api.base}/api/stripe/webhook`, { method: "POST", body: "{}" });
    assert.equal(res.status, 400);
  });

  test("acknowledges an event type without a handler", async () => {
    const { status, body } = await deliver({ id: "evt_unhandled_1", object: "event", type: "product.created", created: 1, data: { object: {} } });
    assert.equal(status, 200);
    assert.equal(body.unhandled, true);
  });
});

describe("billing, driven by signed webhook events", () => {
  test("starts with no subscription", async () => {
    const data = await billing();
    assert.equal(data.account.billing.status, "none");
    assert.deepEqual(data.stripe, { checkoutEnabled: false, localWebhookSecret: true, simulatorEnabled: true });
  });

  test("subscribe: checkout completed, then the first payment", async () => {
    const { status, body } = await simulate("subscribe");
    assert.equal(status, 200);
    assert.deepEqual(body.deliveries.map((d) => [d.type, d.status]), [
      ["checkout.session.completed", 200],
      ["invoice.paid", 200],
    ]);
    const data = await billing();
    assert.equal(data.account.billing.status, "active");
    assert.match(data.account.billing.stripeCustomerId, /^cus_sim_/);
    assert.equal(data.payments.length, 1);
    assert.equal(data.payments[0].amount, 1900);
    // stripe-webhook-kit recorded both events as processed
    assert.deepEqual(data.activity.map((a) => a.record?.status), ["done", "done"]);
  });

  test("a failed payment makes the account past due; the next payment makes it active again", async () => {
    await simulate("payment-failed");
    assert.equal((await billing()).account.billing.status, "past_due");
    await simulate("duplicate"); // includes a paid invoice
    assert.equal((await billing()).account.billing.status, "active");
  });

  test("a duplicate delivery is skipped: the payment is recorded once", async () => {
    const before = (await billing()).payments.length;
    const { body } = await simulate("duplicate");
    const [first, second] = body.deliveries;
    assert.equal(first.eventId, second.eventId);
    assert.equal(first.body.duplicate, undefined);
    assert.equal(second.body.duplicate, true);
    assert.equal((await billing()).payments.length, before + 1);
  });

  test("10 simultaneous deliveries of one event: processed exactly once", async () => {
    const before = (await billing()).payments.length;
    const { body } = await simulate("simultaneous");
    assert.equal(body.deliveries.length, 10);
    const processed = body.deliveries.filter((d) => d.status === 200 && !d.body.duplicate);
    assert.equal(processed.length, 1);
    // The rest were told it's a duplicate (200) or still being processed (409, Stripe retries)
    for (const d of body.deliveries) assert.ok([200, 409].includes(d.status));
    assert.equal((await billing()).payments.length, before + 1);
  });

  test("cancel", async () => {
    await simulate("cancel");
    assert.equal((await billing()).account.billing.status, "canceled");
  });

  test("events for an unknown customer change nothing", async () => {
    const { status } = await deliver({
      id: "evt_unknown_customer",
      object: "event",
      type: "invoice.payment_failed",
      created: 1,
      data: { object: { id: "in_x", object: "invoice", customer: "cus_nobody" } },
    });
    assert.equal(status, 200);
  });

  test("the simulator checks its input", async () => {
    assert.equal((await simulate("refund-everything")).status, 400);
  });

  test("Checkout needs a Stripe key", async () => {
    const { status, body } = await api.post("/api/billing/checkout", {}, token);
    assert.equal(status, 503);
    assert.match(body.error, /STRIPE_SECRET_KEY/);
  });
});

describe("in production", () => {
  test("the simulator is off", async () => {
    const prod = await startApi({ production: true });
    try {
      const login = await prod.post("/api/auth/login", { email: DEMO_ACCOUNT.email, password: DEMO_ACCOUNT.password });
      assert.equal((await prod.post("/api/billing/simulate", { scenario: "subscribe" }, login.body.token)).status, 404);
    } finally {
      await prod.stop();
    }
  });
});

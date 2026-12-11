import { randomBytes } from "node:crypto";

/**
 * Sends Stripe-style events, signed with the endpoint's secret, to the real webhook route.
 * That way stripe-webhook-kit can be tried end to end without a Stripe account: signature
 * checks, exactly-once processing, duplicates and simultaneous deliveries.
 */

export const SCENARIOS = ["subscribe", "payment-failed", "cancel", "duplicate", "simultaneous"];

const id = (prefix) => `${prefix}_sim_${randomBytes(8).toString("hex")}`;

/** A Stripe event object with the given type and data. */
function event(type, object) {
  return {
    id: id("evt"),
    object: "event",
    type,
    api_version: "2026-11-01",
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    data: { object },
  };
}

/** The fake Stripe ids for an account, the same every time, like a real customer's. */
const idsFor = (account) => ({ customer: `cus_sim_${account._id}`, subscription: `sub_sim_${account._id}` });

function invoice(account, type) {
  const { customer, subscription } = idsFor(account);
  return event(type, {
    id: id("in"),
    object: "invoice",
    customer,
    subscription,
    amount_paid: type === "invoice.paid" ? 1_900 : 0,
    amount_due: 1_900,
    currency: "usd",
    status: type === "invoice.paid" ? "paid" : "open",
    created: Math.floor(Date.now() / 1000),
  });
}

/**
 * The deliveries for a scenario, in order. A delivery is a list of events sent at the same
 * time (so `simultaneous` sends one event 10 times at once).
 */
function plan(scenario, account) {
  const { customer, subscription } = idsFor(account);
  switch (scenario) {
    case "subscribe":
      return [
        [
          event("checkout.session.completed", {
            id: id("cs"),
            object: "checkout.session",
            mode: "subscription",
            client_reference_id: String(account._id),
            customer,
            subscription,
            customer_details: { email: account.email },
          }),
        ],
        [invoice(account, "invoice.paid")],
      ];
    case "payment-failed":
      return [[invoice(account, "invoice.payment_failed")]];
    case "cancel":
      return [[event("customer.subscription.deleted", { id: subscription, object: "subscription", customer, status: "canceled" })]];
    case "duplicate": {
      // Stripe sometimes delivers the same event twice: the second must be skipped.
      const paid = invoice(account, "invoice.paid");
      return [[paid], [paid]];
    }
    case "simultaneous": {
      // The same event arriving 10 times at once, as with retries racing each other.
      const paid = invoice(account, "invoice.paid");
      return [Array(10).fill(paid)];
    }
    default:
      throw new Error(`Unknown scenario: ${scenario}`);
  }
}

/**
 * Runs a scenario against the webhook URL, and returns what each delivery got back.
 * @param {import("stripe").Stripe} stripe
 */
export async function simulate({ stripe, secret, webhookUrl, account, scenario }) {
  const results = [];
  for (const batch of plan(scenario, account)) {
    const sent = await Promise.all(
      batch.map(async (evt) => {
        const payload = JSON.stringify(evt);
        const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
        const res = await fetch(webhookUrl, {
          method: "POST",
          headers: { "content-type": "application/json", "stripe-signature": signature },
          body: payload,
        });
        return { eventId: evt.id, type: evt.type, status: res.status, body: await res.json().catch(() => null) };
      }),
    );
    results.push(...sent);
  }
  return results;
}

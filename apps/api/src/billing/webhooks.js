import { ObjectId } from "mongodb";
import { MongoStore, StripeWebhooks } from "stripe-webhook-kit";
import { accountsCollection } from "../accounts/accounts.js";

/** Stripe's subscription statuses, reduced to the ones this app shows. */
const STATUS = {
  active: "active",
  trialing: "trialing",
  past_due: "past_due",
  unpaid: "past_due",
  canceled: "canceled",
  incomplete_expired: "canceled",
};

export const paymentsCollection = (db) => db.collection("payments");
export const activityCollection = (db) => db.collection("billing_activity");
export const stripeEventsCollection = (db) => db.collection("stripe_events");

/** Indexes for billing, including stripe-webhook-kit's records, which are kept for 30 days. */
export async function prepareBilling(db) {
  await stripeEventsCollection(db).createIndex({ processedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });
  await paymentsCollection(db).createIndex({ accountId: 1, paidAt: -1 });
  await activityCollection(db).createIndex({ accountId: 1, at: -1 });
}

/**
 * stripe-webhook-kit: verifies each delivery's signature, records it in MongoDB so it's
 * processed exactly once, and calls the handler for its type.
 *
 * Handlers only use upserts and $set, so running one again after a partial failure (the
 * whole event is retried) gives the same result.
 *
 * @param {import("mongodb").Db} db
 * @param {import("stripe").Stripe} stripe
 * @param {ReturnType<typeof import("../notifications/notifications.js").createNotifications>} notifications
 *   Each handled event also notifies the account (realtime-notify-kit).
 */
export function createWebhooks(db, stripe, secret, notifications) {
  const accounts = accountsCollection(db);

  /** Updates the account's billing and notes what happened, once per event. */
  const record = async (event, account, changes, summary) => {
    if (!account) return;
    if (changes) {
      const set = Object.fromEntries(Object.entries(changes).map(([key, value]) => [`billing.${key}`, value]));
      await accounts.updateOne({ _id: account._id }, { $set: { ...set, "billing.updatedAt": new Date() } });
    }
    await activityCollection(db).updateOne(
      { _id: event.id },
      { $set: { accountId: account._id, type: event.type, summary, at: new Date(event.created * 1000) } },
      { upsert: true },
    );
  };

  const byCustomer = (customer) =>
    typeof customer === "string" ? accounts.findOne({ "billing.stripeCustomerId": customer }) : null;

  return new StripeWebhooks({
    stripe,
    secret,
    store: new MongoStore(stripeEventsCollection(db)),
    onError: (error, event) => console.error(`api: handling ${event.type} (${event.id}) failed:`, error),
  })
    // Checkout finished: link the Stripe customer and subscription to the account that paid.
    .on("checkout.session.completed", async (event) => {
      const session = event.data.object;
      if (!ObjectId.isValid(session.client_reference_id ?? "")) return;
      const account = await accounts.findOne({ _id: new ObjectId(session.client_reference_id) });
      await record(
        event,
        account,
        { status: "active", stripeCustomerId: session.customer, stripeSubscriptionId: session.subscription },
        "Subscribed through Stripe Checkout",
      );
      if (account) {
        await notifications.send(account._id, {
          type: "billing.subscribed",
          title: "You're subscribed to Playground Pro",
          body: "Thanks! Your plan is active.",
        });
      }
    })
    .on("customer.subscription.updated", async (event) => {
      const subscription = event.data.object;
      const status = STATUS[subscription.status];
      await record(event, await byCustomer(subscription.customer), status && { status }, `Subscription is now ${subscription.status}`);
    })
    .on("customer.subscription.deleted", async (event) => {
      const account = await byCustomer(event.data.object.customer);
      await record(event, account, { status: "canceled" }, "Subscription canceled");
      if (account) {
        await notifications.send(account._id, { type: "billing.canceled", title: "Subscription canceled", body: "Playground Pro has ended." });
      }
    })
    // A payment went through: keep it (once, by invoice id), and a past-due account is active again.
    .on("invoice.paid", async (event) => {
      const invoice = event.data.object;
      const account = await byCustomer(invoice.customer);
      if (!account) return;
      await paymentsCollection(db).updateOne(
        { _id: invoice.id },
        {
          $set: {
            accountId: account._id,
            amount: invoice.amount_paid,
            currency: invoice.currency,
            paidAt: new Date(invoice.created * 1000),
          },
        },
        { upsert: true },
      );
      const amount = `${(invoice.amount_paid / 100).toFixed(2)} ${invoice.currency.toUpperCase()}`;
      await record(event, account, account.billing.status === "past_due" ? { status: "active" } : null, `Payment of ${amount} received`);
      await notifications.send(account._id, { type: "billing.payment", title: "Payment received", body: `${amount} for Playground Pro.` });
    })
    .on("invoice.payment_failed", async (event) => {
      const account = await byCustomer(event.data.object.customer);
      await record(event, account, { status: "past_due" }, "A payment failed");
      if (account) {
        await notifications.send(account._id, {
          type: "billing.payment_failed",
          title: "A payment failed",
          body: "Update your card to keep Playground Pro.",
        });
      }
    });
}

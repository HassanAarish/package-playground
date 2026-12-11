import { Router } from "express";
import { expressHandler } from "stripe-webhook-kit";
import { accountsCollection, publicAccount } from "../accounts/accounts.js";
import { requireAuth } from "../accounts/routes.js";
import { HttpError } from "../errors.js";
import { LOCAL_WEBHOOK_SECRET } from "../env.js";
import { SCENARIOS, simulate } from "./simulator.js";
import { activityCollection, paymentsCollection, stripeEventsCollection } from "./webhooks.js";

/** The plan sold through Checkout. Inline pricing, so no Stripe Dashboard setup is needed. */
const PLAN = { name: "Playground Pro", amount: 1_900, currency: "usd", interval: "month" };

/**
 * The Stripe webhook route. Register it BEFORE express.json(): stripe-webhook-kit needs the
 * exact raw body to check Stripe's signature.
 */
export const webhookRoute = (webhooks) => expressHandler(webhooks);

/**
 * @param {import("mongodb").Db} db
 * @param {import("stripe").Stripe} stripe
 */
export function billingRoutes(db, env, stripe) {
  const router = Router();
  const accounts = accountsCollection(db);
  router.use(requireAuth(db, env.jwtSecret));

  const currentAccount = async (req) => {
    const account = await accounts.findOne({ _id: req.accountId });
    if (!account) throw new HttpError(401, "Sign in first");
    return account;
  };

  // GET /api/billing: the account's plan, payments, and what the webhooks did
  router.get("/", async (req, res) => {
    const account = await currentAccount(req);
    const [payments, activity] = await Promise.all([
      paymentsCollection(db).find({ accountId: account._id }).sort({ paidAt: -1 }).limit(10).toArray(),
      activityCollection(db).find({ accountId: account._id }).sort({ at: -1, _id: -1 }).limit(15).toArray(),
    ]);
    // stripe-webhook-kit's own records for these events: whether each was processed.
    const records = await stripeEventsCollection(db)
      .find({ _id: { $in: activity.map((a) => a._id) } })
      .toArray();
    const recordById = new Map(records.map((r) => [r._id, r]));
    res.json({
      account: publicAccount(account),
      plan: PLAN,
      stripe: {
        checkoutEnabled: Boolean(env.stripeSecretKey),
        localWebhookSecret: env.stripeWebhookSecret === LOCAL_WEBHOOK_SECRET,
        simulatorEnabled: !env.production,
      },
      payments,
      activity: activity.map((a) => ({ ...a, record: recordById.get(a._id) ?? null })),
    });
  });

  // POST /api/billing/checkout: a Stripe Checkout page for the subscription (test mode)
  router.post("/checkout", async (req, res) => {
    if (!env.stripeSecretKey) throw new HttpError(503, "Stripe isn't set up: add STRIPE_SECRET_KEY to .env");
    const account = await currentAccount(req);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: PLAN.currency,
            unit_amount: PLAN.amount,
            recurring: { interval: PLAN.interval },
            product_data: { name: PLAN.name },
          },
        },
      ],
      // The webhook handler uses this to find the account that paid.
      client_reference_id: String(account._id),
      ...(account.billing.stripeCustomerId?.startsWith("cus_") && !account.billing.stripeCustomerId.startsWith("cus_sim_")
        ? { customer: account.billing.stripeCustomerId }
        : { customer_email: account.email }),
      success_url: `${env.webUrl}/billing?checkout=success`,
      cancel_url: `${env.webUrl}/billing?checkout=canceled`,
    });
    res.json({ url: session.url });
  });

  // POST /api/billing/simulate  { scenario }: signed test events to the real webhook route
  router.post("/simulate", async (req, res) => {
    if (env.production) throw new HttpError(404, "Not found");
    const scenario = req.body?.scenario;
    if (!SCENARIOS.includes(scenario)) throw new HttpError(400, `scenario must be one of: ${SCENARIOS.join(", ")}`);
    const account = await currentAccount(req);
    const deliveries = await simulate({
      stripe,
      secret: env.stripeWebhookSecret,
      webhookUrl: `http://127.0.0.1:${req.socket.localPort}/api/stripe/webhook`,
      account,
      scenario,
    });
    res.json({ scenario, deliveries });
  });

  return router;
}

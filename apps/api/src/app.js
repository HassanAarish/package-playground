import express from "express";
import Stripe from "stripe";
import { authRoutes } from "./accounts/routes.js";
import { billingRoutes, webhookRoute } from "./billing/routes.js";
import { createWebhooks } from "./billing/webhooks.js";
import { customerRoutes } from "./customers/routes.js";
import { errorHandler } from "./errors.js";

/**
 * The API. Only the web app's server calls it (the browser never does), so there's no CORS.
 * Stripe calls the webhook route. Each package being tested adds its routes here.
 *
 * @param {import("mongodb").Db} db
 * @param {ReturnType<typeof import("./env.js").loadEnv>} env
 */
export function createApp(db, env) {
  const app = express();
  app.disable("x-powered-by");

  // Without a key, a placeholder is enough: signature checks don't call Stripe.
  const stripe = new Stripe(env.stripeSecretKey || "sk_test_not_configured");

  // stripe-webhook-kit: registered before express.json(), because it needs the raw body.
  app.post("/api/stripe/webhook", webhookRoute(createWebhooks(db, stripe, env.stripeWebhookSecret)));

  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/api/auth", authRoutes(db, env));

  // dynamic-table-pkg: server-side paging, sorting and search
  app.use("/api/customers", customerRoutes(db));

  // stripe-webhook-kit: the account's subscription, Checkout and the webhook simulator
  app.use("/api/billing", billingRoutes(db, env, stripe));

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler);
  return app;
}

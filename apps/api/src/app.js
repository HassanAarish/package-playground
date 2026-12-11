import { createServer } from "node:http";
import express from "express";
import Stripe from "stripe";
import { authRoutes } from "./accounts/routes.js";
import { billingRoutes, webhookRoute } from "./billing/routes.js";
import { createWebhooks } from "./billing/webhooks.js";
import { customerRoutes } from "./customers/routes.js";
import { errorHandler } from "./errors.js";
import { createNotifications } from "./notifications/notifications.js";
import { notificationRoutes } from "./notifications/routes.js";
import { securityRoutes } from "./security/routes.js";
import { createTwoFactor } from "./security/twoFactor.js";

/**
 * The API: an HTTP server with the Express routes, and Socket.IO for live notifications.
 * The web app's server calls the routes; browsers only connect to the notifications socket;
 * Stripe calls the webhook route. Each package being tested adds its part here.
 *
 * Returns the HTTP server: call `.listen(port)` on it.
 *
 * @param {import("mongodb").Db} db
 * @param {ReturnType<typeof import("./env.js").loadEnv>} env
 */
export function createApp(db, env) {
  const app = express();
  app.disable("x-powered-by");
  const httpServer = createServer(app);

  // realtime-notify-kit: live notifications, sent by the features below
  const notifications = createNotifications(httpServer, db, env);

  // Without a key, a placeholder is enough: signature checks don't call Stripe.
  const stripe = new Stripe(env.stripeSecretKey || "sk_test_not_configured");

  // stripe-webhook-kit: registered before express.json(), because it needs the raw body.
  app.post("/api/stripe/webhook", webhookRoute(createWebhooks(db, stripe, env.stripeWebhookSecret, notifications)));

  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // two-factor-kit: used by sign-in (the second step) and the Security settings
  const twoFactor = createTwoFactor(db, env);
  app.use("/api/auth", authRoutes(db, env, twoFactor, notifications));
  app.use("/api/security", securityRoutes(db, env, twoFactor, notifications));

  // dynamic-table-pkg: server-side paging, sorting and search
  app.use("/api/customers", customerRoutes(db));

  // stripe-webhook-kit: the account's subscription, Checkout and the webhook simulator
  app.use("/api/billing", billingRoutes(db, env, stripe));

  app.use("/api/notifications", notificationRoutes(db, env, notifications));

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler);
  return httpServer;
}

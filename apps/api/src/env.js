import { randomBytes } from "node:crypto";
import { generateEncryptionKey } from "two-factor-kit";

/** A local-only webhook signing secret, used by the simulator when no real one is set. */
export const LOCAL_WEBHOOK_SECRET = "whsec_playground_local_only";

/**
 * Settings from environment variables, with defaults that work for local development.
 * Blank values count as unset, so `PORT=` in a .env file means the default.
 */
export function loadEnv(source = process.env) {
  const value = (name) => source[name]?.trim() || "";
  const rawPort = value("PORT") || "4500";
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a port number from 1 to 65535, got "${source.PORT}"`);
  }
  const production = source.NODE_ENV === "production";
  const jwtSecret = value("JWT_SECRET");
  if (production && !jwtSecret) throw new Error("JWT_SECRET must be set in production");
  const twoFactorKey = value("TWO_FACTOR_KEY");
  if (production && !twoFactorKey) throw new Error("TWO_FACTOR_KEY must be set in production");
  // With a real database, 2FA secrets outlive the process: a random key would make them
  // unreadable after a restart, and lock everyone with 2FA out of their account.
  if (value("MONGO_URL") && !twoFactorKey) {
    throw new Error("TWO_FACTOR_KEY must be set when MONGO_URL is set. Create one with: npm run 2fa:key -w apps/api");
  }

  return {
    port,
    production,
    /** A MongoDB connection string. Empty: an in-memory MongoDB is started, seeded with demo data. */
    mongoUrl: value("MONGO_URL"),
    /** Signs sign-in tokens. Without one, a random secret is made at start (sessions end on restart). */
    jwtSecret: jwtSecret || randomBytes(32).toString("hex"),
    /**
     * Encrypts 2FA secrets in the database (32 bytes, base64). Required with MONGO_URL and
     * in production; with the in-memory database, a random key is made at start.
     * Create one with: npm run 2fa:key -w apps/api
     */
    twoFactorKey: twoFactorKey || generateEncryptionKey(),
    twoFactorKeyIsRandom: !twoFactorKey,
    /** Where Stripe Checkout sends people back to. */
    webUrl: value("WEB_URL") || "http://localhost:3500",
    /** Stripe test key (sk_test_…). Without it, Checkout is off but the webhook simulator works. */
    stripeSecretKey: value("STRIPE_SECRET_KEY"),
    /** The webhook signing secret (whsec_… from `stripe listen` or the Dashboard). */
    stripeWebhookSecret: value("STRIPE_WEBHOOK_SECRET") || LOCAL_WEBHOOK_SECRET,
  };
}

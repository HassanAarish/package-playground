import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { databaseName } from "../src/db.js";
import { LOCAL_WEBHOOK_SECRET, loadEnv } from "../src/env.js";

describe("loadEnv", () => {
  test("defaults: port 4500, in-memory database, Stripe off, local webhook secret", () => {
    const env = loadEnv({});
    assert.equal(env.port, 4500);
    assert.equal(env.mongoUrl, "");
    assert.equal(env.stripeSecretKey, "");
    assert.equal(env.stripeWebhookSecret, LOCAL_WEBHOOK_SECRET);
    assert.equal(env.webUrl, "http://localhost:3500");
    assert.equal(env.production, false);
  });

  test("blank values count as unset", () => {
    const env = loadEnv({ PORT: "", MONGO_URL: "  ", STRIPE_WEBHOOK_SECRET: " " });
    assert.equal(env.port, 4500);
    assert.equal(env.mongoUrl, "");
    assert.equal(env.stripeWebhookSecret, LOCAL_WEBHOOK_SECRET);
  });

  test("reads every setting", () => {
    const env = loadEnv({
      PORT: "8080",
      MONGO_URL: " mongodb://db:27017/shop ",
      JWT_SECRET: "jwt",
      TWO_FACTOR_KEY: "a-key",
      WEB_URL: "https://playground.example",
      STRIPE_SECRET_KEY: "sk_test_123",
      STRIPE_WEBHOOK_SECRET: "whsec_123",
    });
    assert.deepEqual(
      [env.port, env.mongoUrl, env.jwtSecret, env.webUrl, env.stripeSecretKey, env.stripeWebhookSecret],
      [8080, "mongodb://db:27017/shop", "jwt", "https://playground.example", "sk_test_123", "whsec_123"],
    );
  });

  test("without JWT_SECRET, makes a random one (different on every start)", () => {
    const [a, b] = [loadEnv({}).jwtSecret, loadEnv({}).jwtSecret];
    assert.match(a, /^[0-9a-f]{64}$/);
    assert.notEqual(a, b);
  });

  test("production requires JWT_SECRET and TWO_FACTOR_KEY", () => {
    assert.throws(() => loadEnv({ NODE_ENV: "production" }), /JWT_SECRET must be set in production/);
    assert.throws(() => loadEnv({ NODE_ENV: "production", JWT_SECRET: "x" }), /TWO_FACTOR_KEY must be set in production/);
    const env = loadEnv({ NODE_ENV: "production", JWT_SECRET: "x", TWO_FACTOR_KEY: "k" });
    assert.equal(env.production, true);
    assert.equal(env.twoFactorKeyIsRandom, false);
  });

  test("MONGO_URL requires TWO_FACTOR_KEY, so stored 2FA secrets survive a restart", () => {
    assert.throws(() => loadEnv({ MONGO_URL: "mongodb://db:27017/app" }), /TWO_FACTOR_KEY must be set when MONGO_URL is set/);
    assert.equal(loadEnv({ MONGO_URL: "mongodb://db:27017/app", TWO_FACTOR_KEY: "k" }).twoFactorKeyIsRandom, false);
  });

  test("without TWO_FACTOR_KEY, makes a random 32-byte key", () => {
    const env = loadEnv({});
    assert.equal(Buffer.from(env.twoFactorKey, "base64").length, 32);
    assert.equal(env.twoFactorKeyIsRandom, true);
  });

  test("refuses ports that can't exist", () => {
    for (const port of ["0", "65536", "-1", "80.5", "http"]) {
      assert.throws(() => loadEnv({ PORT: port }), /PORT must be a port number from 1 to 65535/, port);
    }
  });
});

describe("databaseName", () => {
  test("uses the database in the connection string", () => {
    assert.equal(databaseName("mongodb://127.0.0.1:27017/shop"), "shop");
    assert.equal(databaseName("mongodb://user:pass@h1:1,h2:2/shop?replicaSet=rs"), "shop");
    assert.equal(databaseName("mongodb+srv://cluster.example.net/app?w=1"), "app");
  });

  test("falls back to playground, not MongoDB's default test database", () => {
    assert.equal(databaseName("mongodb://127.0.0.1:27017"), "playground");
    assert.equal(databaseName("mongodb://127.0.0.1:27017/"), "playground");
    assert.equal(databaseName("mongodb+srv://user:pass@cluster.example.net/?retryWrites=true"), "playground");
  });
});

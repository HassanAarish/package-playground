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

  test("production requires JWT_SECRET", () => {
    assert.throws(() => loadEnv({ NODE_ENV: "production" }), /JWT_SECRET must be set in production/);
    assert.equal(loadEnv({ NODE_ENV: "production", JWT_SECRET: "x" }).production, true);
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

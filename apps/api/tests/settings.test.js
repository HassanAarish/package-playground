import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { databaseName } from "../src/db.js";
import { loadEnv } from "../src/env.js";

describe("loadEnv", () => {
  test("defaults to port 4500 and the in-memory database", () => {
    assert.deepEqual(loadEnv({}), { port: 4500, mongoUrl: "" });
  });

  test("a blank PORT or MONGO_URL counts as unset", () => {
    assert.deepEqual(loadEnv({ PORT: "", MONGO_URL: "  " }), { port: 4500, mongoUrl: "" });
    assert.equal(loadEnv({ PORT: "  " }).port, 4500);
  });

  test("reads PORT and MONGO_URL", () => {
    assert.deepEqual(loadEnv({ PORT: "8080", MONGO_URL: " mongodb://db:27017/shop " }), {
      port: 8080,
      mongoUrl: "mongodb://db:27017/shop",
    });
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

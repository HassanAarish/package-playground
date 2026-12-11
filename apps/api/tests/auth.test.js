import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { DEMO_ACCOUNT } from "../src/accounts/accounts.js";
import { startApi } from "./helpers.js";

let api;
before(async () => {
  api = await startApi();
});
after(async () => {
  await api.stop();
});

describe("accounts", () => {
  test("the demo account can sign in", async () => {
    const { status, body } = await api.post("/api/auth/login", { email: DEMO_ACCOUNT.email, password: DEMO_ACCOUNT.password });
    assert.equal(status, 200);
    assert.ok(body.token);
    assert.equal(body.account.email, DEMO_ACCOUNT.email);
    assert.equal(body.account.billing.status, "none");
    assert.equal(body.account.passwordHash, undefined);
  });

  test("sign up, then use the token", async () => {
    const signup = await api.post("/api/auth/signup", { name: "Sara", email: "Sara@Example.com", password: "long enough" });
    assert.equal(signup.status, 201);
    assert.equal(signup.body.account.email, "sara@example.com");
    const me = await api.get("/api/auth/me", signup.body.token);
    assert.equal(me.body.account.name, "Sara");
  });

  test("an email can only be used once, whatever its case", async () => {
    const again = await api.post("/api/auth/signup", { name: "Sara", email: "SARA@example.com", password: "long enough" });
    assert.equal(again.status, 409);
  });

  test("checks sign-up input", async () => {
    for (const body of [
      { name: "", email: "a@b.co", password: "long enough" },
      { name: "A", email: "not-an-email", password: "long enough" },
      { name: "A", email: "a@b.co", password: "short" },
    ]) {
      assert.equal((await api.post("/api/auth/signup", body)).status, 400, JSON.stringify(body));
    }
  });

  test("a wrong password and an unknown email get the same answer", async () => {
    const wrong = await api.post("/api/auth/login", { email: DEMO_ACCOUNT.email, password: "nope" });
    const unknown = await api.post("/api/auth/login", { email: "nobody@example.com", password: "nope" });
    assert.equal(wrong.status, 401);
    assert.deepEqual(wrong.body, unknown.body);
  });

  test("protected routes need a valid token", async () => {
    assert.equal((await api.get("/api/auth/me")).status, 401);
    assert.equal((await api.get("/api/auth/me", "not-a-token")).status, 401);
    assert.equal((await api.get("/api/billing")).status, 401);
  });
});

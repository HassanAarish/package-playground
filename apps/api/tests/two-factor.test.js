import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { generateEncryptionKey, generateTotp } from "two-factor-kit";
import { createApp } from "../src/app.js";
import { startApi } from "./helpers.js";

let api;
before(async () => {
  api = await startApi();
});
after(async () => {
  await api.stop();
});

let counter = 0;
/** A new account, signed in. */
async function newAccount() {
  const email = `person${++counter}@example.com`;
  const { body } = await api.post("/api/auth/signup", { name: "Person", email, password: "a long password" });
  return { email, password: "a long password", token: body.token };
}

/** The code an authenticator app shows, `periods` periods of 30 seconds from now. */
const codeFor = (secret, periods = 0) => generateTotp(secret.replace(/ /g, ""), { now: Date.now() + periods * 30_000 });

/** Turns 2FA on for an account (which then has a fresh session); returns the secret and backup codes. */
async function enable(account) {
  const setup = await api.post("/api/security/2fa/setup", {}, account.token);
  const confirm = await api.post("/api/security/2fa/confirm", { code: codeFor(setup.body.secret) }, account.token);
  account.oldToken = account.token;
  account.token = confirm.body.token;
  return { secret: setup.body.secret, uri: setup.body.uri, backupCodes: confirm.body.backupCodes };
}

const login = (account) => api.post("/api/auth/login", { email: account.email, password: account.password });

describe("turning 2FA on", () => {
  test("setup gives a secret and a QR link; nothing changes until the first code is confirmed", async () => {
    const account = await newAccount();
    const { status, body } = await api.post("/api/security/2fa/setup", {}, account.token);
    assert.equal(status, 200);
    assert.match(body.uri, /^otpauth:\/\/totp\/Package%20Playground:person\d+%40example\.com\?secret=/);
    assert.equal((await api.get("/api/security", account.token)).body.twoFactor.enabled, false);
    assert.ok((await login(account)).body.token, "sign-in still needs only the password");
  });

  test("a wrong first code is refused", async () => {
    const account = await newAccount();
    await api.post("/api/security/2fa/setup", {}, account.token);
    const { status, body } = await api.post("/api/security/2fa/confirm", { code: "000000" }, account.token);
    assert.equal(status, 401);
    assert.equal(body.reason, "invalid-code");
  });

  test("the first code turns it on and returns 10 backup codes", async () => {
    const account = await newAccount();
    const { backupCodes } = await enable(account);
    assert.equal(backupCodes.length, 10);
    const { twoFactor } = (await api.get("/api/security", account.token)).body;
    assert.equal(twoFactor.enabled, true);
    assert.equal(twoFactor.backupCodesLeft, 10);
  });

  test("starting setup again once it's on is refused", async () => {
    const account = await newAccount();
    await enable(account);
    assert.equal((await api.post("/api/security/2fa/setup", {}, account.token)).status, 409);
  });
});

describe("signing in with 2FA", () => {
  test("the password alone gives a ticket, not a session", async () => {
    const account = await newAccount();
    await enable(account);
    const { status, body } = await login(account);
    assert.equal(status, 200);
    assert.equal(body.twoFactorRequired, true);
    assert.ok(body.ticket);
    assert.equal(body.token, undefined);
  });

  test("the ticket can't be used as a session, and a session can't be used as a ticket", async () => {
    const account = await newAccount();
    const { secret } = await enable(account);
    const { ticket } = (await login(account)).body;
    assert.equal((await api.get("/api/auth/me", ticket)).status, 401);
    const asTicket = await api.post("/api/auth/login/2fa", { ticket: account.token, code: codeFor(secret, 1) });
    assert.equal(asTicket.status, 401);
  });

  test("ticket + app code = signed in", async () => {
    const account = await newAccount();
    const { secret } = await enable(account);
    const { ticket } = (await login(account)).body;
    // The setup used this period's code, so the app's next code (accepted: one period of drift) is used here.
    const { status, body } = await api.post("/api/auth/login/2fa", { ticket, code: codeFor(secret, 1) });
    assert.equal(status, 200);
    assert.equal(body.method, "totp");
    assert.equal((await api.get("/api/auth/me", body.token)).status, 200);
  });

  test("a code works only once", async () => {
    const account = await newAccount();
    const { secret } = await enable(account);
    const code = codeFor(secret, 1);
    assert.equal((await api.post("/api/auth/login/2fa", { ticket: (await login(account)).body.ticket, code })).status, 200);
    const again = await api.post("/api/auth/login/2fa", { ticket: (await login(account)).body.ticket, code });
    assert.equal(again.status, 401);
    assert.equal(again.body.reason, "code-already-used");
  });

  test("a backup code works once instead of the app", async () => {
    const account = await newAccount();
    const { backupCodes } = await enable(account);
    const first = await api.post("/api/auth/login/2fa", { ticket: (await login(account)).body.ticket, code: backupCodes[0] });
    assert.equal(first.status, 200);
    assert.equal(first.body.method, "backup-code");
    assert.equal(first.body.backupCodesLeft, 9);
    const reused = await api.post("/api/auth/login/2fa", { ticket: (await login(account)).body.ticket, code: backupCodes[0] });
    assert.equal(reused.status, 401);
  });

  test("5 wrong codes lock the account (429), even for the right code", async () => {
    const account = await newAccount();
    const { secret } = await enable(account);
    const { ticket } = (await login(account)).body;
    const answers = [];
    for (let i = 0; i < 5; i++) answers.push(await api.post("/api/auth/login/2fa", { ticket, code: "000000" }));
    assert.deepEqual(answers.map((a) => a.body.attemptsLeft ?? a.status), [4, 3, 2, 1, 429]);
    const right = await api.post("/api/auth/login/2fa", { ticket, code: codeFor(secret, 1) });
    assert.equal(right.status, 429);
    assert.ok(right.body.retryAfterMs > 0);
  });

  test("a ticket signs in only once, even with another valid code", async () => {
    const account = await newAccount();
    const { backupCodes } = await enable(account);
    const { ticket } = (await login(account)).body;
    assert.equal((await api.post("/api/auth/login/2fa", { ticket, code: backupCodes[0] })).status, 200);
    const again = await api.post("/api/auth/login/2fa", { ticket, code: backupCodes[1] });
    assert.equal(again.status, 401);
    assert.match(again.body.error, /expired/);
  });

  test("a wrong code doesn't use up the ticket", async () => {
    const account = await newAccount();
    const { backupCodes } = await enable(account);
    const { ticket } = (await login(account)).body;
    assert.equal((await api.post("/api/auth/login/2fa", { ticket, code: "000000" })).status, 401);
    assert.equal((await api.post("/api/auth/login/2fa", { ticket, code: backupCodes[0] })).status, 200);
  });

  test("a bad or missing ticket is refused", async () => {
    assert.equal((await api.post("/api/auth/login/2fa", { ticket: "nope", code: "123456" })).status, 401);
    assert.equal((await api.post("/api/auth/login/2fa", { code: "123456" })).status, 401);
  });
});

describe("sessions", () => {
  test("turning 2FA on signs out every other session, and gives this one a fresh token", async () => {
    const account = await newAccount();
    const elsewhere = (await login(account)).body.token; // e.g. someone with a stolen password
    await enable(account);
    assert.equal((await api.get("/api/auth/me", elsewhere)).status, 401);
    assert.equal((await api.get("/api/auth/me", account.oldToken)).status, 401);
    assert.equal((await api.get("/api/auth/me", account.token)).status, 200);
  });

  test("turning 2FA off does the same", async () => {
    const account = await newAccount();
    const { backupCodes } = await enable(account);
    const before = account.token;
    const { body } = await api.post("/api/security/2fa/disable", { code: backupCodes[0] }, account.token);
    assert.equal((await api.get("/api/auth/me", before)).status, 401);
    assert.equal((await api.get("/api/auth/me", body.token)).status, 200);
  });

  test("regenerating backup codes keeps sessions", async () => {
    const account = await newAccount();
    const { secret } = await enable(account);
    await api.post("/api/security/2fa/backup-codes", { code: codeFor(secret, 1) }, account.token);
    assert.equal((await api.get("/api/auth/me", account.token)).status, 200);
  });
});

describe("a changed 2FA key", () => {
  test("answers 503 with a clear message, and doesn't turn 2FA off", async () => {
    const account = await newAccount();
    const { backupCodes } = await enable(account);
    // The same database, served by an API whose TWO_FACTOR_KEY changed.
    const server = createApp(api.db, { ...api.env, twoFactorKey: generateEncryptionKey() }).listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const post = async (path, body) => {
      const res = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return { status: res.status, body: await res.json() };
    };
    try {
      const { ticket } = (await post("/api/auth/login", { email: account.email, password: account.password })).body;
      const answer = await post("/api/auth/login/2fa", { ticket, code: backupCodes[0] });
      assert.equal(answer.status, 503);
      assert.match(answer.body.error, /2FA key changed/);
    } finally {
      server.close();
    }
    // Back on the right key, 2FA is still on and the backup code still works.
    assert.equal((await login(account)).body.twoFactorRequired, true);
    assert.equal((await api.post("/api/auth/login/2fa", { ticket: (await login(account)).body.ticket, code: backupCodes[0] })).status, 200);
  });
});

describe("managing 2FA", () => {
  test("new backup codes need an app code, and replace the old ones", async () => {
    const account = await newAccount();
    const { secret, backupCodes } = await enable(account);
    const withBackup = await api.post("/api/security/2fa/backup-codes", { code: backupCodes[0] }, account.token);
    assert.equal(withBackup.status, 401);
    const fresh = await api.post("/api/security/2fa/backup-codes", { code: codeFor(secret, 1) }, account.token);
    assert.equal(fresh.status, 200);
    assert.equal(fresh.body.backupCodes.length, 10);
    const old = await api.post("/api/auth/login/2fa", { ticket: (await login(account)).body.ticket, code: backupCodes[1] });
    assert.equal(old.status, 401);
  });

  test("turning it off needs a code; then sign-in needs only the password again", async () => {
    const account = await newAccount();
    const { backupCodes } = await enable(account);
    assert.equal((await api.post("/api/security/2fa/disable", { code: "000000" }, account.token)).status, 401);
    assert.equal((await api.post("/api/security/2fa/disable", { code: backupCodes[0] }, account.token)).status, 200);
    assert.ok((await login(account)).body.token);
  });

  test("the security settings need a session", async () => {
    assert.equal((await api.get("/api/security")).status, 401);
    assert.equal((await api.post("/api/security/2fa/setup", {})).status, 401);
  });
});

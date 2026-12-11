import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { EVENTS } from "realtime-notify-kit";
import { io as connect } from "socket.io-client";
import { generateTotp } from "two-factor-kit";
import { startApi } from "./helpers.js";

let api;
const sockets = [];
before(async () => {
  api = await startApi();
});
after(async () => {
  for (const socket of sockets) socket.disconnect();
  await api.stop();
});

let counter = 0;
async function newAccount() {
  const email = `notify${++counter}@example.com`;
  const { body } = await api.post("/api/auth/signup", { name: "Person", email, password: "a long password" });
  return { email, password: "a long password", token: body.token };
}

/** A socket like the browser's, connected with a socket token (or `token` as given). */
async function socketFor(token) {
  const socket = connect(`${api.base}/notifications`, { auth: { token }, transports: ["websocket"], forceNew: true, reconnection: false });
  sockets.push(socket);
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  return socket;
}
const socketToken = async (account) => (await api.post("/api/notifications/socket-token", {}, account.token)).body.token;

/** Collects the notifications a socket receives. */
function collect(socket) {
  const received = [];
  socket.on(EVENTS.notification, ({ notification, unreadCount }) => received.push({ ...notification, unreadCount }));
  return received;
}
const until = async (check, ms = 3000) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};
const list = (socket) => new Promise((resolve) => socket.emit(EVENTS.list, { limit: 20 }, resolve));

describe("connecting to live notifications", () => {
  test("a socket token connects", async () => {
    const account = await newAccount();
    const socket = await socketFor(await socketToken(account));
    assert.equal(socket.connected, true);
  });

  test("a socket token needs a session", async () => {
    assert.equal((await api.post("/api/notifications/socket-token", {})).status, 401);
  });

  test("a session token, a made-up token, or none is refused", async () => {
    const account = await newAccount();
    for (const token of [account.token, "nonsense", undefined]) {
      await assert.rejects(socketFor(token), (error) => error.message === "unauthorized");
    }
  });
});

describe("notifications from the app", () => {
  test("the test button's notification arrives live, with the unread count", async () => {
    const account = await newAccount();
    const received = collect(await socketFor(await socketToken(account)));
    assert.equal((await api.post("/api/notifications/test", {}, account.token)).status, 201);
    await until(() => received.length === 1);
    assert.equal(received[0].type, "test");
    assert.equal(received[0].unreadCount, 1);
  });

  test("billing webhooks notify the account: subscribed, then payment received", async () => {
    const account = await newAccount();
    const received = collect(await socketFor(await socketToken(account)));
    await api.post("/api/billing/simulate", { scenario: "subscribe" }, account.token);
    await until(() => received.length === 2);
    assert.deepEqual(received.map((n) => n.type), ["billing.subscribed", "billing.payment"]);
    assert.equal(received[1].body, "19.00 USD for Playground Pro.");
  });

  test("a duplicate webhook delivery doesn't notify twice", async () => {
    const account = await newAccount();
    await api.post("/api/billing/simulate", { scenario: "subscribe" }, account.token);
    const received = collect(await socketFor(await socketToken(account)));
    await api.post("/api/billing/simulate", { scenario: "duplicate" }, account.token);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.deepEqual(received.map((n) => n.type), ["billing.payment"]);
  });

  test("turning 2FA on disconnects other sessions' sockets, and the notification waits for the next connection", async () => {
    const account = await newAccount();
    const elsewhere = await socketFor(await socketToken(account));
    const disconnected = new Promise((resolve) => elsewhere.once("disconnect", resolve));
    const setup = await api.post("/api/security/2fa/setup", {}, account.token);
    const confirm = await api.post("/api/security/2fa/confirm", { code: generateTotp(setup.body.secret.replace(/ /g, "")) }, account.token);
    assert.equal(await disconnected, "io server disconnect");
    // The old session can't get a socket any more; the fresh one can, and finds the notification.
    assert.equal((await api.post("/api/notifications/socket-token", {}, account.token)).status, 401);
    const fresh = await socketFor((await api.post("/api/notifications/socket-token", {}, confirm.body.token)).body.token);
    const page = await list(fresh);
    assert.equal(page.notifications[0].type, "security.2fa_enabled");
  });

  test("signing in with a backup code notifies, with how many are left", async () => {
    const account = await newAccount();
    const setup = await api.post("/api/security/2fa/setup", {}, account.token);
    const confirm = await api.post("/api/security/2fa/confirm", { code: generateTotp(setup.body.secret.replace(/ /g, "")) }, account.token);
    const { ticket } = (await api.post("/api/auth/login", { email: account.email, password: account.password })).body;
    const signedIn = await api.post("/api/auth/login/2fa", { ticket, code: confirm.body.backupCodes[0] });
    const socket = await socketFor((await api.post("/api/notifications/socket-token", {}, signedIn.body.token)).body.token);
    const page = await list(socket);
    assert.equal(page.notifications[0].type, "security.backup_code_used");
    assert.equal(page.notifications[0].body, "9 backup codes left.");
  });

  test("users only get their own notifications", async () => {
    const [alice, bob] = [await newAccount(), await newAccount()];
    const bobReceived = collect(await socketFor(await socketToken(bob)));
    await api.post("/api/notifications/test", {}, alice.token);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.deepEqual(bobReceived, []);
  });
});

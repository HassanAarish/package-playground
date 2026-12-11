import { seedAccounts } from "../src/accounts/accounts.js";
import { createApp } from "../src/app.js";
import { prepareBilling } from "../src/billing/webhooks.js";
import { prepareNotifications } from "../src/notifications/notifications.js";
import { seedCustomers } from "../src/customers/seed.js";
import { connectDatabase } from "../src/db.js";
import { loadEnv } from "../src/env.js";

/** The API on a random port, with an in-memory MongoDB seeded with the demo data. */
export async function startApi(envOverrides = {}) {
  const env = { ...loadEnv({}), jwtSecret: "test-secret", ...envOverrides };
  const database = await connectDatabase("");
  await seedCustomers(database.db);
  await seedAccounts(database.db);
  await prepareBilling(database.db);
  await prepareNotifications(database.db);
  const server = createApp(database.db, env).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    db: database.db,
    base,
    env,
    async get(path, token) {
      const res = await fetch(base + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
      return { status: res.status, body: await res.json() };
    },
    async post(path, body, token) {
      const res = await fetch(base + path, {
        method: "POST",
        headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
        body: JSON.stringify(body ?? {}),
      });
      return { status: res.status, body: await res.json() };
    },
    async stop() {
      server.closeAllConnections?.();
      server.close();
      await database.close();
    },
  };
}

import "./load-dotenv.js";
import { seedAccounts } from "./accounts/accounts.js";
import { createApp } from "./app.js";
import { prepareBilling } from "./billing/webhooks.js";
import { prepareNotifications } from "./notifications/notifications.js";
import { seedIfEmpty } from "./customers/seed.js";
import { connectDatabase } from "./db.js";
import { loadEnv } from "./env.js";

const env = loadEnv();
const database = await connectDatabase(env.mongoUrl);
if (await seedIfEmpty(database.db)) console.log("api: seeded the demo data");
await seedAccounts(database.db);
await prepareBilling(database.db);
await prepareNotifications(database.db);

const server = createApp(database.db, env);
server.once("listening", () => {
  console.log(`api: http://localhost:${env.port} (${database.description})`);
  console.log(`api: Stripe Checkout ${env.stripeSecretKey ? "on (test key set)" : "off (set STRIPE_SECRET_KEY to try it)"}; webhook simulator ${env.production ? "off" : "on"}`);
});
server.once("error", async (error) => {
  // Fail loudly: another app on this port would otherwise answer the web app's requests.
  console.error(
    error.code === "EADDRINUSE"
      ? `api: port ${env.port} is already used by another program. Stop it, or set PORT (and API_URL for the web app).`
      : error,
  );
  await database.close();
  process.exit(1);
});
server.listen(env.port);

async function shutdown() {
  server.close();
  await database.close();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

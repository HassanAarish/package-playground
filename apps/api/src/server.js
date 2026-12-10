import { createApp } from "./app.js";
import { seedIfEmpty } from "./customers/seed.js";
import { connectDatabase } from "./db.js";
import { loadEnv } from "./env.js";

const env = loadEnv();
const database = await connectDatabase(env.mongoUrl);
if (await seedIfEmpty(database.db)) console.log("api: seeded the demo data");

// Express 5 calls this callback on failure too, with the error (e.g. the port is taken).
const server = createApp(database.db).listen(env.port, async (error) => {
  if (!error) {
    console.log(`api: http://localhost:${env.port} (${database.description})`);
    return;
  }
  // Fail loudly: another app on this port would otherwise answer the web app's requests.
  console.error(
    error.code === "EADDRINUSE"
      ? `api: port ${env.port} is already used by another program. Stop it, or set PORT (and API_URL for the web app).`
      : error,
  );
  await database.close();
  process.exit(1);
});

async function shutdown() {
  server.close();
  await database.close();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

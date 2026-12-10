import { createApp } from "../src/app.js";
import { seedCustomers } from "../src/customers/seed.js";
import { connectDatabase } from "../src/db.js";

/** The API on a random port, with an in-memory MongoDB seeded with the demo data. */
export async function startApi() {
  const database = await connectDatabase("");
  await seedCustomers(database.db);
  const server = createApp(database.db).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    db: database.db,
    async get(path) {
      const res = await fetch(base + path);
      return { status: res.status, body: await res.json() };
    },
    async stop() {
      server.close();
      await database.close();
    },
  };
}

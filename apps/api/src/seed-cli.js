// npm run seed: puts the demo data back in the MongoDB at MONGO_URL.
import { seedCustomers } from "./customers/seed.js";
import { connectDatabase } from "./db.js";
import { loadEnv } from "./env.js";

const env = loadEnv();
if (!env.mongoUrl) {
  console.log("seed: MONGO_URL isn't set. The in-memory database is seeded on every start, so there's nothing to do.");
  process.exit(0);
}
const database = await connectDatabase(env.mongoUrl);
const count = await seedCustomers(database.db);
console.log(`seed: ${count} customers`);
await database.close();

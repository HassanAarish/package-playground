import { MongoClient } from "mongodb";

/**
 * The database named in the connection string, or "playground" if it names none
 * (MongoDB would otherwise use its default "test" database).
 */
export function databaseName(mongoUrl) {
  const match = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^/?]+)/.exec(mongoUrl);
  return match ? decodeURIComponent(match[1]) : "playground";
}

/**
 * Connects to MongoDB. With a connection string, uses that database (data is kept between
 * runs). Without one, starts an in-memory MongoDB, so the playground runs with no setup;
 * its data is seeded fresh on every start.
 *
 * @returns {Promise<{ db: import("mongodb").Db, description: string, close: () => Promise<void> }>}
 */
export async function connectDatabase(mongoUrl) {
  if (mongoUrl) {
    const client = await MongoClient.connect(mongoUrl);
    const name = databaseName(mongoUrl);
    return { db: client.db(name), description: `MongoDB at MONGO_URL, database "${name}"`, close: () => client.close() };
  }
  const { MongoMemoryServer } = await import("mongodb-memory-server");
  const server = await MongoMemoryServer.create();
  const client = await MongoClient.connect(server.getUri());
  return {
    db: client.db("playground"),
    description: "in-memory MongoDB (set MONGO_URL to keep data between runs)",
    close: async () => {
      await client.close();
      await server.stop();
    },
  };
}

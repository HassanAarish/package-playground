import { MongoClient } from "mongodb";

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
    return { db: client.db(), description: "MongoDB at MONGO_URL", close: () => client.close() };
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

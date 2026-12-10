/**
 * Settings from environment variables, with defaults that work for local development.
 * Blank values count as unset, so `PORT=` in a .env file means the default.
 *
 * @returns {{ port: number, mongoUrl: string }}
 *   mongoUrl: a MongoDB connection string. Empty: an in-memory MongoDB is started,
 *   seeded with demo data.
 */
export function loadEnv(source = process.env) {
  const rawPort = source.PORT?.trim() || "4500";
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be a port number from 1 to 65535, got "${source.PORT}"`);
  }
  return {
    port,
    mongoUrl: source.MONGO_URL?.trim() ?? "",
  };
}

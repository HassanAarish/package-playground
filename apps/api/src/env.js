/**
 * Settings from environment variables, with defaults that work for local development.
 * @returns {{ port: number, mongoUrl: string }}
 *   mongoUrl: a MongoDB connection string. Empty: an in-memory MongoDB is started,
 *   seeded with demo data.
 */
export function loadEnv(source = process.env) {
  const port = Number(source.PORT ?? 4500);
  if (!Number.isInteger(port) || port <= 0) throw new Error(`PORT must be a port number, got "${source.PORT}"`);
  return {
    port,
    mongoUrl: source.MONGO_URL?.trim() ?? "",
  };
}

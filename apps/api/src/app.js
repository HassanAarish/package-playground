import express from "express";
import { customerRoutes } from "./customers/routes.js";
import { errorHandler } from "./errors.js";

/**
 * The API. Only the web app's server calls it (the browser never does), so there's no CORS.
 * Each package being tested adds its routes here.
 *
 * @param {import("mongodb").Db} db
 */
export function createApp(db) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // dynamic-table-pkg: server-side paging, sorting and search
  app.use("/api/customers", customerRoutes(db));

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler);
  return app;
}

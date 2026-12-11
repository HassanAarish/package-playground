import { Router } from "express";
import { requireAuth } from "../accounts/routes.js";
import { signSocketToken } from "../accounts/tokens.js";

const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });

/** @param {ReturnType<typeof import("./notifications.js").createNotifications>} notifications */
export function notificationRoutes(db, env, notifications) {
  const router = Router();
  router.use(requireAuth(db, env.jwtSecret));

  // POST /api/notifications/socket-token: a 5-minute token for the browser's socket connection
  router.post("/socket-token", (req, res) => {
    res.json({ token: signSocketToken(req.account, env.jwtSecret) });
  });

  // POST /api/notifications/test: sends a notification to the signed-in account
  router.post("/test", async (req, res) => {
    const notification = await notifications.notifier.notify(String(req.accountId), {
      type: "test",
      title: "Test notification",
      body: `Sent from the Notifications page at ${TIME.format(new Date())} UTC.`,
    });
    res.status(201).json({ notification });
  });

  return router;
}

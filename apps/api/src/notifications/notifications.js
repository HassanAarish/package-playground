import { ObjectId } from "mongodb";
import { MongoStore, Notifier } from "realtime-notify-kit";
import { Server } from "socket.io";
import { accountsCollection } from "../accounts/accounts.js";
import { readToken } from "../accounts/tokens.js";

export const NAMESPACE = "/notifications";
export const notificationsCollection = (db) => db.collection("notifications");

/** Indexes for the notifications, which MongoDB deletes after 90 days. */
export async function prepareNotifications(db) {
  await new MongoStore(notificationsCollection(db)).ensureIndexes({ expireAfterDays: 90 });
}

/**
 * realtime-notify-kit: a Socket.IO server on the API's HTTP server, and a Notifier that
 * saves each notification, then sends it to every open tab of the user.
 *
 * The browser can't read the httpOnly session cookie, so it connects with a short-lived
 * "socket" token that the web app's server gets for it (POST /api/notifications/socket-token).
 *
 * @param {import("node:http").Server} httpServer
 * @param {import("mongodb").Db} db
 */
export function createNotifications(httpServer, db, env) {
  const io = new Server(httpServer, { cors: { origin: env.webUrl } });
  const accounts = accountsCollection(db);

  const notifier = new Notifier({
    io,
    store: new MongoStore(notificationsCollection(db)),
    namespace: NAMESPACE,
    // Only sockets with a valid socket token for a session that hasn't been ended.
    authenticate: async (socket) => {
      const payload = readToken(socket.handshake.auth?.token, "socket", env.jwtSecret);
      if (!payload || !ObjectId.isValid(payload.sub)) return null;
      const account = await accounts.findOne({ _id: new ObjectId(payload.sub) });
      if (!account || (account.sessionVersion ?? 0) !== payload.v) return null;
      socket.data.sessionVersion = payload.v;
      return payload.sub;
    },
    onError: (error) => console.error("api: notifications:", error),
  });

  return {
    io,
    notifier,
    /**
     * Sends a notification. A failure is logged, not thrown: a notification that can't be
     * delivered mustn't undo what it's about (a payment, a security change).
     */
    async send(accountId, input) {
      try {
        await notifier.notify(String(accountId), input);
      } catch (error) {
        console.error("api: couldn't send a notification:", error);
      }
    },
    /** Disconnects the account's sockets from ended sessions (any other session version). */
    async disconnectOldSessions(accountId, currentVersion) {
      for (const socket of await io.of(NAMESPACE).fetchSockets()) {
        if (socket.data.userId === String(accountId) && socket.data.sessionVersion !== currentVersion) socket.disconnect(true);
      }
    },
  };
}

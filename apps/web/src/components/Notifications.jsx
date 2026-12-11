"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { NotificationClient } from "realtime-notify-kit/client";
import { useNotifications, useOnNotification } from "realtime-notify-kit/react";
import { io } from "socket.io-client";
import { getSocketToken } from "@/app/actions";

const NotificationsContext = createContext(null);

/** The signed-in user's NotificationClient, or null before it connects. */
export const useNotificationClient = () => useContext(NotificationsContext);

/**
 * Connects to the API's notifications socket (realtime-notify-kit) once for the whole site,
 * and shows a toast for each new notification.
 */
export function NotificationsProvider({ apiUrl, children }) {
  const [client, setClient] = useState(null);

  useEffect(() => {
    const socket = io(`${apiUrl}/notifications`, {
      // A fresh token on every (re)connect, from the web app's server.
      auth: (send) => {
        getSocketToken().then(
          (result) => send({ token: result?.token ?? "" }),
          () => send({ token: "" }),
        );
      },
    });
    // The API disconnects sockets of ended sessions (for example after a 2FA change).
    // Connect again: with a still-valid session this gets a new token; otherwise it's refused.
    socket.on("disconnect", (reason) => {
      if (reason === "io server disconnect") socket.connect();
    });
    const notificationClient = new NotificationClient(socket, { pageSize: 10 });
    setClient(notificationClient);
    return () => {
      notificationClient.destroy();
      socket.disconnect();
    };
  }, [apiUrl]);

  return (
    <NotificationsContext.Provider value={client}>
      {children}
      {client && <Toasts client={client} />}
    </NotificationsContext.Provider>
  );
}

/** New notifications, shown for 6 seconds in the corner. */
function Toasts({ client }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Set());
  useOnNotification(client, (notification) => {
    setToasts((current) => [...current.slice(-2), notification]);
    const timer = setTimeout(() => {
      setToasts((current) => current.filter((t) => t.id !== notification.id));
      timers.current.delete(timer);
    }, 6000);
    timers.current.add(timer);
  });
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2">
      {toasts.map((toast) => (
        <div key={toast.id} data-testid="toast" className="pointer-events-auto rounded-xl border border-line bg-card p-4 shadow-lg">
          <p className="text-sm font-medium">{toast.title}</p>
          {toast.body && <p className="mt-0.5 text-sm text-muted">{toast.body}</p>}
        </div>
      ))}
    </div>
  );
}

/** The bell in the header: unread count, and the latest notifications. */
export function NotificationBell() {
  const client = useNotificationClient();
  return client ? <Bell client={client} /> : <span className="h-9 w-9" aria-hidden="true" />;
}

function Bell({ client }) {
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications(client);
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  // Close when clicking elsewhere, or pressing Escape.
  useEffect(() => {
    if (!open) return;
    const close = (event) => {
      if (event.type === "keydown" ? event.key === "Escape" : !box.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="relative rounded-lg border border-line px-2.5 py-1.5 hover:border-ink"
      >
        🔔
        {unreadCount > 0 && (
          <span data-testid="unread-count" className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-rose-600 px-1 text-center text-xs font-medium text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 rounded-xl border border-line bg-card shadow-lg">
          <div className="flex items-center justify-between border-b border-line px-4 py-2">
            <span className="text-sm font-medium">Notifications</span>
            {unreadCount > 0 && (
              <button type="button" className="text-xs text-brand underline" onClick={() => void markAllRead()}>
                Mark all as read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">Nothing yet.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {notifications.slice(0, 6).map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => void markRead(n.id)}
                    className={`block w-full px-4 py-2.5 text-left text-sm hover:bg-slate-50 ${n.readAt ? "text-muted" : ""}`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      {!n.readAt && <span className="h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
                      {n.title}
                    </span>
                    {n.body && <span className="mt-0.5 block text-xs text-muted">{n.body}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-2 text-center text-sm text-brand">
            See all
          </Link>
        </div>
      )}
    </div>
  );
}

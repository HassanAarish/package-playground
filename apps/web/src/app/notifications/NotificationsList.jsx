"use client";

import { useState, useTransition } from "react";
import { useNotifications } from "realtime-notify-kit/react";
import { sendTestNotification } from "@/app/actions";
import { useNotificationClient } from "@/components/Notifications";

const TIME = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const statusText = {
  connecting: "Connecting…",
  connected: "Live",
  disconnected: "Offline: reconnecting…",
  unauthorized: "Sign in again to get live notifications",
  error: "Can't reach the notifications server",
};

export function NotificationsList() {
  const client = useNotificationClient();
  return client ? <List client={client} /> : <p className="text-sm text-muted">Connecting…</p>;
}

function List({ client }) {
  const { notifications, unreadCount, status, hasMore, loading, markRead, markAllRead, loadMore } = useNotifications(client);
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState(null);

  return (
    <section className="rounded-2xl border border-line bg-card">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-6 py-4">
        <span data-testid="connection" className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${status === "connected" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
          {statusText[status] ?? status}
        </span>
        <span className="text-sm text-muted">{unreadCount} unread</span>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await sendTestNotification();
                setProblem(result?.error ?? null);
              })
            }
            className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
          >
            Send a test notification
          </button>
          <button type="button" disabled={unreadCount === 0} onClick={() => void markAllRead()} className="rounded-lg border border-line px-3 py-1.5 text-sm disabled:opacity-50">
            Mark all as read
          </button>
        </div>
      </div>
      {problem && (
        <p role="alert" className="px-6 pt-3 text-sm text-rose-700">
          {problem}
        </p>
      )}
      {notifications.length === 0 ? (
        <p className="px-6 py-10 text-center text-sm text-muted">{loading ? "Loading…" : "No notifications yet. Try the test button, or the webhook simulator on the Billing page."}</p>
      ) : (
        <ul aria-label="Notifications" className="divide-y divide-line">
          {notifications.map((n) => (
            <li key={n.id} data-read={n.readAt ? "yes" : "no"}>
              <button type="button" onClick={() => void markRead(n.id)} className="flex w-full items-start gap-3 px-6 py-3 text-left hover:bg-slate-50">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-brand"}`} aria-label={n.readAt ? undefined : "Unread"} />
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-medium ${n.readAt ? "text-muted" : ""}`}>{n.title}</span>
                  {n.body && <span className="block text-sm text-muted">{n.body}</span>}
                </span>
                <time className="shrink-0 text-xs text-muted" dateTime={n.createdAt}>
                  {TIME.format(new Date(n.createdAt))}
                </time>
              </button>
            </li>
          ))}
        </ul>
      )}
      {hasMore && (
        <div className="border-t border-line px-6 py-3 text-center">
          <button type="button" disabled={loading} onClick={() => void loadMore()} className="text-sm text-brand underline disabled:opacity-50">
            Load older notifications
          </button>
        </div>
      )}
    </section>
  );
}

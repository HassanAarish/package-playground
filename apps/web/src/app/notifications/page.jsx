import { requireAccount } from "@/lib/session";
import { NotificationsList } from "./NotificationsList";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requireAccount("/notifications");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Notifications</h1>
        <p className="mt-1 text-sm text-muted">
          Built with <code className="font-mono">realtime-notify-kit</code>: payments, failed payments and security changes
          arrive live in every open tab, and are kept for when you come back. Reading one here updates your other tabs too.
        </p>
      </div>
      <NotificationsList />
    </div>
  );
}

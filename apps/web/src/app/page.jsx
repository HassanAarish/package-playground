import Link from "next/link";

/** The packages this app uses, and where to see each one at work. */
const packages = [
  {
    name: "dynamic-table-pkg",
    what: "The Customers page: 312 customers paged, sorted and searched on the server, with the page and sort in the URL.",
    features: ["URL-driven page and sort (Next.js App Router)", "rowKey on MongoDB ids", "Clickable rows", "\"Showing 1–25 of 312\" summary", "Column alignment and classes", "Custom empty state"],
    href: "/customers",
  },
  {
    name: "stripe-webhook-kit",
    what: "The Billing page: the subscription only changes through signed Stripe webhooks, each processed exactly once. A simulator sends real signed events, so it works without a Stripe account.",
    features: ["Signature checks", "Exactly-once processing in MongoDB", "Duplicate deliveries skipped", "10 simultaneous deliveries, processed once", "Stripe Checkout in test mode"],
    href: "/billing",
  },
  {
    name: "two-factor-kit",
    what: "Sign-in and the Security page: optional two-factor authentication for every account, with an authenticator app or backup codes.",
    features: ["QR-code setup", "Two-step sign-in", "Codes that work once", "Backup codes", "Lockout after 5 wrong codes", "Secrets encrypted in MongoDB"],
    href: "/security",
  },
  {
    name: "realtime-notify-kit",
    what: "The bell, the toasts and the Notifications page: payments and security changes arrive live in every open tab, through Socket.IO, and wait for you if you were away.",
    features: ["Live in every tab", "Kept for offline users", "Read state synced across tabs", "Short-lived socket tokens", "Sockets of ended sessions disconnected", "React hooks"],
    href: "/notifications",
  },
];

export default function Home() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Package Playground</h1>
        <p className="mt-2 max-w-2xl text-muted">
          A small full-stack app (an Express + MongoDB API and this Next.js site) that uses my npm packages the way a real
          project would. Every package is installed from npm, so this is exactly what users get. More packages are added
          one by one.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {packages.map((pkg) => (
          <Link key={pkg.name} href={pkg.href} className="rounded-2xl border border-line bg-card p-5 hover:border-brand">
            <h2 className="font-mono font-semibold">{pkg.name}</h2>
            <p className="mt-2 text-sm text-muted">{pkg.what}</p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {pkg.features.map((feature) => (
                <li key={feature} className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs text-teal-800">
                  {feature}
                </li>
              ))}
            </ul>
          </Link>
        ))}
      </div>
    </div>
  );
}

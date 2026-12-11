import Link from "next/link";
import { signOut } from "@/app/actions";
import { getAccount } from "@/lib/session";
import "./globals.css";

export const metadata = {
  title: { default: "Package Playground", template: "%s · Package Playground" },
  description: "A full-stack app that uses my npm packages for real.",
};

const nav = [
  { href: "/", label: "Overview" },
  { href: "/customers", label: "Customers" },
  { href: "/billing", label: "Billing" },
  { href: "/security", label: "Security" },
];

export default async function RootLayout({ children }) {
  const account = await getAccount();
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <header className="border-b border-line bg-card">
          <div className="mx-auto flex max-w-6xl items-center gap-8 px-6 py-4">
            <Link href="/" className="font-semibold">
              📦 Package Playground
            </Link>
            <nav className="flex gap-5 text-sm text-muted">
              {nav.map((item) => (
                <Link key={item.href} href={item.href} className="hover:text-ink">
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="ml-auto text-sm">
              {account ? (
                <form action={signOut} className="flex items-center gap-3">
                  <span className="text-muted">{account.name}</span>
                  <button type="submit" className="rounded-lg border border-line px-3 py-1.5 hover:border-ink">
                    Sign out
                  </button>
                </form>
              ) : (
                <Link href="/login" className="rounded-lg border border-line px-3 py-1.5 hover:border-ink">
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
      </body>
    </html>
  );
}

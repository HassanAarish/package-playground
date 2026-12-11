import { redirect } from "next/navigation";
import { signIn } from "@/app/actions";
import { AuthForm } from "@/components/AuthForm";
import { getAccount, safeReturnPath } from "@/lib/session";

export const metadata = { title: "Sign in" };

// Seeded by the API on every start: local test credentials only.
const DEMO = { email: "demo@playground.test", password: "playground-demo" };

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const next = safeReturnPath(params.next);
  if (await getAccount()) redirect(next);
  return (
    <div className="mx-auto max-w-sm space-y-5">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      {params.expired === "1" && (
        <p role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your sign-in expired, or your two-factor settings changed. Enter your password again.
        </p>
      )}
      <p className="rounded-lg border border-line bg-card px-4 py-3 text-sm text-muted">
        Demo account: <code className="font-mono text-ink">{DEMO.email}</code> with password{" "}
        <code className="font-mono text-ink">{DEMO.password}</code>
      </p>
      <AuthForm action={signIn} mode="login" next={next} />
    </div>
  );
}

"use client";

import Link from "next/link";
import { useActionState } from "react";

const input = "w-full rounded-lg border border-line bg-card px-3 py-2 text-sm";

/** The sign-in and sign-up form. Errors from the API show above the button. */
export function AuthForm({ action, mode, next, demo }) {
  const [state, formAction, pending] = useActionState(action, null);
  const values = state?.values ?? {};
  const signUp = mode === "signup";

  return (
    <form action={formAction} className="space-y-4 rounded-2xl border border-line bg-card p-6">
      <input type="hidden" name="next" value={next} />
      {signUp && (
        <label className="block space-y-1 text-sm">
          <span>Name</span>
          <input name="name" required maxLength={80} autoComplete="name" defaultValue={values.name} className={input} />
        </label>
      )}
      <label className="block space-y-1 text-sm">
        <span>Email</span>
        <input name="email" type="email" required autoComplete="email" defaultValue={values.email ?? demo?.email} className={input} />
      </label>
      <label className="block space-y-1 text-sm">
        <span>Password</span>
        <input
          name="password"
          type="password"
          required
          minLength={signUp ? 8 : undefined}
          autoComplete={signUp ? "new-password" : "current-password"}
          className={input}
        />
      </label>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="w-full rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "One moment…" : signUp ? "Create account" : "Sign in"}
      </button>
      <p className="text-center text-sm text-muted">
        {signUp ? (
          <>
            Have an account? <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-brand underline">Sign in</Link>
          </>
        ) : (
          <>
            New here? <Link href={`/signup?next=${encodeURIComponent(next)}`} className="text-brand underline">Create an account</Link>
          </>
        )}
      </p>
    </form>
  );
}

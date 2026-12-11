"use client";

import { useActionState } from "react";
import { verifySecondStep } from "@/app/actions";

/** The code form, with the API's answer: attempts left, or how long the lockout lasts. */
export function SecondStepForm({ next }) {
  const [state, formAction, pending] = useActionState(verifySecondStep, null);
  const minutes = state?.retryAfterMs ? Math.ceil(state.retryAfterMs / 60_000) : 0;

  return (
    <form action={formAction} className="space-y-4 rounded-2xl border border-line bg-card p-6">
      <input type="hidden" name="next" value={next} />
      <label className="block space-y-1 text-sm">
        <span>Code</span>
        <input
          name="code"
          required
          autoFocus
          autoComplete="one-time-code"
          maxLength={20}
          placeholder="123456 or a backup code"
          className="w-full rounded-lg border border-line bg-card px-3 py-2 font-mono text-sm tracking-wider"
        />
      </label>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {state.error}
          {state.reason === "locked" && (minutes > 0 ? ` Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` : " Try again later.")}
          {state.attemptsLeft !== undefined && ` ${state.attemptsLeft} attempt${state.attemptsLeft === 1 ? "" : "s"} left.`}
        </p>
      )}
      <button type="submit" disabled={pending} className="w-full rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Checking…" : "Verify"}
      </button>
    </form>
  );
}

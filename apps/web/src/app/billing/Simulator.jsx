"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { simulateWebhooks } from "@/app/actions";

const SCENARIOS = [
  ["subscribe", "Subscribe", "Checkout completed, then the first payment"],
  ["payment-failed", "Payment fails", "The account becomes past due"],
  ["duplicate", "Duplicate delivery", "The same payment event sent twice: the second is skipped"],
  ["simultaneous", "10 at once", "One event delivered 10 times at the same moment: processed exactly once"],
  ["cancel", "Cancel", "The subscription is deleted"],
];

/** What a delivery's response means, in words. */
function outcome({ status, body }) {
  if (status === 200 && body?.duplicate) return ["skipped: already processed", "text-slate-600"];
  if (status === 200 && body?.unhandled) return ["acknowledged, no handler", "text-slate-600"];
  if (status === 200) return ["processed", "text-emerald-700"];
  if (status === 409) return ["busy: being processed by another request, Stripe retries", "text-amber-700"];
  return [body?.error ?? "failed", "text-rose-700"];
}

/**
 * Sends signed, Stripe-style events to the API's real webhook route, so stripe-webhook-kit
 * can be tried without a Stripe account. Only available outside production.
 */
export function Simulator({ localSecret }) {
  const router = useRouter();
  const [result, setResult] = useState(null);
  const [pending, startTransition] = useTransition();

  const run = (scenario) =>
    startTransition(async () => {
      setResult(await simulateWebhooks(scenario));
      router.refresh(); // reload the plan, payments and events
    });

  return (
    <section className="rounded-2xl border border-dashed border-brand/50 bg-teal-50/40 p-6">
      <h2 className="font-semibold">Webhook simulator</h2>
      <p className="mt-1 text-sm text-muted">
        Sends Stripe-style events, signed with the endpoint&apos;s secret
        {localSecret ? " (a local-only one, since STRIPE_WEBHOOK_SECRET isn't set)" : ""}, to the real{" "}
        <code className="font-mono">POST /api/stripe/webhook</code> route.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {SCENARIOS.map(([scenario, label, hint]) => (
          <button
            key={scenario}
            type="button"
            title={hint}
            disabled={pending}
            onClick={() => run(scenario)}
            className="rounded-lg border border-line bg-card px-3 py-2 text-sm hover:border-brand disabled:opacity-50"
          >
            {label}
          </button>
        ))}
      </div>

      {result?.error && (
        <p role="alert" className="mt-4 text-sm text-rose-700">
          {result.error}
        </p>
      )}
      {result?.deliveries && (
        <div role="status" className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-muted">
              <tr>
                <th className="py-1 pr-4 font-medium">#</th>
                <th className="py-1 pr-4 font-medium">Event</th>
                <th className="py-1 pr-4 font-medium">HTTP</th>
                <th className="py-1 font-medium">Result</th>
              </tr>
            </thead>
            <tbody>
              {result.deliveries.map((delivery, i) => {
                const [text, tone] = outcome(delivery);
                return (
                  <tr key={i} className="border-t border-line">
                    <td className="py-1 pr-4 text-muted">{i + 1}</td>
                    <td className="py-1 pr-4 font-mono text-xs">
                      {delivery.type}
                      <span className="block text-muted">{delivery.eventId}</span>
                    </td>
                    <td className="py-1 pr-4 font-mono">{delivery.status}</td>
                    <td className={`py-1 ${tone}`}>{text}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

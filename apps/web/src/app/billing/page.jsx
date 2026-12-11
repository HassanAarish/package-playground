import { startCheckout } from "@/app/actions";
import { formatDate, formatMoney } from "@/lib/format";
import { apiAsUser, requireAccount } from "@/lib/session";
import { Simulator } from "./Simulator";

export const metadata = { title: "Billing" };

const statusLabel = {
  none: ["No subscription", "bg-slate-100 text-slate-600"],
  active: ["Active", "bg-emerald-50 text-emerald-700"],
  trialing: ["Trialing", "bg-sky-50 text-sky-700"],
  past_due: ["Past due", "bg-amber-50 text-amber-800"],
  canceled: ["Canceled", "bg-slate-100 text-slate-500"],
};

const card = "rounded-2xl border border-line bg-card p-6";

export default async function BillingPage({ searchParams }) {
  await requireAccount("/billing");
  const { checkout } = await searchParams;
  const { account, plan, stripe, payments, activity } = await apiAsUser("/api/billing");
  const [label, tone] = statusLabel[account.billing.status] ?? statusLabel.none;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Billing</h1>
        <p className="mt-1 text-sm text-muted">
          Built with <code className="font-mono">stripe-webhook-kit</code>: the subscription below only changes through
          signed Stripe webhook events, each processed exactly once.
        </p>
      </div>

      {checkout === "success" && (
        <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Payment done. Your plan updates as soon as Stripe&apos;s webhook arrives.
        </p>
      )}
      {checkout === "canceled" && (
        <p role="status" className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">
          Checkout was canceled. Nothing was charged.
        </p>
      )}

      <section className={`${card} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <p className="text-sm text-muted">{plan.name}</p>
          <p className="mt-1 text-xl font-semibold">
            {formatMoney(plan.amount)} <span className="text-sm font-normal text-muted">/ {plan.interval}</span>
          </p>
          <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>{label}</span>
          {account.billing.stripeCustomerId && (
            <p className="mt-2 font-mono text-xs text-muted">{account.billing.stripeCustomerId}</p>
          )}
        </div>
        <form action={startCheckout}>
          <button
            type="submit"
            disabled={!stripe.checkoutEnabled}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Subscribe with Stripe (test mode)
          </button>
          {!stripe.checkoutEnabled && (
            <p className="mt-2 max-w-xs text-xs text-muted">
              Add <code className="font-mono">STRIPE_SECRET_KEY</code> (a test key) to <code className="font-mono">.env</code>{" "}
              to try real Checkout. The simulator below works without it.
            </p>
          )}
        </form>
      </section>

      {stripe.simulatorEnabled && <Simulator localSecret={stripe.localWebhookSecret} />}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className="font-semibold">Payments</h2>
          {payments.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No payments yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-sm">
              {payments.map((payment) => (
                <li key={payment._id} className="flex justify-between gap-4 py-2">
                  <span className="truncate font-mono text-xs text-muted">{payment._id}</span>
                  <span className="whitespace-nowrap">
                    {formatMoney(payment.amount)} · {formatDate(payment.paidAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={card}>
          <h2 className="font-semibold">Webhook events</h2>
          <p className="mt-1 text-xs text-muted">Newest first, with stripe-webhook-kit&apos;s record of each one.</p>
          {activity.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No events yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-sm">
              {activity.map((event) => (
                <li key={event._id} className="py-2">
                  <div className="flex justify-between gap-4">
                    <span>{event.summary}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                      {event.record?.status === "done" ? "processed once" : event.record?.status ?? "—"}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-muted">
                    {event.type} · {event._id}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

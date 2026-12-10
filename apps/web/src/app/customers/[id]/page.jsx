import Link from "next/link";
import { notFound } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";

export const metadata = { title: "Customer" };

export default async function CustomerPage({ params }) {
  const { id } = await params;
  let customer;
  try {
    customer = await api(`/api/customers/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const details = [
    ["Email", customer.email],
    ["Company", customer.company],
    ["Country", customer.country],
    ["Plan", customer.plan],
    ["Status", customer.status.replace("_", " ")],
    ["Monthly spend", formatMoney(customer.monthlySpend)],
    ["Signed up", formatDate(customer.signedUpAt)],
    ["Id", customer._id],
  ];

  return (
    <div className="space-y-5">
      <Link href="/customers" className="text-sm text-muted hover:text-ink">
        ← Customers
      </Link>
      <h1 className="text-2xl font-semibold">{customer.name}</h1>
      <dl className="grid max-w-xl grid-cols-[10rem_1fr] gap-y-3 rounded-2xl border border-line bg-card p-6 text-sm">
        {details.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="first-letter:uppercase">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

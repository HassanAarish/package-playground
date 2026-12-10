"use client";

import { useRouter } from "next/navigation";
import { DynamicTable } from "dynamic-table-pkg";
import "dynamic-table-pkg/dist/dynamic-table-pkg.css";
import { formatDate, formatMoney } from "@/lib/format";

const statusStyles = {
  active: "bg-emerald-50 text-emerald-700",
  trialing: "bg-sky-50 text-sky-700",
  past_due: "bg-amber-50 text-amber-800",
  canceled: "bg-slate-100 text-slate-500",
};

const columns = [
  {
    key: "name",
    header: "Customer",
    sortable: true,
    width: "30%",
    render: (c) => (
      <span className="block">
        <span className="block font-medium text-ink">{c.name}</span>
        <span className="block text-xs text-muted">{c.email}</span>
      </span>
    ),
  },
  { key: "company", header: "Company", sortable: true },
  { key: "country", header: "Country", sortable: true },
  { key: "plan", header: "Plan", sortable: true, cellClassName: "capitalize" },
  {
    key: "status",
    header: "Status",
    sortable: true,
    render: (c) => (
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusStyles[c.status]}`}>
        {c.status.replace("_", " ")}
      </span>
    ),
  },
  {
    key: "monthlySpend",
    header: "Monthly",
    sortable: true,
    align: "right",
    cellClassName: "tabular-nums",
    render: (c) => formatMoney(c.monthlySpend),
  },
  {
    key: "signedUpAt",
    header: "Signed up",
    sortable: true,
    align: "right",
    render: (c) => formatDate(c.signedUpAt),
  },
];

/**
 * dynamic-table-pkg with data the server already paged: the rows are exactly this page,
 * and every change (page, size, sort) only updates the URL. The server component then
 * loads the new page, and `loading` shows while it does.
 */
export function CustomersTable({ rows, totalCount, page, pageSize, pageSizeOptions, sort, filtered, update, isPending }) {
  const router = useRouter();

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card">
      <DynamicTable
        columns={columns}
        data={rows}
        totalCount={totalCount}
        page={page}
        pageSize={pageSize}
        pageSizeOptions={pageSizeOptions}
        sort={sort}
        loading={isPending}
        rowKey="_id"
        onRowClick={(customer) => router.push(`/customers/${customer._id}`)}
        rowClassName={(customer) => (customer.status === "canceled" ? "opacity-60" : undefined)}
        showSummary
        onPageChange={(next) => update({ page: next > 1 ? next : null })}
        onPageSizeChange={(size) => update({ size, page: null })}
        onSortChange={(next) => update({ sort: next?.key, dir: next?.direction, page: null })}
        renderEmpty={() =>
          filtered ? (
            <span>
              No customers match these filters.{" "}
              <button type="button" className="font-medium text-brand underline" onClick={() => update({ q: null, status: null, page: null })}>
                Clear filters
              </button>
            </span>
          ) : (
            "No customers yet."
          )
        }
      />
    </div>
  );
}

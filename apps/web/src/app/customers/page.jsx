import { Suspense } from "react";
import { api } from "@/lib/api";
import { CustomersTable } from "./CustomersTable";
import { Filters } from "./Filters";

export const metadata = { title: "Customers" };

const PAGE_SIZES = [10, 25, 50];
const SORTABLE = ["name", "company", "country", "plan", "status", "monthlySpend", "signedUpAt"];

const first = (value) => (Array.isArray(value) ? value[0] : value);

/**
 * The page, size, sort and filters live in the URL (?page=3&size=25&sort=name&dir=asc&q=khan),
 * so the server loads just that page from the API, and links and the back button work.
 */
export default async function CustomersPage({ searchParams }) {
  const params = await searchParams;
  const page = Math.max(1, Number(first(params.page)) || 1);
  const size = PAGE_SIZES.includes(Number(first(params.size))) ? Number(first(params.size)) : 25;
  const sortKey = first(params.sort);
  const sort = sortKey && SORTABLE.includes(sortKey) ? { key: sortKey, direction: first(params.dir) === "desc" ? "desc" : "asc" } : null;
  const q = first(params.q) ?? "";
  const status = first(params.status) ?? "";

  const query = new URLSearchParams({ page: String(page), pageSize: String(size) });
  if (sort) {
    query.set("sort", sort.key);
    query.set("dir", sort.direction);
  }
  if (q) query.set("q", q);
  if (status) query.set("status", status);
  const data = await api(`/api/customers?${query}`);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Customers</h1>
        <p className="mt-1 text-sm text-muted">
          Built with <code className="font-mono">dynamic-table-pkg</code>: each page is loaded and sorted by the API, and
          the table shows exactly that page.
        </p>
      </div>
      <Suspense>
        <Filters q={q} status={status} />
        <CustomersTable
          rows={data.rows}
          totalCount={data.totalCount}
          page={page}
          pageSize={size}
          pageSizeOptions={PAGE_SIZES}
          sort={sort}
          filtered={Boolean(q || status)}
        />
      </Suspense>
    </div>
  );
}

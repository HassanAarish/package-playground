import { redirect } from "next/navigation";
import { Suspense } from "react";
import { api } from "@/lib/api";
import { CustomersView } from "./CustomersView";

export const metadata = { title: "Customers" };

const PAGE_SIZES = [10, 25, 50];
const SORTABLE = ["name", "company", "country", "plan", "status", "monthlySpend", "signedUpAt"];
const STATUSES = ["active", "trialing", "past_due", "canceled"];

const first = (value) => (Array.isArray(value) ? value[0] : value);

/**
 * Reads the URL's settings. Anything a person could type or bookmark wrongly (page=2.5,
 * status=deleted, size=1000) falls back to the default instead of breaking the page.
 */
function readParams(params) {
  const pageNumber = Number(first(params.page));
  const sizeNumber = Number(first(params.size));
  const sortKey = first(params.sort);
  const status = first(params.status);
  return {
    page: Number.isInteger(pageNumber) && pageNumber >= 1 ? pageNumber : 1,
    size: PAGE_SIZES.includes(sizeNumber) ? sizeNumber : 25,
    sort:
      sortKey && SORTABLE.includes(sortKey)
        ? { key: sortKey, direction: first(params.dir) === "desc" ? "desc" : "asc" }
        : null,
    q: (first(params.q) ?? "").trim(),
    status: STATUSES.includes(status) ? status : "",
  };
}

/**
 * The page, size, sort and filters live in the URL (?page=3&size=25&sort=name&dir=asc&q=khan),
 * so the server loads just that page from the API, and links and the back button work.
 */
export default async function CustomersPage({ searchParams }) {
  const params = await searchParams;
  const { page, size, sort, q, status } = readParams(params);

  const query = new URLSearchParams({ page: String(page), pageSize: String(size) });
  if (sort) {
    query.set("sort", sort.key);
    query.set("dir", sort.direction);
  }
  if (q) query.set("q", q);
  if (status) query.set("status", status);
  const data = await api(`/api/customers?${query}`);

  // A page past the end (an old link, or a larger page size): go to the last page instead.
  const lastPage = Math.max(1, Math.ceil(data.totalCount / size));
  if (page > lastPage) {
    const url = new URLSearchParams();
    for (const [name, value] of Object.entries(params)) if (first(value) !== undefined) url.set(name, first(value));
    if (lastPage > 1) url.set("page", String(lastPage));
    else url.delete("page");
    redirect(`/customers${url.size ? `?${url}` : ""}`);
  }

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
        <CustomersView
          rows={data.rows}
          totalCount={data.totalCount}
          page={page}
          pageSize={size}
          pageSizeOptions={PAGE_SIZES}
          sort={sort}
          q={q}
          status={status}
        />
      </Suspense>
    </div>
  );
}

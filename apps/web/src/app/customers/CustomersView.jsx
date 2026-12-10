"use client";

import { CustomersTable } from "./CustomersTable";
import { Filters } from "./Filters";
import { useUrlState } from "./useUrlState";

/**
 * The filters and the table share one URL updater, so any change (search, status, page,
 * sort) shows the table's loading state while the server loads the new page.
 */
export function CustomersView({ q, status, ...table }) {
  const { update, isPending } = useUrlState();
  return (
    <>
      {/* key: a new search box when the URL's search changes (Back, Clear filters), so it shows the current text */}
      <Filters key={q} q={q} status={status} update={update} />
      <CustomersTable {...table} filtered={Boolean(q || status)} update={update} isPending={isPending} />
    </>
  );
}

"use client";

import { useState } from "react";

const STATUSES = [
  ["", "All statuses"],
  ["active", "Active"],
  ["trialing", "Trialing"],
  ["past_due", "Past due"],
  ["canceled", "Canceled"],
];

/** Search and status filter. Both go into the URL, and back to page 1. */
export function Filters({ q, status, update }) {
  const [text, setText] = useState(q);

  const search = (event) => {
    event.preventDefault();
    update({ q: text.trim(), page: null });
  };

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <form onSubmit={search} role="search" className="flex gap-2">
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Search name, email or company"
          aria-label="Search customers"
          className="w-72 rounded-lg border border-line bg-card px-3 py-2 text-sm"
        />
        <button type="submit" className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">
          Search
        </button>
      </form>
      <select
        aria-label="Filter by status"
        value={status}
        onChange={(event) => update({ status: event.target.value, page: null })}
        className="rounded-lg border border-line bg-card px-3 py-2 text-sm"
      >
        {STATUSES.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

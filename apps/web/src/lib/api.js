/**
 * Calls the API from the web app's server (server components and server actions).
 * The browser never talks to the API directly.
 */
const API_URL = process.env.API_URL ?? "http://localhost:4500";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, init = {}) {
  const res = await fetch(API_URL + path, {
    ...init,
    headers: { "content-type": "application/json", ...init.headers },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.error ?? `API request failed (${res.status})`);
  return body;
}

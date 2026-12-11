/**
 * Calls the API from the web app's server (server components and server actions).
 * The browser never talks to the API directly.
 */
// `||`, not `??`: a blank setting (API_URL= in .env) means "not set".
const API_URL = process.env.API_URL?.trim() || "http://localhost:4500";

export class ApiError extends Error {
  /** `body` is the API's answer, e.g. { error, reason, attemptsLeft } for a wrong code. */
  constructor(status, message, body = {}) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export async function api(path, init = {}) {
  const res = await fetch(API_URL + path, {
    ...init,
    headers: { "content-type": "application/json", ...init.headers },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.error ?? `API request failed (${res.status})`, body);
  return body;
}

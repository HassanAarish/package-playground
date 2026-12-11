import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { api, ApiError } from "./api";

/** The sign-in token lives in an httpOnly cookie, so the browser's JavaScript can't read it. */
export const SESSION_COOKIE = "playground_session";
const WEEK = 7 * 24 * 60 * 60;

export async function getToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function setSession(token) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: WEEK,
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/**
 * Between the password and the 2FA code, the API's short-lived ticket waits in its own
 * httpOnly cookie, never in the page. It only works for the code step.
 */
export const TICKET_COOKIE = "playground_2fa_ticket";

export async function setTicket(ticket) {
  (await cookies()).set(TICKET_COOKIE, ticket, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/login",
    maxAge: 5 * 60,
  });
}

export async function getTicket() {
  return (await cookies()).get(TICKET_COOKIE)?.value ?? null;
}

export async function clearTicket() {
  (await cookies()).delete({ name: TICKET_COOKIE, path: "/login" });
}

/** Calls the API as the signed-in user. */
export async function apiAsUser(path, init = {}) {
  const token = await getToken();
  return api(path, { ...init, headers: { ...init.headers, ...(token && { authorization: `Bearer ${token}` }) } });
}

/** The signed-in account, or null (no cookie, or an expired or unknown token). */
export async function getAccount() {
  if (!(await getToken())) return null;
  try {
    return (await apiAsUser("/api/auth/me")).account;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/** The signed-in account; otherwise sends the person to sign in, and back here afterwards. */
export async function requireAccount(returnTo) {
  const account = await getAccount();
  if (!account) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return account;
}

/** Only paths on this site, so a crafted ?next= link can't send people elsewhere after signing in. */
export function safeReturnPath(value) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : "/billing";
}

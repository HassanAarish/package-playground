"use server";

import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { api, ApiError } from "@/lib/api";
import {
  apiAsUser,
  clearSession,
  clearTicket,
  getTicket,
  safeReturnPath,
  setSession,
  setTicket,
} from "@/lib/session";

/**
 * Runs an API call. A failure the person should see (4xx, or any API error with
 * `allErrors`) becomes { error, status, ...details } for the page to show.
 */
async function attempt(call, { allErrors = false } = {}) {
  try {
    return await call();
  } catch (error) {
    if (error instanceof ApiError && (allErrors || error.status < 500)) {
      return { ...error.body, error: error.message, status: error.status };
    }
    throw error;
  }
}

/** Sign-in and sign-up forms: shows the error, or signs in and redirects. */
async function authenticate(path, body, returnTo) {
  const result = await attempt(() => api(path, { method: "POST", body: JSON.stringify(body) }));
  if (result.error) return { error: result.error, values: { ...body, password: "" } };
  const next = safeReturnPath(returnTo);
  // Two-factor authentication is on: the password was right, now the code.
  if (result.twoFactorRequired) {
    await setTicket(result.ticket);
    redirect(`/login/2fa?next=${encodeURIComponent(next)}`);
  }
  await setSession(result.token);
  redirect(next);
}

export async function signIn(_state, formData) {
  return authenticate(
    "/api/auth/login",
    { email: String(formData.get("email") ?? ""), password: String(formData.get("password") ?? "") },
    formData.get("next"),
  );
}

export async function signUp(_state, formData) {
  return authenticate(
    "/api/auth/signup",
    {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
    },
    formData.get("next"),
  );
}

/** The second sign-in step: a code from the authenticator app, or a backup code. */
export async function verifySecondStep(_state, formData) {
  const next = safeReturnPath(formData.get("next"));
  const startAgain = () => redirect(`/login?next=${encodeURIComponent(next)}&expired=1`);
  const ticket = await getTicket();
  if (!ticket) startAgain();
  const result = await attempt(() =>
    api("/api/auth/login/2fa", { method: "POST", body: JSON.stringify({ ticket, code: String(formData.get("code") ?? "") }) }),
  );
  if (result.error) {
    // No reason: the ticket itself is expired or used. not-enabled: 2FA was turned off meanwhile.
    // Either way this ticket is done: the password step has to start again.
    if ((result.status === 401 && !result.reason) || result.reason === "not-enabled") {
      await clearTicket();
      startAgain();
    }
    return result;
  }
  await clearTicket();
  await setSession(result.token);
  redirect(next);
}

export async function signOut() {
  await clearSession();
  redirect("/");
}

/** Opens Stripe Checkout (test mode) for the subscription. */
export async function startCheckout() {
  const { url } = await apiAsUser("/api/billing/checkout", { method: "POST" });
  redirect(url);
}

/** Sends signed test events to the real webhook route, and returns what each delivery got back. */
export async function simulateWebhooks(scenario) {
  return attempt(() => apiAsUser("/api/billing/simulate", { method: "POST", body: JSON.stringify({ scenario }) }), {
    allErrors: true,
  });
}

// ---- Two-factor authentication (two-factor-kit) ----

/** Starts 2FA setup: the secret, and its QR code as an image. */
export async function startTwoFactorSetup() {
  const result = await attempt(() => apiAsUser("/api/security/2fa/setup", { method: "POST" }));
  if (result.error) return result;
  const qr = await QRCode.toDataURL(result.uri, { margin: 1, width: 220 });
  return { secret: result.secret, qr, expiresAt: result.expiresAt };
}

/** Posts { code } to a 2FA route as the signed-in user. */
function postCode(path, code) {
  return attempt(() => apiAsUser(path, { method: "POST", body: JSON.stringify({ code: String(code ?? "") }) }));
}

/**
 * Keeps the fresh session the API gives when 2FA is turned on or off (all other sessions,
 * including this browser's old one, have just been ended).
 */
async function keepFreshSession(result) {
  if (result.token) await setSession(result.token);
  const { token, ...rest } = result;
  void token;
  return rest;
}

/** Confirms setup with the first code; returns the backup codes. */
export async function confirmTwoFactor(code) {
  return keepFreshSession(await postCode("/api/security/2fa/confirm", code));
}

/** New backup codes, with a code from the app. */
export async function regenerateBackupCodes(code) {
  return postCode("/api/security/2fa/backup-codes", code);
}

/** Turns 2FA off, with an app code or a backup code. */
export async function disableTwoFactor(code) {
  return keepFreshSession(await postCode("/api/security/2fa/disable", code));
}

// ---- Live notifications (realtime-notify-kit) ----

/**
 * A short-lived token for the browser's notifications socket. The browser can't read the
 * httpOnly session cookie, so the web app's server gets one for it on every (re)connect.
 */
export async function getSocketToken() {
  return attempt(() => apiAsUser("/api/notifications/socket-token", { method: "POST" }));
}

/** Sends a test notification to the signed-in account. */
export async function sendTestNotification() {
  return attempt(() => apiAsUser("/api/notifications/test", { method: "POST" }), { allErrors: true });
}

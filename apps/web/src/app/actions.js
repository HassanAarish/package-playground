"use server";

import { redirect } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { apiAsUser, clearSession, safeReturnPath, setSession } from "@/lib/session";

/** For useActionState forms: returns { error } to show, or redirects on success. */
async function authenticate(path, body, returnTo) {
  let result;
  try {
    result = await api(path, { method: "POST", body: JSON.stringify(body) });
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) return { error: error.message, values: { ...body, password: "" } };
    throw error;
  }
  await setSession(result.token);
  redirect(safeReturnPath(returnTo));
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
  try {
    return await apiAsUser("/api/billing/simulate", { method: "POST", body: JSON.stringify({ scenario }) });
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    throw error;
  }
}

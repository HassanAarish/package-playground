import { MongoStore, TwoFactor, TwoFactorError } from "two-factor-kit";
import { HttpError } from "../errors.js";

/**
 * two-factor-kit: authenticator app setup, one-time codes that work once, backup codes and
 * a lockout after wrong codes. Secrets are stored encrypted in MongoDB.
 *
 * @param {import("mongodb").Db} db
 */
export function createTwoFactor(db, env) {
  return new TwoFactor({
    issuer: "Package Playground",
    encryptionKey: env.twoFactorKey,
    store: new MongoStore(db.collection("two_factor")),
  });
}

/**
 * Runs a two-factor-kit call. If the stored secret can't be decrypted (TWO_FACTOR_KEY
 * changed), answers 503 with a clear message instead of crashing. 2FA is deliberately not
 * turned off automatically: that would let anyone with just the password in.
 */
export async function withTwoFactor(call) {
  try {
    return await call();
  } catch (error) {
    if (error instanceof TwoFactorError && (error.code === "DECRYPTION_FAILED" || error.code === "UNKNOWN_KEY")) {
      throw new HttpError(503, "Two-factor authentication can't be checked: the server's 2FA key changed. Contact support.");
    }
    if (error instanceof TwoFactorError && error.code === "ALREADY_ENABLED") {
      throw new HttpError(409, "Two-factor authentication is already on.");
    }
    throw error;
  }
}

/** The HTTP answer for a code that wasn't accepted. */
export function codeFailure(result) {
  switch (result.reason) {
    case "locked":
      return { status: 429, body: { error: "Too many wrong codes.", reason: result.reason, retryAfterMs: result.retryAfterMs } };
    case "code-already-used":
      return { status: 401, body: { error: "That code was already used. Wait for the next one.", reason: result.reason, attemptsLeft: result.attemptsLeft } };
    case "invalid-code":
      return { status: 401, body: { error: "That code isn't right.", reason: result.reason, attemptsLeft: result.attemptsLeft } };
    case "not-enabled":
      return { status: 409, body: { error: "Two-factor authentication isn't on.", reason: result.reason } };
    case "no-setup":
    case "setup-expired":
      return { status: 409, body: { error: "The setup expired. Start again.", reason: result.reason } };
    default:
      return { status: 400, body: { error: "The code wasn't accepted.", reason: result.reason } };
  }
}

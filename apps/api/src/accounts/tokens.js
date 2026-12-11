import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

/**
 * Two kinds of token, marked by `purpose` so neither can be used as the other:
 * - "session": signed in, for 7 days. Carries the account's session version (`v`): when
 *   it changes (2FA turned on or off), every older session stops working.
 * - "2fa": the password was right, but the code from the authenticator app is still
 *   needed. Valid for 5 minutes, for the second sign-in step only, and only once (`jti`).
 * - "socket": lets the browser connect to live notifications. Valid for 5 minutes (each
 *   reconnect gets a new one), and carries the session version like a session does.
 */
export function signSession(account, secret) {
  return jwt.sign({ sub: String(account._id), purpose: "session", v: account.sessionVersion ?? 0 }, secret, {
    expiresIn: "7d",
  });
}

export function signSocketToken(account, secret) {
  return jwt.sign({ sub: String(account._id), purpose: "socket", v: account.sessionVersion ?? 0 }, secret, {
    expiresIn: "5m",
  });
}

export function signTicket(accountId, secret) {
  return jwt.sign({ sub: String(accountId), purpose: "2fa", jti: randomUUID() }, secret, { expiresIn: "5m" });
}

/** The payload of a valid token with this purpose, or null. */
export function readToken(token, purpose, secret) {
  try {
    const payload = jwt.verify(token ?? "", secret);
    return payload.purpose === purpose && typeof payload.sub === "string" ? payload : null;
  } catch {
    return null;
  }
}

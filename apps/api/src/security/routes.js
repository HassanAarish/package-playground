import { Router } from "express";
import { endAllSessions } from "../accounts/accounts.js";
import { requireAuth } from "../accounts/routes.js";
import { signSession } from "../accounts/tokens.js";
import { codeFailure, withTwoFactor } from "./twoFactor.js";

/**
 * Two-factor authentication settings for the signed-in account (two-factor-kit).
 *
 * Turning 2FA on or off ends every other session of the account (someone who signed in
 * with a stolen password is signed out), and gives this one a fresh token.
 *
 * @param {import("mongodb").Db} db
 * @param {import("two-factor-kit").TwoFactor} twoFactor
 */
export function securityRoutes(db, env, twoFactor, notifications) {
  const router = Router();
  router.use(requireAuth(db, env.jwtSecret));
  const id = (req) => String(req.accountId);
  const code = (req) => String(req.body?.code ?? "");
  /** Ends every session (and its live-notification sockets), and returns a fresh token for this one. */
  const freshSession = async (req) => {
    const account = await endAllSessions(db, req.accountId);
    await notifications.disconnectOldSessions(account._id, account.sessionVersion);
    return signSession(account, env.jwtSecret);
  };
  const send = async (res, result, ok) => {
    if (result.ok) return res.json(await ok(result));
    const { status, body } = codeFailure(result);
    res.status(status).json(body);
  };

  // GET /api/security: is 2FA on, backup codes left, lockout
  router.get("/", async (req, res) => {
    res.json({ twoFactor: await twoFactor.status(id(req)) });
  });

  // POST /api/security/2fa/setup: a new secret and its otpauth:// link (for the QR code)
  router.post("/2fa/setup", async (req, res) => {
    res.json(await withTwoFactor(() => twoFactor.startSetup(id(req), { accountName: req.account.email })));
  });

  // POST /api/security/2fa/confirm  { code }: turns 2FA on; returns the backup codes once, and a fresh session
  router.post("/2fa/confirm", async (req, res) => {
    const result = await withTwoFactor(() => twoFactor.confirmSetup(id(req), code(req)));
    await send(res, result, async (r) => {
      const token = await freshSession(req);
      await notifications.send(req.accountId, {
        type: "security.2fa_enabled",
        title: "Two-factor authentication is on",
        body: "Your other sessions were signed out.",
      });
      return { backupCodes: r.backupCodes, token };
    });
  });

  // POST /api/security/2fa/backup-codes  { code }: new backup codes; needs a code from the app
  router.post("/2fa/backup-codes", async (req, res) => {
    const result = await withTwoFactor(() => twoFactor.regenerateBackupCodes(id(req), code(req)));
    await send(res, result, async (r) => {
      await notifications.send(req.accountId, {
        type: "security.backup_codes",
        title: "New backup codes",
        body: "Your old backup codes no longer work.",
      });
      return { backupCodes: r.backupCodes };
    });
  });

  // POST /api/security/2fa/disable  { code }: turns 2FA off, with an app code or a backup code
  router.post("/2fa/disable", async (req, res) => {
    const result = await withTwoFactor(() => twoFactor.disable(id(req), code(req)));
    await send(res, result, async () => {
      const token = await freshSession(req);
      await notifications.send(req.accountId, {
        type: "security.2fa_disabled",
        title: "Two-factor authentication is off",
        body: "Your other sessions were signed out.",
      });
      return { ok: true, token };
    });
  });

  return router;
}

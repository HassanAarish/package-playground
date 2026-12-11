import bcrypt from "bcryptjs";
import { Router } from "express";
import { ObjectId } from "mongodb";
import { HttpError } from "../errors.js";
import { codeFailure, withTwoFactor } from "../security/twoFactor.js";
import { accountsCollection, createAccount, publicAccount, usedTicketsCollection } from "./accounts.js";
import { readToken, signSession, signTicket } from "./tokens.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// A real hash to compare against when the email is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const TICKET_EXPIRED = "This sign-in expired. Enter your password again.";

/**
 * Requires `Authorization: Bearer <session token>` for an account whose sessions haven't
 * been ended since (see endAllSessions). Puts the account on `req.account`.
 *
 * @param {import("mongodb").Db} db
 */
export function requireAuth(db, jwtSecret) {
  const accounts = accountsCollection(db);
  return async (req, _res, next) => {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    const payload = readToken(token, "session", jwtSecret);
    const account = payload && ObjectId.isValid(payload.sub) ? await accounts.findOne({ _id: new ObjectId(payload.sub) }) : null;
    if (!account || (account.sessionVersion ?? 0) !== payload.v) return next(new HttpError(401, "Sign in first"));
    req.account = account;
    req.accountId = account._id;
    next();
  };
}

/**
 * @param {import("mongodb").Db} db
 * @param {import("two-factor-kit").TwoFactor} twoFactor
 */
export function authRoutes(db, env, twoFactor, notifications) {
  const router = Router();
  const accounts = accountsCollection(db);
  const session = (account) => ({ token: signSession(account, env.jwtSecret), account: publicAccount(account) });

  // POST /api/auth/signup  { name, email, password }
  router.post("/signup", async (req, res) => {
    const name = String(req.body?.name ?? "").trim();
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    if (!name || name.length > 80) throw new HttpError(400, "Enter your name (up to 80 characters)");
    if (!EMAIL.test(email) || email.length > 200) throw new HttpError(400, "Enter a valid email address");
    if (password.length < 8 || password.length > 200) throw new HttpError(400, "Use a password of at least 8 characters");
    let account;
    try {
      account = await createAccount(db, { name, email, password });
    } catch (error) {
      if (error?.code === 11000) throw new HttpError(409, "An account with this email already exists");
      throw error;
    }
    res.status(201).json(session(account));
  });

  // POST /api/auth/login  { email, password }
  // With 2FA on, answers { twoFactorRequired: true, ticket } instead of a session.
  router.post("/login", async (req, res) => {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    const account = await accounts.findOne({ email });
    const matches = await bcrypt.compare(password, account?.passwordHash ?? DUMMY_HASH);
    if (!account || !matches) throw new HttpError(401, "Wrong email or password");
    if (await twoFactor.isEnabled(String(account._id))) {
      res.json({ twoFactorRequired: true, ticket: signTicket(account._id, env.jwtSecret) });
      return;
    }
    res.json(session(account));
  });

  // POST /api/auth/login/2fa  { ticket, code }: the second step, with an app code or a backup code
  router.post("/login/2fa", async (req, res) => {
    const ticket = readToken(req.body?.ticket, "2fa", env.jwtSecret);
    if (!ticket?.jti) throw new HttpError(401, TICKET_EXPIRED);
    const result = await withTwoFactor(() => twoFactor.verify(ticket.sub, String(req.body?.code ?? "")));
    if (!result.ok) {
      const { status, body } = codeFailure(result);
      res.status(status).json(body);
      return;
    }
    // Each ticket signs in once: a copy of it (from a log or a proxy) can't make another session.
    try {
      await usedTicketsCollection(db).insertOne({ _id: ticket.jti, expiresAt: new Date(ticket.exp * 1000) });
    } catch (error) {
      if (error?.code === 11000) throw new HttpError(401, TICKET_EXPIRED);
      throw error;
    }
    const account = await accounts.findOne({ _id: new ObjectId(ticket.sub) });
    if (!account) throw new HttpError(401, TICKET_EXPIRED);
    if (result.method === "backup-code") {
      const left = result.backupCodesLeft;
      await notifications.send(account._id, {
        type: "security.backup_code_used",
        title: "Signed in with a backup code",
        body: `${left} backup code${left === 1 ? "" : "s"} left.${left <= 3 ? " Make new ones on the Security page." : ""}`,
      });
    }
    res.json({ ...session(account), method: result.method, backupCodesLeft: result.backupCodesLeft });
  });

  // GET /api/auth/me
  router.get("/me", requireAuth(db, env.jwtSecret), (req, res) => {
    res.json({ account: publicAccount(req.account) });
  });

  return router;
}

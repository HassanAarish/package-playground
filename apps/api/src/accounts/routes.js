import bcrypt from "bcryptjs";
import { Router } from "express";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { HttpError } from "../errors.js";
import { accountsCollection, createAccount, publicAccount } from "./accounts.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// A real hash to compare against when the email is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

const signToken = (account, secret) => jwt.sign({ sub: String(account._id) }, secret, { expiresIn: "7d" });

/** Requires `Authorization: Bearer <token>`, and puts the account id on `req.accountId`. */
export function requireAuth(jwtSecret) {
  return (req, _res, next) => {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    try {
      const { sub } = jwt.verify(token ?? "", jwtSecret);
      if (!ObjectId.isValid(sub)) throw new Error("bad subject");
      req.accountId = new ObjectId(sub);
      next();
    } catch {
      next(new HttpError(401, "Sign in first"));
    }
  };
}

export function authRoutes(db, env) {
  const router = Router();
  const accounts = accountsCollection(db);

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
    res.status(201).json({ token: signToken(account, env.jwtSecret), account: publicAccount(account) });
  });

  // POST /api/auth/login  { email, password }
  router.post("/login", async (req, res) => {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    const account = await accounts.findOne({ email });
    const matches = await bcrypt.compare(password, account?.passwordHash ?? DUMMY_HASH);
    if (!account || !matches) throw new HttpError(401, "Wrong email or password");
    res.json({ token: signToken(account, env.jwtSecret), account: publicAccount(account) });
  });

  // GET /api/auth/me
  router.get("/me", requireAuth(env.jwtSecret), async (req, res) => {
    const account = await accounts.findOne({ _id: req.accountId });
    if (!account) throw new HttpError(401, "Sign in first");
    res.json({ account: publicAccount(account) });
  });

  return router;
}

import bcrypt from "bcryptjs";

/**
 * @typedef {object} Account
 * @property {import("mongodb").ObjectId} _id
 * @property {string} name
 * @property {string} email          Lowercase.
 * @property {string} passwordHash   bcrypt.
 * @property {Date} createdAt
 * @property {Billing} billing
 * @property {number} sessionVersion  Bumped to end every session, e.g. when 2FA is turned on.
 *
 * @typedef {object} Billing
 * @property {"none" | "active" | "trialing" | "past_due" | "canceled"} status
 * @property {string | null} stripeCustomerId
 * @property {string | null} stripeSubscriptionId
 * @property {Date | null} updatedAt
 */

/** The account people can sign in with right away. Local test credentials only. */
export const DEMO_ACCOUNT = { name: "Demo User", email: "demo@playground.test", password: "playground-demo" };

export const accountsCollection = (db) => db.collection("accounts");

export const emptyBilling = () => ({ status: "none", stripeCustomerId: null, stripeSubscriptionId: null, updatedAt: null });

/** What the API sends about an account: never the password hash. */
export function publicAccount(account) {
  return { id: String(account._id), name: account.name, email: account.email, billing: account.billing };
}

export async function createAccount(db, { name, email, password }) {
  const account = {
    name,
    email: email.toLowerCase(),
    passwordHash: await bcrypt.hash(password, 10),
    createdAt: new Date(),
    billing: emptyBilling(),
    sessionVersion: 0,
  };
  const { insertedId } = await accountsCollection(db).insertOne(account);
  return { ...account, _id: insertedId };
}

export const usedTicketsCollection = (db) => db.collection("used_2fa_tickets");

/**
 * Ends every session of the account (they carry the old version), and returns the account
 * with its new version, so the person making the change can be given a fresh session.
 */
export async function endAllSessions(db, accountId) {
  return accountsCollection(db).findOneAndUpdate(
    { _id: accountId },
    { $inc: { sessionVersion: 1 } },
    { returnDocument: "after" },
  );
}

/** Creates the indexes accounts need, and the demo account if it's missing. */
export async function seedAccounts(db) {
  // Used 2FA tickets are only kept until they'd have expired anyway.
  await usedTicketsCollection(db).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  const accounts = accountsCollection(db);
  await accounts.createIndex({ email: 1 }, { unique: true });
  await accounts.createIndex({ "billing.stripeCustomerId": 1 }, { sparse: true });
  if (!(await accounts.findOne({ email: DEMO_ACCOUNT.email }))) await createAccount(db, DEMO_ACCOUNT);
}

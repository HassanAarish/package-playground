import bcrypt from "bcryptjs";

/**
 * @typedef {object} Account
 * @property {import("mongodb").ObjectId} _id
 * @property {string} name
 * @property {string} email          Lowercase.
 * @property {string} passwordHash   bcrypt.
 * @property {Date} createdAt
 * @property {Billing} billing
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
  };
  const { insertedId } = await accountsCollection(db).insertOne(account);
  return { ...account, _id: insertedId };
}

/** Creates the unique email index, and the demo account if it's missing. */
export async function seedAccounts(db) {
  const accounts = accountsCollection(db);
  await accounts.createIndex({ email: 1 }, { unique: true });
  await accounts.createIndex({ "billing.stripeCustomerId": 1 }, { sparse: true });
  if (!(await accounts.findOne({ email: DEMO_ACCOUNT.email }))) await createAccount(db, DEMO_ACCOUNT);
}

export const PLANS = ["free", "pro", "team"];
export const STATUSES = ["active", "trialing", "past_due", "canceled"];
export const CUSTOMER_COUNT = 312;

/**
 * @typedef {object} Customer
 * @property {string} _id   A readable, stable id, e.g. "cus_0042", so links and tests stay the same on every seed.
 * @property {string} name
 * @property {string} email
 * @property {string} company
 * @property {string} country
 * @property {"free" | "pro" | "team"} plan
 * @property {"active" | "trialing" | "past_due" | "canceled"} status
 * @property {number} monthlySpend  In cents.
 * @property {Date} signedUpAt
 */

const FIRST = ["Aisha", "Bilal", "Chen", "Diego", "Elena", "Farah", "Gabriel", "Hana", "Imran", "Julia", "Kenji", "Leila", "Marco", "Nadia", "Omar", "Priya", "Quinn", "Rania", "Sven", "Tara", "Usman", "Vera", "Wei", "Yusuf", "Zara"];
const LAST = ["Ahmed", "Becker", "Costa", "Dubois", "Evans", "Fischer", "Garcia", "Hassan", "Ito", "Jensen", "Khan", "Lopez", "Malik", "Novak", "Okafor", "Patel", "Rossi", "Silva", "Tanaka", "Weber"];
const COMPANIES = ["Northwind", "Bluepeak", "Orbitly", "Fernway", "Kitebox", "Lumenly", "Quarry Labs", "Saltmarsh", "Tidewater", "Vantage Works"];
const COUNTRIES = ["Pakistan", "United Kingdom", "Germany", "United States", "United Arab Emirates", "Canada", "Netherlands", "Japan", "Brazil", "Turkey"];
const PRICES = { free: 0, pro: 1_900, team: 4_900 };

/** A small seeded random generator (mulberry32): the same seed gives the same "random" data every time. */
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * The demo customers: always the same 312, so screenshots, tests and links stay stable.
 * @returns {Customer[]}
 */
export function demoCustomers() {
  const next = random(42);
  const pick = (list) => list[Math.floor(next() * list.length)];
  const start = Date.UTC(2025, 0, 1);
  const span = Date.UTC(2026, 11, 1) - start;

  return Array.from({ length: CUSTOMER_COUNT }, (_, i) => {
    const first = pick(FIRST);
    const last = pick(LAST);
    const company = pick(COMPANIES);
    const plan = pick(PLANS);
    const status = plan === "free" ? "active" : pick(STATUSES);
    const seats = plan === "team" ? 1 + Math.floor(next() * 9) : 1;
    return {
      _id: `cus_${String(i + 1).padStart(4, "0")}`,
      name: `${first} ${last}`,
      email: `${first}.${last}${i + 1}@${company.toLowerCase().replace(/\s+/g, "")}.example`.toLowerCase(),
      company,
      country: pick(COUNTRIES),
      plan,
      status,
      monthlySpend: status === "canceled" ? 0 : PRICES[plan] * seats,
      signedUpAt: new Date(start + Math.floor(next() * span)),
    };
  });
}

/** @param {import("mongodb").Db} db */
export const customersCollection = (db) => db.collection("customers");

/** Replaces the customers with the demo data, and creates the indexes the list queries use. */
export async function seedCustomers(db) {
  const customers = customersCollection(db);
  await customers.deleteMany({});
  await customers.insertMany(demoCustomers());
  await Promise.all(
    ["name", "email", "company", "country", "plan", "status", "monthlySpend", "signedUpAt"].map((field) =>
      customers.createIndex({ [field]: 1, _id: 1 }),
    ),
  );
  return CUSTOMER_COUNT;
}

/** Seeds only an empty database, so data in a real MongoDB isn't replaced on every start. */
export async function seedIfEmpty(db) {
  if ((await customersCollection(db).estimatedDocumentCount()) > 0) return false;
  await seedCustomers(db);
  return true;
}

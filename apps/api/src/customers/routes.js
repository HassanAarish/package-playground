import { Router } from "express";
import { HttpError } from "../errors.js";
import { PLANS, STATUSES, customersCollection } from "./seed.js";

/** Fields the list can be sorted by. Anything else is refused, so clients can't sort by arbitrary fields. */
const SORTABLE = ["name", "email", "company", "country", "plan", "status", "monthlySpend", "signedUpAt"];
const MAX_PAGE_SIZE = 100;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function oneOf(value, allowed, name) {
  if (value === undefined || value === "") return null;
  if (typeof value === "string" && allowed.includes(value)) return value;
  throw new HttpError(400, `${name} must be one of: ${allowed.join(", ")}`);
}

function positiveInt(value, fallback, name) {
  if (value === undefined || value === "") return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) throw new HttpError(400, `${name} must be a whole number of 1 or more`);
  return number;
}

/** Reads and checks the list query: ?page=3&pageSize=25&sort=name&dir=desc&q=khan&status=active&plan=pro */
export function parseListQuery(query) {
  return {
    page: positiveInt(query.page, 1, "page"),
    pageSize: Math.min(positiveInt(query.pageSize, 25, "pageSize"), MAX_PAGE_SIZE),
    sort: oneOf(query.sort, SORTABLE, "sort"),
    dir: oneOf(query.dir, ["asc", "desc"], "dir") ?? "asc",
    q: typeof query.q === "string" ? query.q.trim().slice(0, 100) : "",
    status: oneOf(query.status, STATUSES, "status"),
    plan: oneOf(query.plan, PLANS, "plan"),
  };
}

/** @param {import("mongodb").Db} db */
export function customerRoutes(db) {
  const router = Router();
  const customers = customersCollection(db);

  // GET /api/customers: one page, sorted and filtered on the server
  router.get("/", async (req, res) => {
    const query = parseListQuery(req.query);
    const filter = {};
    if (query.q) {
      const pattern = new RegExp(escapeRegex(query.q), "i");
      filter.$or = [{ name: pattern }, { email: pattern }, { company: pattern }];
    }
    if (query.status) filter.status = query.status;
    if (query.plan) filter.plan = query.plan;

    // _id last, so customers with equal values always come in the same order across pages.
    const direction = query.dir === "desc" ? -1 : 1;
    const sort = query.sort ? { [query.sort]: direction, _id: direction } : { signedUpAt: -1, _id: -1 };

    const [rows, totalCount] = await Promise.all([
      customers
        .find(filter)
        .sort(sort)
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .toArray(),
      customers.countDocuments(filter),
    ]);
    res.json({ rows, totalCount, page: query.page, pageSize: query.pageSize });
  });

  // GET /api/customers/:id
  router.get("/:id", async (req, res) => {
    const customer = await customers.findOne({ _id: req.params.id });
    if (!customer) throw new HttpError(404, "No customer with this id");
    res.json(customer);
  });

  return router;
}

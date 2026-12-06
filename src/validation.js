import { HttpError } from "./middleware/errorHandler.js";

export const STATUSES = ["applied", "interview", "offer", "rejected"];

const text = (value) => (typeof value === "string" ? value.trim() : "");

function fail(errors, message) {
  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, message, errors);
  }
}

function isRealDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}


// -- Accounts --
// prevents your server from crashing
export function validateApplication(body = {}) {
    const errors = {};

    const company = text(body.company);
    const role = text(body.role);
    const link = text(body.link);
    const notes = text(body.notes);
    const status = body.status ?? "applied";
    const appliedOn = body.appliedOn ?? null;

    if (!company) errors.company = "Company is required.";
    else if (company.length > 120) errors.company = "Company must be 120 characters or fewer.";

    if (!role) errors.role = "Role is required.";
    else if (role.length > 120) errors.role = "Role must be 120 characters or fewer.";

    if (link && !/^https?:\/\/\S+$/.test(link)) errors.link = "Link must start with http:// or https://.";

    if (!STATUSES.includes(status)) errors.status = `Status must be one of: ${STATUSES.join(", ")}.`;

    if (appliedOn !== null && !isRealDate(appliedOn)) errors.appliedOn = "Applied date must be a real date in YYYY-MM-DD format.";
    if (notes.length > 5000) errors.notes = "Notes must be 5000 characters or fewer.";

    if (Object.keys(errors).length > 0) {
        throw new HttpError(400, "Invalid application data.", errors);
    }

    return { company, role, link: link || null, status, appliedOn, notes: notes || null };
}



// -- Accounts --
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegistration(body = {}) {
  const errors = {};
  const email = text(body.email).toLowerCase(); 
  const password = typeof body.password === "string" ? body.password : "";

  if (!EMAIL_PATTERN.test(email) || email.length > 254) errors.email = "Enter a valid email address.";
  if (password.length < 8) errors.password = "Password must be at least 8 characters.";
  // a longer password would be silently cut short
  else if (Buffer.byteLength(password, "utf8") > 72) errors.password = "Password must be 72 bytes or fewer.";

  fail(errors, "Invalid registration data.");
  return { email, password };
}

export function validateLogin(body = {}) {
  const email = text(body.email).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) throw new HttpError(400, "Email and password are required.");
  return { email, password };
}


// -- List filters (query string) --
const SORTS = { appliedOn: "applied_on", company: "company", status: "status", createdAt: "created_at" };

export function parseListQuery(query) {
  const errors = {};

  const statuses = [].concat(query.status ?? []).join(",").split(",").map((s) => s.trim()).filter(Boolean);
  const unknown = statuses.filter((s) => !STATUSES.includes(s));
  if (unknown.length) errors.status = `Unknown status: ${unknown.join(", ")}. Allowed: ${STATUSES.join(", ")}.`;

  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (q.length > 100) errors.q = "Search text must be 100 characters or fewer.";

  const sortParam = typeof query.sort === "string" ? query.sort : "-appliedOn";
  const descending = sortParam.startsWith("-");
  const sortKey = descending ? sortParam.slice(1) : sortParam;
  if (!Object.hasOwn(SORTS, sortKey)) errors.sort = `Sort must be one of: ${Object.keys(SORTS).join(", ")} (add - for descending).`;

  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1) errors.page = "Page must be a whole number of 1 or more.";
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) errors.limit = "Limit must be a whole number from 1 to 100.";

  fail(errors, "Invalid query parameters.");
  return { statuses, q, orderBy: `${SORTS[sortKey]} ${descending ? "DESC" : "ASC"}`, page, limit };
}

import { HttpError } from "./middleware/errorHandler.js";

export const STATUSES = ["applied", "interview", "offer", "rejected"];

const text = (value) => (typeof value === "string" ? value.trim() : "");

function isRealDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}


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
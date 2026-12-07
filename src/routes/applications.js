import { Router } from "express";
import { query, withTransaction } from "../db.js";
import { HttpError } from "../middleware/errorHandler.js";
import { STATUSES, parseListQuery, validateApplication } from "../validation.js";

const applicationsRouter = Router();

const COLUMNS = `id, company, role, link, status,
  applied_on AS "appliedOn", notes,
  created_at AS "createdAt", updated_at AS "updatedAt"`;

// The fields a client may change with PATCH
const FIELDS = ["company", "role", "link", "status", "appliedOn", "notes"];

// checks that the id is a sensible whole number
function parseId(value) {
    const id = Number(value);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
        throw new HttpError(400, "Id must be a positive whole number.");
    }
    return id;
}

// escapes special wildcard characters (\, %, and _) for SQL LIKE queries 
const escapeLike = (value) => value.replace(/[\\%_]/g, "\\$&");

// Locks the row for the rest of the transaction and returns it. A missing row, or someone else's, is a 404.
async function lockOwned(client, id, userId) {
    const { rows } = await client.query(
        `SELECT ${COLUMNS} FROM applications WHERE id = $1 AND user_id = $2 FOR UPDATE`,
        [id, userId],
    );
    if (rows.length === 0) throw new HttpError(404, "Application not found.");
    return rows[0];
}

// Shared by PUT and PATCH: write the new values, and log history only when the status really changed
async function saveUpdate(client, id, userId, a, previousStatus) {
    const { rows } = await client.query(
        `UPDATE applications
     SET company = $1, role = $2, link = $3, status = $4,
         applied_on = COALESCE($5, applied_on), notes = $6, updated_at = now()
     WHERE id = $7 AND user_id = $8
     RETURNING ${COLUMNS}`,
        [a.company, a.role, a.link, a.status, a.appliedOn, a.notes, id, userId],
    );
    if (previousStatus !== a.status) {
        await client.query("INSERT INTO status_history (application_id, status) VALUES ($1, $2)", [id, a.status]);
    }
    return rows[0];
}

// GET /api/applications?status=interview&q=acme&sort=-appliedOn&page=1&limit=20
applicationsRouter.get("/", async (req, res) => {
    const { statuses, q, orderBy, page, limit } = parseListQuery(req.query);

    const where = ["user_id = $1"];
    const params = [req.user.id];

    if (statuses.length > 0) {
        params.push(statuses);
        where.push(`status = ANY($${params.length})`); // ANY matches any value in the array
    }
    if (q) {
        params.push(`%${escapeLike(q)}%`);
        where.push(`(company ILIKE $${params.length} OR role ILIKE $${params.length})`);
    }
    const whereSql = where.join(" AND ");

    // First count all the matches
    const countResult = await query(`SELECT COUNT(*)::int AS total FROM applications WHERE ${whereSql}`, params);
    const total = countResult.rows[0].total;

    // Then fetch one page
    params.push(limit, (page - 1) * limit);
    const { rows } = await query(
        `SELECT ${COLUMNS} FROM applications
        WHERE ${whereSql}
        ORDER BY ${orderBy}, id DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
    );

    res.json({ data: rows, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
});

// GET /api/applications/stats  -> { applied, interview, offer, rejected, total }
applicationsRouter.get("/stats", async (req, res) => {
    const { rows } = await query(
        "SELECT status, COUNT(*)::int AS count FROM applications WHERE user_id = $1 GROUP BY status",
        [req.user.id],
    );
    const stats = Object.fromEntries(STATUSES.map((status) => [status, 0])); // statuses with no rows still show 0
    for (const row of rows) stats[row.status] = row.count;
    res.json({ ...stats, total: Object.values(stats).reduce((sum, n) => sum + n, 0) });
});

// GET /api/applications/:id
applicationsRouter.get("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const { rows } = await query(`SELECT ${COLUMNS} FROM applications WHERE id = $1 AND user_id = $2`, [id, req.user.id]);
    // so ids can't be used to probe for existence
    if (rows.length === 0) throw new HttpError(404, "Application not found.");
    res.json(rows[0]);
});

// GET /api/applications/:id/history
applicationsRouter.get("/:id/history", async (req, res) => {
    const id = parseId(req.params.id);
    const owned = await query("SELECT 1 FROM applications WHERE id = $1 AND user_id = $2", [id, req.user.id]);
    if (owned.rowCount === 0) throw new HttpError(404, "Application not found.");

    const { rows } = await query(
        `SELECT status, changed_at AS "changedAt" FROM status_history
     WHERE application_id = $1 ORDER BY changed_at, id`,
        [id],
    );
    res.json(rows);
});

// POST /api/applications
applicationsRouter.post("/", async (req, res) => {
    const a = validateApplication(req.body);

    // Two inserts that must both happen or neither, so they run in one transaction
    const created = await withTransaction(async (client) => {
        const { rows } = await client.query(
            `INSERT INTO applications (user_id, company, role, link, status, applied_on, notes)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6, CURRENT_DATE), $7)
       RETURNING ${COLUMNS}`,
            [req.user.id, a.company, a.role, a.link, a.status, a.appliedOn, a.notes],
        );
        await client.query("INSERT INTO status_history (application_id, status) VALUES ($1, $2)", [rows[0].id, a.status]);
        return rows[0];
    });

    res.status(201).json(created);
});

// PUT /api/applications/:id   (send every field)
applicationsRouter.put("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const a = validateApplication(req.body);

    const updated = await withTransaction(async (client) => {
        const current = await lockOwned(client, id, req.user.id);
        return saveUpdate(client, id, req.user.id, a, current.status);
    });

    res.json(updated);
});

// PATCH /api/applications/:id   (send only what changed)
// Read the row, lay the changes on top, validate the whole result, then save it with the same code PUT uses.
applicationsRouter.patch("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const body = req.body ?? {};
    const changes = Object.fromEntries(FIELDS.filter((f) => Object.hasOwn(body, f)).map((f) => [f, body[f]]));

    if (Object.keys(changes).length === 0) {
        throw new HttpError(400, `Send at least one of: ${FIELDS.join(", ")}.`);
    }

    const updated = await withTransaction(async (client) => {
        const current = await lockOwned(client, id, req.user.id);
        const merged = validateApplication({ ...current, ...changes });
        return saveUpdate(client, id, req.user.id, merged, current.status);
    });

    res.json(updated);
});

// DELETE /api/applications/:id
applicationsRouter.delete("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const { rowCount } = await query("DELETE FROM applications WHERE id = $1 AND user_id = $2", [id, req.user.id]);
    if (rowCount === 0) throw new HttpError(404, "Application not found.");
    res.status(204).end();
});

export default applicationsRouter;
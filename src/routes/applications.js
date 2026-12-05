import { Router } from "express";
import { query } from "../db.js";
import { HttpError } from "../middleware/errorHandler.js";
import { validateApplication } from "../validation.js";

const router = Router();

const COLUMNS = `id, company, role, link, status,
  applied_on AS "appliedOn", notes,
  created_at AS "createdAt", updated_at AS "updatedAt"`;


// checks that the id is a sensible whole number
function parseId(value) {
    const id = Number(value);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
        throw new HttpError(400, "Id must be a positive whole number.");
    }
    return id;
}


// GET /api/applications
router.get("/", async (req, res) => {
    const { rows } = await query(`SELECT ${COLUMNS} FROM applications ORDER BY applied_on DESC, id DESC`);
    res.json(rows);
});

// GET /api/applications/:id
router.get("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const { rows } = await query(`SELECT ${COLUMNS} FROM applications WHERE id = $1`, [id]);
    if (rows.length === 0) throw new HttpError(404, "Application not found.");
    res.json(rows[0]);
});

// POST /api/applications
router.post("/", async (req, res) => {
    const a = validateApplication(req.body);
    const { rows } = await query(
        `INSERT INTO applications (company, role, link, status, applied_on, notes)
     VALUES ($1, $2, $3, $4, COALESCE($5, CURRENT_DATE), $6)
     RETURNING ${COLUMNS}`,
        [a.company, a.role, a.link, a.status, a.appliedOn, a.notes],
    );
    res.status(201).json(rows[0]);
});

// PUT /api/applications/:id
router.put("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const a = validateApplication(req.body);
    const { rows } = await query(
        `UPDATE applications
     SET company = $1, role = $2, link = $3, status = $4,
         applied_on = COALESCE($5, applied_on), notes = $6, updated_at = now()
     WHERE id = $7
     RETURNING ${COLUMNS}`,
        [a.company, a.role, a.link, a.status, a.appliedOn, a.notes, id],
    );
    if (rows.length === 0) throw new HttpError(404, "Application not found.");
    res.json(rows[0]);
});

// DELETE /api/applications/:id
router.delete("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const { rowCount } = await query("DELETE FROM applications WHERE id = $1", [id]);
    if (rowCount === 0) throw new HttpError(404, "Application not found.");
    res.status(204).end();
});

export default router;
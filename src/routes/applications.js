import { Router } from "express";
import { query } from "../db";
import { HttpError } from "../middleware/errorHandler";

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

// DELETE /api/applications/:id
router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const { rowCount } = await query("DELETE FROM applications WHERE id = $1", [id]);
  if (rowCount === 0) throw new HttpError(404, "Application not found.");
  res.status(204).end(); 
});

export default router;
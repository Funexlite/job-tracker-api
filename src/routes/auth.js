import { Router } from "express";
import bcrypt from "bcryptjs";
import { query } from "../db.js";
import { HttpError } from "../middleware/errorHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { config } from "../config.js";
import { signToken } from "../tokens.js";
import { validateLogin, validateRegistration } from "../validation.js";

const authRouter = Router();

const SALT_ROUNDS = config.bcryptRounds;

// A real hash of a throwaway password
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", SALT_ROUNDS);

// POST /api/auth/register
authRouter.post("/register", async (req, res) => {
    const { email, password } = validateRegistration(req.body);
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    try {
        const { rows } = await query(
            `INSERT INTO users (email, password_hash) VALUES ($1, $2)
       RETURNING id, email, created_at AS "createdAt"`,
            [email, passwordHash],
        );
        res.status(201).json({ user: rows[0], token: signToken(rows[0]) });
    } catch (error) {
        // 23505 = unique violation
        if (error.code === "23505") throw new HttpError(409, "An account with this email already exists.");
        throw error;
    }
});

// POST /api/auth/login
authRouter.post("/login", async (req, res) => {
    const { email, password } = validateLogin(req.body);
    const { rows } = await query(
        `SELECT id, email, password_hash, created_at AS "createdAt" FROM users WHERE email = $1`,
        [email],
    );
    const user = rows[0];

    const passwordMatches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

    // One message for both cases
    if (!user || !passwordMatches) throw new HttpError(401, "Invalid email or password.");

    const { password_hash: _hash, ...safeUser } = user;
    res.json({ user: safeUser, token: signToken(user) });
});

// GET /api/auth/me  (needs a token)
authRouter.get("/me", requireAuth, async (req, res) => {
    const { rows } = await query(`SELECT id, email, created_at AS "createdAt" FROM users WHERE id = $1`, [req.user.id]);
    if (rows.length === 0) throw new HttpError(401, "This account no longer exists.");
    res.json(rows[0]);
});

export default authRouter;

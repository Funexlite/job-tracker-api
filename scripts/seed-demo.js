import bcrypt from "bcryptjs";
import { pool, withTransaction } from "../src/db.js";

// Creates (or resets) a demo account full of FICTIONAL applications, so visitors can look around.
// Run it against the database you want to fill:  node --env-file=.env scripts/seed-demo.js
// do not put your real applications in a public demo.

const EMAIL = process.env.DEMO_EMAIL ?? "demo@foothold.example";
const PASSWORD = process.env.DEMO_PASSWORD ?? "demo-password";

const daysAgo = (n) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - n);
    return date.toISOString().slice(0, 10);
};

// `path` is the history of statuses, and its last item must match `status`
const SAMPLE = [
    { company: "Northwind Labs", role: "Junior Front-End Developer", daysAgo: 6, path: ["applied", "interview"], notes: "Phone screen went well. Technical round on Thursday." },
    { company: "Contoso Health", role: "Web Developer", daysAgo: 3, path: ["applied"], notes: "" },
    { company: "Fabrikam Studio", role: "React Developer", daysAgo: 21, path: ["applied", "interview", "offer"], notes: "Offer received. Deadline to reply is next Friday." },
    { company: "Tailspin Toys", role: "Junior Full Stack Developer", daysAgo: 30, path: ["applied", "interview", "rejected"], notes: "Good feedback on the take-home task. Went with a more experienced candidate." },
    { company: "Adventure Works", role: "Software Engineer I", daysAgo: 1, path: ["applied"], notes: "Referred by a contact from the meetup." },
    { company: "Wide World Importers", role: "Front-End Intern", daysAgo: 12, path: ["applied", "interview"], notes: "" },
    { company: "Litware Inc", role: "Junior Web Developer", daysAgo: 9, path: ["applied"], notes: "" },
    { company: "Proseware", role: "UI Developer", daysAgo: 40, path: ["applied", "rejected"], notes: "No reply for three weeks, then a rejection email." },
];

try {
    const passwordHash = await bcrypt.hash(PASSWORD, 12);

    await withTransaction(async (client) => {
        // Deleting the user also deletes their applications and history (ON DELETE CASCADE), so this can be re-run
        await client.query("DELETE FROM users WHERE email = $1", [EMAIL]);
        const { rows } = await client.query("INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id", [EMAIL, passwordHash]);
        const userId = rows[0].id;

        for (const item of SAMPLE) {
            const appliedOn = daysAgo(item.daysAgo);
            // One history entry per stage, three days apart
            const times = item.path.map((_, i) => new Date(Date.parse(`${appliedOn}T09:00:00Z`) + i * 3 * 86400000).toISOString());
            const status = item.path[item.path.length - 1];

            const inserted = await client.query(
                `INSERT INTO applications (user_id, company, role, link, status, applied_on, notes, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
                [userId, item.company, item.role, "https://example.com/jobs", status, appliedOn, item.notes || null, times[0], times[times.length - 1]],
            );
            for (const [i, step] of item.path.entries()) {
                await client.query("INSERT INTO status_history (application_id, status, changed_at) VALUES ($1, $2, $3)", [inserted.rows[0].id, step, times[i]]);
            }
        }
    });

    console.log(`Demo account ready: ${EMAIL} / ${PASSWORD} (${SAMPLE.length} sample applications)`);
} catch (error) {
    console.error("Seeding failed:", error.message);
    process.exitCode = 1;
} finally {
    await pool.end();
}

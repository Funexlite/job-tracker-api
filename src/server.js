import app from "./app.js";
import { pool } from "./db.js";

const PORT = process.env.PORT || 3000;

// Fail fast if the database isn't reachable
try {
    await pool.query("SELECT 1");
    console.log("Database connected");
} catch (error) {
    console.error("Could not connect to the database: ", error.message);
    process.exit(1);
}

// listen
app.listen(PORT, () => {
    console.log(`API running on http://localhost:${PORT}`)
})
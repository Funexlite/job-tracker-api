import { config } from "./config.js";
import app from "./app.js";
import { pool } from "./db.js";

// Fail fast if the database isn't reachable
try {
    await pool.query("SELECT 1");
    console.log("Database connected");
} catch (error) {
    console.error("Could not connect to the database: ", error.message);
    process.exit(1);
}

// listen
app.listen(config.port, () => {
    console.log(`API running on http://localhost:${config.port}`)
})
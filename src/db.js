import pg from "pg";

//  To return "YYYY-MM-DD" date string
pg.types.setTypeParser(1082, (value) => value);

// create Pool
export const pool = new pg.Pool({connectionString: process.env.DATABASE_URL});

export const query = (text, params) => pool.query(text, params);

// if error, rollback
export async function withTransaction(callback) {
  const client = await pool.connect(); // one dedicated connection
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release(); 
  }
}
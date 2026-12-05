import pg from "pg";

//  To return "YYYY-MM-DD" date string
pg.types.setTypeParser(1082, (value) => value);

// create Pool
export const pool = new pg.Pool({connectionString: process.env.DATABASE_URL});

export const query = (text, params) => pool.query(text, params);



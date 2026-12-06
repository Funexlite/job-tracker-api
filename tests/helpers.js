import request from "supertest";
import app from "../src/app.js";
import { pool } from "../src/db.js";

// SAFETY: these tests wipe the tables. Refuse to run unless the database is clearly a test one,
// so a wrong .env can never delete your real data.
const url = process.env.DATABASE_URL;
if (!url || !/test/i.test(new URL(url).pathname)) {
  throw new Error('Refusing to run: DATABASE_URL must point at a database whose name contains "test".');
}

export const api = () => request(app);

export const auth = (token) => ({ Authorization: `Bearer ${token}` });

// Start every test from an empty database, so tests can't affect each other
export async function resetDatabase() {
  await pool.query("TRUNCATE users, applications, status_history RESTART IDENTITY CASCADE");
}

// Jest waits for open connections to close, so each test file closes the pool when it's done
export async function closeDatabase() {
  await pool.end();
}

export async function registerUser(email = "owner@test.com", password = "password123") {
  const res = await api().post("/api/auth/register").send({ email, password });
  return { token: res.body.token, user: res.body.user };
}

export const sampleApplication = (overrides = {}) => ({
  company: "Acme",
  role: "Junior Web Developer",
  ...overrides,
});

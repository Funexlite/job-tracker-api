import { describe, it, expect, beforeEach, afterAll } from "@jest/globals";
import jwt from "jsonwebtoken";
import { config } from "../src/config.js";
import { api, auth, closeDatabase, registerUser, resetDatabase } from "./helpers.js";

// These are INTEGRATION tests: real HTTP requests go through the whole app into a real test database.
beforeEach(resetDatabase);
afterAll(closeDatabase);

describe("POST /api/auth/register", () => {
  it("creates an account and returns a token, without exposing the password", async () => {
    const res = await api().post("/api/auth/register").send({ email: "new@test.com", password: "password123" });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("new@test.com");
    expect(typeof res.body.token).toBe("string");
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it("stores emails in lowercase", async () => {
    const res = await api().post("/api/auth/register").send({ email: "MiXed@Test.com", password: "password123" });
    expect(res.body.user.email).toBe("mixed@test.com");
  });

  it("refuses a second account with the same email, whatever the capitalisation", async () => {
    await registerUser("dupe@test.com");
    const res = await api().post("/api/auth/register").send({ email: "DUPE@test.com", password: "password123" });
    expect(res.status).toBe(409);
  });

  it("rejects weak input with details", async () => {
    const res = await api().post("/api/auth/register").send({ email: "not-an-email", password: "short" });
    expect(res.status).toBe(400);
    expect(res.body.details).toHaveProperty("email");
    expect(res.body.details).toHaveProperty("password");
  });

  it("rejects passwords over 72 bytes, which bcrypt would silently cut", async () => {
    const res = await api().post("/api/auth/register").send({ email: "long@test.com", password: "a".repeat(73) });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/auth/login", () => {
  it("returns a token for the right password", async () => {
    await registerUser("login@test.com", "password123");
    const res = await api().post("/api/auth/login").send({ email: "login@test.com", password: "password123" });
    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe("string");
  });

  it("gives the same 401 for a wrong password and an unknown email", async () => {
    await registerUser("login@test.com", "password123");
    const wrongPassword = await api().post("/api/auth/login").send({ email: "login@test.com", password: "wrong-password" });
    const unknownEmail = await api().post("/api/auth/login").send({ email: "nobody@test.com", password: "password123" });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error).toBe(wrongPassword.body.error);
  });
});

describe("GET /api/auth/me", () => {
  it("returns the logged-in user", async () => {
    const { token } = await registerUser("me@test.com");
    const res = await api().get("/api/auth/me").set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.email).toBe("me@test.com");
  });

  it("rejects a missing token", async () => {
    expect((await api().get("/api/auth/me")).status).toBe(401);
  });

  it("rejects a tampered token", async () => {
    const { token } = await registerUser();
    expect((await api().get("/api/auth/me").set(auth(`${token}x`))).status).toBe(401);
  });

  it("rejects a token signed with a different secret", async () => {
    const forged = jwt.sign({}, "some-other-secret-that-is-at-least-32-characters", { subject: "1" });
    expect((await api().get("/api/auth/me").set(auth(forged))).status).toBe(401);
  });

  it("rejects an expired token with a helpful message", async () => {
    const expired = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 10 }, config.jwtSecret, { subject: "1" });
    const res = await api().get("/api/auth/me").set(auth(expired));
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/expired/i);
  });
});

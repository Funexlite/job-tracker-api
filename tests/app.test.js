import { describe, it, expect, afterAll } from "@jest/globals";
import { api, closeDatabase } from "./helpers.js";

afterAll(closeDatabase);

describe("the app", () => {
  it("answers the health check", async () => {
    const res = await api().get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("returns JSON 404 for unknown routes", async () => {
    const res = await api().get("/api/nope");
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/not found/i);
  });

  it("returns 400 for a body that isn't valid JSON", async () => {
    const res = await api().post("/api/auth/login").set("Content-Type", "application/json").send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/valid JSON/i);
  });

  it("serves the API description", async () => {
    const res = await api().get("/api/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBeDefined();
  });
});

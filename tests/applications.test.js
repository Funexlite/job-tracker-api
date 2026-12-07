import { describe, it, expect, beforeEach, afterAll } from "@jest/globals";
import { api, auth, closeDatabase, registerUser, resetDatabase, sampleApplication } from "./helpers.js";

let token;

// every test starts with an empty database and one logged-in user
beforeEach(async () => {
  await resetDatabase();
  ({ token } = await registerUser());
});
afterAll(closeDatabase);

const create = (overrides, asToken = token) =>
  api().post("/api/applications").set(auth(asToken)).send(sampleApplication(overrides));

describe("access control", () => {
  it("requires a token for every route", async () => {
    expect((await api().get("/api/applications")).status).toBe(401);
    expect((await api().post("/api/applications").send(sampleApplication())).status).toBe(401);
    expect((await api().delete("/api/applications/1")).status).toBe(401);
  });

  it("keeps one user's applications invisible to every other user", async () => {
    const { body: mine } = await create({ company: "Private Co" });
    const other = await registerUser("other@test.com");

    expect((await api().get(`/api/applications/${mine.id}`).set(auth(other.token))).status).toBe(404);
    expect((await api().get(`/api/applications/${mine.id}/history`).set(auth(other.token))).status).toBe(404);
    expect((await api().put(`/api/applications/${mine.id}`).set(auth(other.token)).send(sampleApplication())).status).toBe(404);
    expect((await api().delete(`/api/applications/${mine.id}`).set(auth(other.token))).status).toBe(404);

    const theirList = await api().get("/api/applications").set(auth(other.token));
    expect(theirList.body.data).toEqual([]);

    // and it was not harmed by those attempts
    expect((await api().get(`/api/applications/${mine.id}`).set(auth(token))).status).toBe(200);
  });
});

describe("creating and reading", () => {
  it("creates an application with sensible defaults and a first history entry", async () => {
    const res = await create({ link: "https://example.com/job" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ company: "Acme", status: "applied", link: "https://example.com/job" });
    expect(res.body.appliedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const history = await api().get(`/api/applications/${res.body.id}/history`).set(auth(token));
    expect(history.body.map((h) => h.status)).toEqual(["applied"]);
  });

  it("rejects invalid input and says what is wrong", async () => {
    const res = await api().post("/api/applications").set(auth(token)).send({});
    expect(res.status).toBe(400);
    expect(res.body.details).toHaveProperty("company");
    expect(res.body.details).toHaveProperty("role");
  });

  it("stores text that looks like SQL as plain text", async () => {
    const evil = "Robert'); DROP TABLE applications;--";
    expect((await create({ company: evil })).status).toBe(201);

    const list = await api().get("/api/applications").set(auth(token));
    expect(list.status).toBe(200);
    expect(list.body.data[0].company).toBe(evil);
  });

  it("reads one application, and answers 404 and 400 correctly", async () => {
    const { body } = await create();
    expect((await api().get(`/api/applications/${body.id}`).set(auth(token))).body.company).toBe("Acme");
    expect((await api().get("/api/applications/99999").set(auth(token))).status).toBe(404);
    expect((await api().get("/api/applications/abc").set(auth(token))).status).toBe(400);
  });
});

describe("updating and deleting", () => {
  it("logs history only when the status really changes", async () => {
    const { body } = await create();
    const put = (status) =>
      api().put(`/api/applications/${body.id}`).set(auth(token)).send(sampleApplication({ status }));

    await put("interview");
    await put("interview"); // same status again: nothing new should be logged
    await put("offer");

    const history = await api().get(`/api/applications/${body.id}/history`).set(auth(token));
    expect(history.body.map((h) => h.status)).toEqual(["applied", "interview", "offer"]);
  });

  it("returns 404 when updating something that doesn't exist", async () => {
    const res = await api().put("/api/applications/99999").set(auth(token)).send(sampleApplication());
    expect(res.status).toBe(404);
  });

  it("deletes an application, then reports it gone", async () => {
    const { body } = await create();
    expect((await api().delete(`/api/applications/${body.id}`).set(auth(token))).status).toBe(204);
    expect((await api().get(`/api/applications/${body.id}`).set(auth(token))).status).toBe(404);
    expect((await api().delete(`/api/applications/${body.id}`).set(auth(token))).status).toBe(404);
  });
});

describe("listing: filters, search, sorting and pages", () => {
  beforeEach(async () => {
    await create({ company: "Acme", status: "applied", appliedOn: "2026-01-10" });
    await create({ company: "Beta Ltd", status: "interview", appliedOn: "2026-01-20" });
    await create({ company: "Gamma", status: "offer", appliedOn: "2026-01-30" });
    await create({ company: "100% Remote Inc", status: "applied", appliedOn: "2026-01-05" });
  });

  const list = (qs = "") => api().get(`/api/applications${qs}`).set(auth(token));
  const companies = (res) => res.body.data.map((a) => a.company);

  it("filters by one or several statuses", async () => {
    expect(companies(await list("?status=interview"))).toEqual(["Beta Ltd"]);
    expect((await list("?status=applied,interview")).body.meta.total).toBe(3);
  });

  it("searches company and role without caring about case", async () => {
    expect(companies(await list("?q=ACME"))).toEqual(["Acme"]);
    expect(companies(await list("?q=junior"))).toHaveLength(4); // matches the role on every row
  });

  it("treats % in a search as a plain character, not a wildcard", async () => {
    expect(companies(await list("?q=%25"))).toEqual(["100% Remote Inc"]); // %25 is how "%" travels in a URL
  });

  it("sorts newest first by default, and can reverse it", async () => {
    expect(companies(await list())).toEqual(["Gamma", "Beta Ltd", "Acme", "100% Remote Inc"]);
    expect(companies(await list("?sort=appliedOn"))).toEqual(["100% Remote Inc", "Acme", "Beta Ltd", "Gamma"]);
  });

  it("splits results into pages and reports the totals", async () => {
    const res = await list("?limit=3&page=2&sort=appliedOn");
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toEqual({ page: 2, limit: 3, total: 4, totalPages: 2 });
  });

  it("rejects bad query parameters", async () => {
    expect((await list("?sort=password")).status).toBe(400);
    expect((await list("?limit=1000")).status).toBe(400);
    expect((await list("?status=hired")).status).toBe(400);
  });
});

describe("GET /api/applications/stats", () => {
  it("counts your applications per status, and nobody else's", async () => {
    await create({ status: "applied" });
    await create({ status: "applied" });
    await create({ status: "offer" });
    const other = await registerUser("other@test.com");
    await create({ status: "interview" }, other.token);

    const res = await api().get("/api/applications/stats").set(auth(token));
    expect(res.status).toBe(200); // also proves "stats" isn't mistaken for an id
    expect(res.body).toEqual({ applied: 2, interview: 0, offer: 1, rejected: 0, total: 3 });
  });

  it("returns zeros for an account with no applications", async () => {
    const res = await api().get("/api/applications/stats").set(auth(token));
    expect(res.body).toEqual({ applied: 0, interview: 0, offer: 0, rejected: 0, total: 0 });
  });
});

describe("PATCH /api/applications/:id", () => {
  const patch = (id, body, asToken = token) => api().patch(`/api/applications/${id}`).set(auth(asToken)).send(body);

  it("changes only the fields you send, and logs a status change", async () => {
    const { body } = await create({ notes: "Keep this", link: "https://example.com/job" });

    const res = await patch(body.id, { status: "interview" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "interview", company: "Acme", notes: "Keep this", link: "https://example.com/job" });

    const history = await api().get(`/api/applications/${body.id}/history`).set(auth(token));
    expect(history.body.map((h) => h.status)).toEqual(["applied", "interview"]);
  });

  it("can clear an optional field", async () => {
    const { body } = await create({ notes: "Remove me" });
    const res = await patch(body.id, { notes: "" });
    expect(res.body.notes).toBeNull();
  });

  it("validates the merged result", async () => {
    const { body } = await create();
    const res = await patch(body.id, { status: "hired" });
    expect(res.status).toBe(400);
    expect(res.body.details).toHaveProperty("status");
  });

  it("rejects a body with nothing to change", async () => {
    const { body } = await create();
    expect((await patch(body.id, {})).status).toBe(400);
    expect((await patch(body.id, { unknown: 1 })).status).toBe(400);
  });

  it("returns 404 for someone else's application", async () => {
    const { body } = await create();
    const other = await registerUser("other@test.com");
    expect((await patch(body.id, { status: "offer" }, other.token)).status).toBe(404);
  });
});

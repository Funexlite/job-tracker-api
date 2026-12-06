import { describe, it, expect } from "@jest/globals";
import { HttpError } from "../src/middleware/errorHandler.js";
import { parseListQuery, validateApplication } from "../src/validation.js"
// These are UNIT tests
// Run a function that should throw, and hand back the error so we can inspect it
function errorFrom(fn) {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("Expected the function to throw, but it didn't.");
}

describe("validateApplication", () => {
  it("trims text and turns empty optional fields into null", () => {
    const result = validateApplication({ company: "  Acme  ", role: "Dev", link: "  ", notes: "" });
    expect(result).toEqual({ company: "Acme", role: "Dev", link: null, status: "applied", appliedOn: null, notes: null });
  });

  it("reports every problem at once", () => {
    const error = errorFrom(() => validateApplication({ status: "hired", link: "not-a-url" }));
    expect(error).toBeInstanceOf(HttpError);
    expect(error.status).toBe(400);
    expect(Object.keys(error.details)).toEqual(expect.arrayContaining(["company", "role", "link", "status"]));
  });

  it("handles a missing body", () => {
    expect(errorFrom(() => validateApplication(undefined)).status).toBe(400);
  });

  it.each(["2026-02-31", "2027-02-29", "2026-13-01", "26-01-01", "tomorrow"])("rejects the date %s", (appliedOn) => {
    const error = errorFrom(() => validateApplication({ company: "A", role: "B", appliedOn }));
    expect(error.details).toHaveProperty("appliedOn");
  });

  it("accepts a real leap day", () => {
    expect(validateApplication({ company: "A", role: "B", appliedOn: "2028-02-29" }).appliedOn).toBe("2028-02-29");
  });
});

describe("parseListQuery", () => {
  it("uses sensible defaults", () => {
    expect(parseListQuery({})).toEqual({ statuses: [], q: "", orderBy: "applied_on DESC", page: 1, limit: 20 });
  });

  it("reads comma-separated and repeated statuses", () => {
    expect(parseListQuery({ status: "applied,interview" }).statuses).toEqual(["applied", "interview"]);
    expect(parseListQuery({ status: ["offer", "applied"] }).statuses).toEqual(["offer", "applied"]);
  });

  it("turns a leading minus into DESC", () => {
    expect(parseListQuery({ sort: "company" }).orderBy).toBe("company ASC");
    expect(parseListQuery({ sort: "-company" }).orderBy).toBe("company DESC");
  });

  it.each(["password", "constructor", "applied_on; DROP TABLE applications"])("rejects the sort value %s", (sort) => {
    expect(errorFrom(() => parseListQuery({ sort })).details).toHaveProperty("sort");
  });

  it.each([{ limit: "0" }, { limit: "101" }, { limit: "abc" }, { page: "0" }, { page: "1.5" }])("rejects %o", (query) => {
    expect(errorFrom(() => parseListQuery(query)).status).toBe(400);
  });
});

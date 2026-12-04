import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors";
import { decodeOrderCursor, encodeOrderCursor, isOrderId, listOrdersSearch, parseListOrdersQuery } from "./order-list";

const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
const cursor = { createdAt: new Date("2026-12-04T08:00:00.123Z"), id, direction: "next" as const };
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

describe("order list cursor", () => {
  it.each(["next", "prev"] as const)("round-trips with direction %s", (direction) => {
    const encoded = encodeOrderCursor({ ...cursor, direction });
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeOrderCursor(encoded)).toEqual({ ...cursor, direction });
  });

  it("no cursor or an empty one means the first page", () => {
    expect(parseListOrdersQuery({})).toEqual({ cursor: undefined, filters: {} });
    expect(parseListOrdersQuery({ cursor: "" })).toEqual({ cursor: undefined, filters: {} });
  });

  it.each([
    ["not base64 JSON", "not-json"],
    ["bad characters", "abc+/="],
    ["wrong shape", b64({ x: 1 })],
    ["id not a uuid", b64({ c: "2026-12-04T08:00:00.123Z", i: "1; DROP TABLE orders", d: "n" })],
    ["date not ISO", b64({ c: "yesterday", i: id, d: "n" })],
    ["date with offset", b64({ c: "2026-12-04T08:00:00.123+05:00", i: id, d: "n" })],
    ["unknown direction", b64({ c: "2026-12-04T08:00:00.123Z", i: id, d: "x" })],
    ["missing direction", b64({ c: "2026-12-04T08:00:00.123Z", i: id })],
    ["too long", "a".repeat(201)],
  ])("rejects %s", (_label, raw) => {
    expect(() => parseListOrdersQuery({ cursor: raw })).toThrow(ValidationError);
  });

  it("rejects a repeated cursor param (array)", () => {
    expect(() => parseListOrdersQuery({ cursor: ["a", "b"] })).toThrow(ValidationError);
  });
});

describe("order list filters", () => {
  it("accepts status and provider together, mapped to the enums", () => {
    expect(parseListOrdersQuery({ status: "failed", provider: "google" }).filters).toEqual({
      status: "FAILED",
      provider: "GOOGLE",
    });
  });

  it("empty values mean no filter (an 'Any' select option)", () => {
    expect(parseListOrdersQuery({ status: "", provider: "" }).filters).toEqual({});
  });

  it.each([
    [{ status: "FAILED" }, "status"], // URL values are lowercase
    [{ status: "deleted" }, "status"],
    [{ provider: "yahoo" }, "provider"],
    [{ provider: ["google", "microsoft"] }, "provider"],
    [{ status: "failed' OR 1=1" }, "status"],
  ])("rejects %j", (query, field) => {
    try {
      parseListOrdersQuery(query);
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ValidationError);
      expect((err as ValidationError).issues[0]?.path).toBe(field);
    }
  });

  it("builds list URLs that keep filters and add the cursor last", () => {
    expect(listOrdersSearch({})).toBe("");
    expect(listOrdersSearch({ status: "FAILED", provider: "MICROSOFT" }, "abc")).toBe(
      "?status=failed&provider=microsoft&cursor=abc",
    );
    expect(listOrdersSearch({ provider: "GOOGLE" }, null)).toBe("?provider=google");
  });

  it("the URL built from parsed filters parses back to the same filters", () => {
    const filters = parseListOrdersQuery({ status: "active", provider: "microsoft" }).filters;
    const params = Object.fromEntries(new URLSearchParams(listOrdersSearch(filters)));
    expect(parseListOrdersQuery(params).filters).toEqual(filters);
  });
});

describe("isOrderId", () => {
  it.each([
    [id, true],
    ["not-a-uuid", false],
    ["", false],
    [undefined, false],
    [`${id}' OR 1=1`, false],
  ])("%j → %j", (value, expected) => {
    expect(isOrderId(value)).toBe(expected);
  });
});

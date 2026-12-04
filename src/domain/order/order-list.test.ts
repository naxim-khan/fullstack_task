import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/errors";
import { decodeOrderCursor, encodeOrderCursor, parseListOrdersQuery } from "./order-list";

const cursor = { createdAt: new Date("2026-12-04T08:00:00.123Z"), id: "0f8fad5b-d9cb-469f-a165-70867728950e" };
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

describe("order list cursor", () => {
  it("round-trips (createdAt with milliseconds, id)", () => {
    const encoded = encodeOrderCursor(cursor);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeOrderCursor(encoded)).toEqual(cursor);
  });

  it("no cursor or an empty one means the first page", () => {
    expect(parseListOrdersQuery({})).toEqual({ cursor: undefined });
    expect(parseListOrdersQuery({ cursor: "" })).toEqual({ cursor: undefined });
  });

  it.each([
    ["not base64 JSON", "not-json"],
    ["bad characters", "abc+/="],
    ["wrong shape", b64({ x: 1 })],
    ["id not a uuid", b64({ c: "2026-12-04T08:00:00.123Z", i: "1; DROP TABLE orders" })],
    ["date not ISO", b64({ c: "yesterday", i: cursor.id })],
    ["date with offset", b64({ c: "2026-12-04T08:00:00.123+05:00", i: cursor.id })],
    ["too long", "a".repeat(201)],
  ])("rejects %s", (_label, raw) => {
    expect(() => parseListOrdersQuery({ cursor: raw })).toThrow(ValidationError);
  });

  it("rejects a repeated cursor param (array)", () => {
    expect(() => parseListOrdersQuery({ cursor: ["a", "b"] })).toThrow(ValidationError);
  });
});

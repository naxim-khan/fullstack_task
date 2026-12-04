import { describe, expect, it } from "vitest";
import { noticeFrom, withNotice } from "./notices";

describe("notices", () => {
  it("maps known codes to their message", () => {
    expect(noticeFrom("signed-out")).toEqual({ tone: "info", message: "You have been signed out." });
    expect(noticeFrom("signed-in")?.tone).toBe("success");
  });

  it.each([undefined, "", "bogus", "toString", "__proto__", ["signed-out"]])(
    "ignores %j (unknown, inherited or repeated)",
    (value) => {
      expect(noticeFrom(value)).toBeUndefined();
    },
  );

  it("builds the redirect path", () => {
    expect(withNotice("/login", "signed-out")).toBe("/login?notice=signed-out");
  });
});

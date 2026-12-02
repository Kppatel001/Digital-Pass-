import { describe, expect, it } from "vitest";
import { summarize } from "./attendance";

describe("attendance summary", () => {
  it("counts each member once and computes percentage", () => {
    const s = summarize([{ status: "Entered" }, { status: "Entered" }, { status: "Not entered" }, { status: "Not entered" }, { status: "Not entered" }]);
    expect(s).toEqual({ registered: 5, entered: 2, remaining: 3, percentage: 40 });
  });
  it("handles an empty list without dividing by zero", () => {
    expect(summarize([])).toEqual({ registered: 0, entered: 0, remaining: 0, percentage: 0 });
  });
});

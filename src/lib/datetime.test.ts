import { describe, it, expect } from "vitest";
import { istToday, istInputToIso, isoToIstInput, istDayStartIso, istDayEndIso, formatDateTime } from "./datetime";

describe("IST date-time handling", () => {
  it("converts IST input to the right UTC instant", () => expect(istInputToIso("2026-12-25T10:00")).toBe("2026-12-25T04:30:00.000Z"));
  it("round-trips regardless of server timezone", () => expect(isoToIstInput(istInputToIso("2026-03-01T23:45")!)).toBe("2026-03-01T23:45"));
  it("handles the IST day boundary (00:30 IST is the previous UTC day)", () => {
    expect(istInputToIso("2026-01-01T00:30")).toBe("2025-12-31T19:00:00.000Z");
    expect(isoToIstInput("2025-12-31T19:00:00.000Z")).toBe("2026-01-01T00:30");
  });
  it("rejects malformed input", () => { expect(istInputToIso("2026-12-25")).toBeNull(); expect(istInputToIso("2026-13-45T99:99")).toBeNull(); expect(istInputToIso("")).toBeNull(); });
  it("day range helpers", () => { expect(istDayStartIso("2026-05-10")).toBe("2026-05-09T18:30:00.000Z"); expect(istDayEndIso("2026-05-10")).toBe("2026-05-10T18:29:00.000Z"); expect(istDayStartIso("nope")).toBeNull(); });
  it("formats in IST", () => expect(formatDateTime("2026-12-25T04:30:00.000Z", "en")).toMatch(/10:00/));
  it("istToday is the IST date, not the UTC date", () => { expect(istToday(Date.parse("2026-12-20T19:30:00Z"))).toBe("2026-12-21"); expect(istToday(Date.parse("2026-12-20T10:00:00Z"))).toBe("2026-12-20"); });
});

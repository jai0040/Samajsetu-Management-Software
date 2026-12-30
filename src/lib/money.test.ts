import { describe, it, expect } from "vitest";
import { normalizeAmount } from "./money";
describe("normalizeAmount", () => {
  it("accepts plain, comma and rupee-sign input", () => { expect(normalizeAmount("1,25,000")).toBe("125000.00"); expect(normalizeAmount("₹ 500")).toBe("500.00"); expect(normalizeAmount("10.5")).toBe("10.50"); });
  it("keeps exact decimals (no float drift)", () => { expect(normalizeAmount("0.10")).toBe("0.10"); expect(normalizeAmount("999999999999.99")).toBe("999999999999.99"); });
  it("rejects zero, negatives, >2 decimals, junk", () => { for (const bad of ["0", "0.00", "-5", "1.234", "abc", "", "1e5", "12 34x"]) expect(normalizeAmount(bad)).toBeNull(); });
  it("strips leading zeros", () => expect(normalizeAmount("007.5")).toBe("7.50"));
});

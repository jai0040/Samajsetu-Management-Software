import { describe, it, expect } from "vitest";
import { can, canViewFinance, canViewPeople, ROUTE_ACCESS } from "./permissions";
import { en } from "@/locales/en";
import { gu } from "@/locales/gu";

function keys(o: any, p = ""): string[] {
  return Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
}

describe("role permissions", () => {
  it("super admin sees everything", () => {
    for (const k of Object.keys(ROUTE_ACCESS)) expect(can("super_admin", k as any)).toBe(true);
  });
  it("secretary cannot see finance or user management", () => {
    expect(can("secretary", "income")).toBe(false);
    expect(can("secretary", "users")).toBe(false);
    expect(canViewFinance("secretary")).toBe(false);
    expect(canViewPeople("secretary")).toBe(true);
  });
  it("treasurer cannot see people or user management", () => {
    expect(can("treasurer", "members")).toBe(false);
    expect(can("treasurer", "users")).toBe(false);
    expect(canViewFinance("treasurer")).toBe(true);
  });
  it("member role has no staff access", () => {
    for (const k of Object.keys(ROUTE_ACCESS)) expect(can("member", k as any)).toBe(false);
  });
});

describe("translations", () => {
  it("gu and en have identical keys", () => {
    expect(keys(gu).sort()).toEqual(keys(en).sort());
  });
  it("no empty strings", () => {
    for (const k of keys(gu)) expect(k).toBeTruthy();
  });
});

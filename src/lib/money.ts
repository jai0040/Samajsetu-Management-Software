/** Money is handled as a validated DECIMAL STRING end-to-end (never floating-point arithmetic in JS). */
export function normalizeAmount(input: string | null | undefined): string | null {
  if (!input) return null;
  const v = input.replace(/[₹,\s]/g, "");
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(v)) return null;
  const [i, d = ""] = v.split(".");
  const out = `${i.replace(/^0+(?=\d)/, "")}.${d.padEnd(2, "0")}`;
  return Number(out) > 0 ? out : null;
}

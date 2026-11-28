import { describe, expect, it } from "vitest";
import { formatINR } from "@/components/LedgerCounter";

describe("formatINR", () => {
  it("formats currency in Indian numbering system", () => {
    const formatted = formatINR(1400);
    expect(formatted).toContain("1,400");
    expect(formatted).toContain("₹");
  });

  it("formats zero correctly", () => {
    const formatted = formatINR(0);
    expect(formatted).toContain("0");
    expect(formatted).toContain("₹");
  });
});

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RiskCard } from "./RiskCard";
import type { RiskResult } from "@/lib/api";

const base: RiskResult = {
  order_id: "PO-0101",
  band: "HIGH",
  score: 60,
  signals: [
    { code: "PINCODE_RTO_HIGH", label: "High RTO pincode history", weight: 30 },
    { code: "ADDRESS_VAGUE", label: "Vague or landmark-only address", weight: 20 },
  ],
  reasons: ["Pincode has high return rate.", "Address is landmark-only."],
  state: "HOLD_FOR_REVIEW",
  tier_used: "groq",
  ms: 900,
};

describe("RiskCard", () => {
  it.each([
    ["HIGH", 72, "High risk"],
    ["MEDIUM", 45, "Medium risk"],
    ["LOW", 10, "Low risk"],
  ] as const)("renders %s band with text label and score meter", (band, score, label) => {
    render(<RiskCard risk={{ ...base, band, score }} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    const meter = screen.getByRole("meter", { name: "COD risk score" });
    expect(meter).toHaveAttribute("aria-valuenow", String(score));
  });

  it("lists signal weights and plain-language reasons", () => {
    render(<RiskCard risk={base} />);
    expect(screen.getByText("+30")).toBeInTheDocument();
    expect(screen.getByText("Address is landmark-only.")).toBeInTheDocument();
  });
});

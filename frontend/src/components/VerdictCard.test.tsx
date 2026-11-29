import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VerdictCard } from "./VerdictCard";
import type { ReturnDecision } from "@/lib/api";

const make = (over: Partial<ReturnDecision>): ReturnDecision => ({
  order_id: "PO-0402",
  verdict: {
    tag_match: "MISSING",
    tag_text_read: null,
    gesture_ok: false,
    wear_signs: ["creases at waist"],
    confidence: 0.82,
    freshness: { exif_present: false, flags: ["NO_EXIF"] },
  },
  decision: "BLOCK_AND_ESCALATE",
  reasons: ["Original brand tag was not found attached to garment."],
  saved_inr: 120,
  tier_used: "gemini",
  cached: false,
  ...over,
});

describe("VerdictCard", () => {
  it("renders BLOCK with failing checks and freshness flag", () => {
    render(<VerdictCard result={make({})} />);
    expect(screen.getByText("Blocked")).toBeInTheDocument();
    expect(screen.getByText("Tag area visible but no tag attached")).toBeInTheDocument();
    expect(screen.getByText("No camera data in photo")).toBeInTheDocument();
    expect(screen.queryByText("cached")).not.toBeInTheDocument();
  });

  it("renders HOLD", () => {
    render(<VerdictCard result={make({ decision: "HOLD_FOR_SELLER" })} />);
    expect(screen.getByText("On hold")).toBeInTheDocument();
  });

  it("renders APPROVE with the cached badge when served from cache", () => {
    render(
      <VerdictCard
        result={make({
          decision: "APPROVE_REVERSE_PICKUP",
          cached: true,
          tier_used: "cache",
          verdict: {
            tag_match: "MATCH",
            tag_text_read: "KRT-0415-B12",
            gesture_ok: true,
            wear_signs: [],
            confidence: 0.88,
          },
        })}
      />,
    );
    expect(screen.getByText("Pakka · Approved")).toBeInTheDocument();
    expect(screen.getByText("cached")).toBeInTheDocument();
    expect(screen.getByText(/KRT-0415-B12/)).toBeInTheDocument();
  });
});

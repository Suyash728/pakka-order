import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TracePanel } from "./TracePanel";
import { TraceEvent } from "@/lib/api";

describe("TracePanel", () => {
  it("shows an empty state inside a labelled region landmark", () => {
    render(<TracePanel events={[]} />);
    const panel = screen.getByRole("region", { name: "Agent trace" });
    expect(within(panel).getByText("Awaiting agent actions...")).toBeInTheDocument();
  });

  it("renders event list with tier, status and summary", () => {
    const events: TraceEvent[] = [
      {
        order_id: "PO-0101",
        node: "rule_signals",
        status: "ok",
        tier: "local",
        ms: 120,
        summary: "Calculated 4 risk signals",
        created_at: new Date().toISOString(),
      },
      {
        order_id: "PO-0101",
        node: "explain",
        status: "fallback",
        tier: "gemini",
        ms: 450,
        summary: "Generated 2 risk reasons",
        created_at: new Date().toISOString(),
      },
    ];
    render(<TracePanel events={events} />);
    expect(screen.getByText("rule_signals")).toBeInTheDocument();
    expect(screen.getByText("Calculated 4 risk signals")).toBeInTheDocument();
    expect(screen.getByText("Generated 2 risk reasons")).toBeInTheDocument();
  });
});

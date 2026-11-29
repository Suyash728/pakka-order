import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppHeader, type ServerState } from "./AppHeader";
import type { Tier } from "@/lib/api";

const ledger = { total_inr: 0, by_gate: { cod: 0, returns: 0 } };

function pill(serverState: ServerState, tiers: Tier[] | null) {
  render(<AppHeader ledger={ledger} brief={null} tiers={tiers} serverState={serverState} />);
}

describe("AppHeader server pill", () => {
  it("says the server is waking while a sleeping instance starts", () => {
    pill("waking", null);
    expect(screen.getByText("Waking server…")).toBeInTheDocument();
    expect(screen.queryByText("Server unreachable")).not.toBeInTheDocument();
  });

  it("says unreachable only after retries give up", () => {
    pill("down", null);
    expect(screen.getByText("Server unreachable")).toBeInTheDocument();
  });

  it("lists live tiers when up, and flags cached-only mode honestly", () => {
    pill("up", ["groq", "gemini", "cache"]);
    expect(screen.getByText(/Agent live · Groq → Gemini → Cache/)).toBeInTheDocument();
  });

  it("shows cached mode when no model tier is live", () => {
    pill("up", ["cache"]);
    expect(screen.getByText(/Cached mode/)).toBeInTheDocument();
  });
});

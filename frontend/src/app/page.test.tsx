import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Home from "./page";

afterEach(() => vi.unstubAllGlobals());

describe("Home page three-pane shell", () => {
  it("renders the three landmarks: Buyer chat, Agent trace, and Seller co-founder", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/api/demo/load")) {
          return Promise.resolve({
            status: 200,
            json: async () => ({
              success: true,
              data: { order_ids: ["PO-0101"], focus_order_id: "PO-0101" },
              error: null,
            }),
          });
        }
        if (url.includes("/api/orders?")) {
          return Promise.resolve({
            status: 200,
            json: async () => ({
              success: true,
              data: {
                items: [
                  {
                    id: "PO-0101",
                    sku: "LHG-0101",
                    title: "Pastel net lehenga with dupatta",
                    value_inr: 2499,
                    payment: "COD",
                    buyer_masked: "R***t, +91 99xxxxxx88",
                    address: "near Hanuman mandir, Nerul",
                    pincode: "400706",
                    placed_at: "2026-11-22T01:47:00+05:30",
                    state: "NEW",
                  },
                ],
                next_cursor: null,
              },
              error: null,
            }),
          });
        }
        if (url.includes("/api/ledger")) {
          return Promise.resolve({
            status: 200,
            json: async () => ({
              success: true,
              data: { total_inr: 320, by_gate: { cod: 200, returns: 120 } },
              error: null,
            }),
          });
        }
        return Promise.resolve({
          status: 200,
          json: async () => ({ success: true, data: [], error: null }),
        });
      }),
    );

    render(<Home />);

    expect(screen.getByRole("region", { name: "Buyer chat" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Agent trace" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Seller co-founder" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Sample case selector" })).toBeInTheDocument();
  });
});

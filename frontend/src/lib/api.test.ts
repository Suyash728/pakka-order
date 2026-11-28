import { describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";

describe("api client envelope handling", () => {
  it("unwraps success envelope correctly", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        success: true,
        data: { status: "ok", tiers_up: ["local", "cache"] },
        error: null,
      }),
    } as unknown as Response);

    const res = await api.health();
    expect(res.status).toBe("ok");
    expect(res.tiers_up).toContain("local");
  });

  it("throws error with backend message when success is false", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      status: 404,
      json: async () => ({
        success: false,
        data: null,
        error: { code: "ORDER_NOT_FOUND", message: "Order PO-9999 not found" },
      }),
    } as unknown as Response);

    await expect(api.getOrderEvents("PO-9999")).rejects.toThrow(
      "Order PO-9999 not found",
    );
  });
});

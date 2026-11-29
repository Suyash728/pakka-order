import { describe, expect, it } from "vitest";
import { validatePhoto } from "./UploadForm";

describe("validatePhoto", () => {
  it("accepts a small jpeg", () => {
    expect(validatePhoto(new File(["x"], "a.jpg", { type: "image/jpeg" }))).toBeNull();
  });
  it("rejects files over 5 MB", () => {
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.jpg", { type: "image/jpeg" });
    expect(validatePhoto(big)).toMatch(/over 5 MB/);
  });
  it("rejects non-image types", () => {
    expect(validatePhoto(new File(["x"], "a.gif", { type: "image/gif" }))).toMatch(
      /JPG, PNG or WebP/,
    );
  });
});

import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
process.env.AUTH_SECRET = "test-secret-0123456789";
const { seal, unseal } = await import("@/lib/token-store");

describe("refresh token encryption", () => {
  it("round-trips, and never stores the token in the clear", () => {
    const s = seal("1//refresh-token-value");
    expect(s).not.toContain("refresh-token-value");
    expect(unseal(s)).toBe("1//refresh-token-value");
    expect(seal("x")).not.toBe(seal("x")); // fresh IV each time
  });
  it("refuses anything tampered with or sealed under another secret", () => {
    const s = seal("1//abc");
    const parts = s.split(".");
    parts[3] = Buffer.from("other").toString("base64url");
    expect(unseal(parts.join("."))).toBeNull();
    expect(unseal("garbage")).toBeNull();
    process.env.AUTH_SECRET = "a-different-secret";
    expect(unseal(s)).toBeNull();
  });
});

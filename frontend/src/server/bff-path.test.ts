import { describe, expect, it } from "vitest";
import { toGatewayPath } from "./bff-path";

describe("toGatewayPath", () => {
  it("chuyển tiếp API v1 kèm query", () => {
    expect(toGatewayPath(["api", "v1", "bookings", "42"], "?a=1")).toBe("/api/v1/bookings/42?a=1");
  });

  it.each([
    [["actuator", "env"]],
    [["api", "v1"]],
    [["api", "v1", "..", "actuator"]],
    [["api", "v1", "a/b"]],
    [["api", "v1", "%2e%2e"]],
    [["api", "v1", "internal", "bookings"]],
    [["api", "v1", ""]],
  ])("chặn %j", (segments) => {
    expect(toGatewayPath(segments, "")).toBeNull();
  });
});

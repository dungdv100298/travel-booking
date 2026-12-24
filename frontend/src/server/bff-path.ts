const SEGMENT = /^[A-Za-z0-9_-][A-Za-z0-9._~-]*$/;

/**
 * Chỉ chuyển tiếp API công khai `/api/v1/...` của gateway. Chặn "..", ký tự mã hóa và các
 * đường dẫn vận hành như /actuator.
 */
export function toGatewayPath(segments: readonly string[], search: string): string | null {
  if (segments.length < 3 || segments[0] !== "api" || segments[1] !== "v1") return null;
  if (!segments.every((segment) => SEGMENT.test(segment))) return null;
  if (segments[2] === "internal") return null;
  return `/${segments.join("/")}${search}`;
}

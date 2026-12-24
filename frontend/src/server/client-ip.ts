/**
 * Gateway chỉ nhận đúng một IP để giới hạn tần suất. Lấy phần tử cuối vì đó là phần do
 * load balancer thêm vào; các phần tử trước do trình duyệt tự gửi nên giả được.
 */
export function clientIp(forwardedFor: string | null): string | null {
  return forwardedFor?.split(",").at(-1)?.trim() || null;
}

/** Danh sách host ảnh được nhúng lúc build từ IMAGE_HOSTS (xem next.config.ts). */
const hosts = (process.env.IMAGE_HOSTS ?? "").split(",").filter(Boolean);

export function isAllowedImage(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && hosts.includes(hostname);
  } catch {
    return false;
  }
}

export const allowedImageHosts: readonly string[] = hosts;

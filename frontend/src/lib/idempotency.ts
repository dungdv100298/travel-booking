/** Dự phòng khi trình duyệt chặn sessionStorage. */
const memory = new Map<string, string>();

function storageKey(scope: string): string {
  return `tb-checkout:${scope}`;
}

/**
 * Một key cho mỗi lần checkout. Lưu trong sessionStorage để tải lại trang sau khi rớt mạng
 * vẫn gửi đúng key cũ, không giữ chỗ hai lần.
 */
export function idempotencyKey(scope: string): string {
  const name = storageKey(scope);
  const known = memory.get(name) ?? readStorage(name);
  if (known) return known;
  const created = crypto.randomUUID();
  memory.set(name, created);
  try {
    sessionStorage.setItem(name, created);
  } catch {
    // Đã có trong bộ nhớ.
  }
  return created;
}

export function clearIdempotencyKey(scope: string): void {
  const name = storageKey(scope);
  memory.delete(name);
  try {
    sessionStorage.removeItem(name);
  } catch {
    // Không có gì để xóa.
  }
}

function readStorage(name: string): string | null {
  try {
    return sessionStorage.getItem(name);
  } catch {
    return null;
  }
}

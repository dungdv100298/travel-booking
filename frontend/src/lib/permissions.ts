export type Permission = "property:write" | "inventory:write" | "booking:create" | "property:review";

/** Chỉ để hiện hoặc ẩn giao diện. Quyền thật do gateway và từng service kiểm tra. */
export function can(permissions: readonly string[], permission: Permission): boolean {
  return permissions.includes(permission);
}

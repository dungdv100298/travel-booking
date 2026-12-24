import type { Problem } from "./types";

/** Lỗi từ API theo problem+json. `status` 0 là không kết nối được. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly problem: Partial<Problem>;
  readonly retryAfterSeconds: number | null;

  constructor(status: number, problem: Partial<Problem>, retryAfter: string | null = null) {
    super(problem.detail ?? "Có lỗi xảy ra. Hãy thử lại.");
    this.name = "ApiError";
    this.status = status;
    this.code = problem.code ?? (status === 0 ? "NETWORK" : `HTTP_${status}`);
    this.problem = problem;
    const seconds = Number(retryAfter);
    this.retryAfterSeconds = retryAfter && Number.isFinite(seconds) ? Math.ceil(seconds) : null;
  }
}

export function isApiError(error: unknown, code?: string): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

/** Câu giải thích cho người dùng, kèm cách xử lý. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Có lỗi xảy ra. Hãy thử lại.";
  if (error.status === 0) return "Không kết nối được. Kiểm tra mạng rồi thử lại.";
  if (error.status === 401) return "Phiên đăng nhập đã hết. Hãy đăng nhập lại.";
  if (error.status === 403 && error.code !== "CSRF_INVALID") {
    return "Tài khoản của bạn không có quyền thực hiện việc này.";
  }
  if (error.status === 429) {
    const wait = error.retryAfterSeconds;
    if (wait === null) return "Bạn thao tác quá nhanh. Hãy đợi một lát rồi thử lại.";
    return `Bạn thao tác quá nhanh. Hãy thử lại sau ${wait < 60 ? `${wait} giây` : `${Math.ceil(wait / 60)} phút`}.`;
  }
  return error.message;
}

type FetchResult<T> = { data?: T; error?: unknown; response: Response };

/** Trả `data` hoặc ném ApiError, để mọi nơi gọi xử lý lỗi cùng một cách. */
export async function unwrap<T>(request: Promise<FetchResult<T>>): Promise<NonNullable<T>> {
  let result: FetchResult<T>;
  try {
    result = await request;
  } catch (error) {
    // Hủy request không phải lỗi mạng; TanStack Query cần nhận đúng AbortError.
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, {});
  }
  const { data, error, response } = result;
  if (!response.ok || data === undefined || data === null) {
    const problem = typeof error === "object" && error !== null ? (error as Partial<Problem>) : {};
    throw new ApiError(response.status, problem, response.headers.get("retry-after"));
  }
  return data;
}

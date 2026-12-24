import type {
  ActivityItem,
  ApiErrorPayload,
  Exam,
  ExamCounts,
  FileRecord,
  Role,
  User,
} from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details?: ApiErrorPayload,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function apiUrl(path: string): string {
  const configuredBase = process.env.NEXT_PUBLIC_API_URL?.trim();
  const base =
    configuredBase ||
    (process.env.NODE_ENV === "development" ? "http://localhost:5000" : "");
  if (!base) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured for this frontend deployment.");
  }
  return new URL(path.replace(/^\//, ""), `${base.replace(/\/+$/, "")}/`).toString();
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { token?: string; skipAuthRedirect?: boolean } = {},
): Promise<T> {
  const { token, skipAuthRedirect, ...requestOptions } = options;
  const headers = new Headers(requestOptions.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (requestOptions.body && !(requestOptions.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      ...requestOptions,
      headers,
      cache: "no-store",
    });
  } catch {
    throw new ApiError("Could not reach the backend. Check the API URL and server status.", 0);
  }

  if (response.status === 401 && token && !skipAuthRedirect && typeof window !== "undefined") {
    localStorage.removeItem("studyos-library-token");
    window.location.assign("/login");
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorPayload;
    throw new ApiError(body.error ?? `Request failed (${response.status})`, response.status, body);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function getToken(): string | null {
  return typeof window === "undefined" ? null : localStorage.getItem("studyos-library-token");
}

export function saveToken(token: string): void {
  localStorage.setItem("studyos-library-token", token);
}

export function clearToken(): void {
  localStorage.removeItem("studyos-library-token");
}

export async function getMe(token: string): Promise<User> {
  const response = await apiRequest<{ user: User }>("/auth/me", { token });
  return response.user;
}

export async function getExamCounts(token: string): Promise<ExamCounts> {
  return apiRequest<ExamCounts>("/api/files/counts", { token });
}

export async function getFiles(
  token: string,
  options: { exam?: Exam; type?: "json" | "pdf"; status?: "active" | "deleted" } = {},
): Promise<FileRecord[]> {
  const query = new URLSearchParams({ status: options.status ?? "active", limit: "100" });
  if (options.exam) query.set("exam", options.exam);
  if (options.type) query.set("type", options.type);
  const response = await apiRequest<{ files: FileRecord[] }>(`/api/files?${query}`, { token });
  return response.files;
}

export async function getActivities(token: string): Promise<ActivityItem[]> {
  const response = await apiRequest<{ activities: ActivityItem[] }>("/api/activity?limit=50", {
    token,
  });
  return response.activities;
}

export async function downloadFile(token: string, file: FileRecord): Promise<void> {
  const response = await fetch(apiUrl(`/api/files/${file.id}/download`), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) {
    clearToken();
    window.location.assign("/login");
    return;
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorPayload;
    throw new ApiError(body.error ?? "Download failed", response.status, body);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = file.fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function updateFile(
  token: string,
  action: "delete" | "restore" | "verify",
  fileId: string,
): Promise<void> {
  await apiRequest(`/api/admin/${action}`, {
    method: "POST",
    token,
    body: JSON.stringify({ fileId }),
  });
}

export async function disableUser(token: string, userId: string): Promise<void> {
  await apiRequest("/api/admin/disable-user", {
    method: "POST",
    token,
    body: JSON.stringify({ userId }),
  });
}

export type AdminUser = User & { isDisabled: boolean; createdAt: string };
export type UserRole = Role;

export async function getAdminUsers(token: string): Promise<AdminUser[]> {
  const response = await apiRequest<{ users: AdminUser[] }>("/api/admin/users", { token });
  return response.users;
}

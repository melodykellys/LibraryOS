export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("studyos_token");
}

export function clearSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("studyos_token");
  localStorage.removeItem("studyos_user");
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!(options.body instanceof FormData) && options.body) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch {
    throw new Error("Unable to reach the server");
  }

  if (response.status === 401) {
    clearSession();
    if (typeof window !== "undefined") window.location.replace("/login");
    throw new Error("Session expired");
  }

  let data: T & { error?: string } = {} as T & { error?: string };
  try {
    data = await response.json();
  } catch {
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
  }

  if (response.status === 403) throw new Error("Only admin can do this");
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

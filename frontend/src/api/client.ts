import type { UserProfile } from "./types";

// Access token lives ONLY in JS memory — never localStorage/sessionStorage (P10)
let accessToken: string | null = null;
let onAuthChange: ((user: UserProfile | null) => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function registerAuthListener(cb: (user: UserProfile | null) => void): void {
  onAuthChange = cb;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let inFlightRefresh: Promise<boolean> | null = null;

// Single-flight refresh across tabs via navigator.locks (P10)
export async function refreshAccessToken(): Promise<boolean> {
  if (inFlightRefresh) return inFlightRefresh;

  const doRefresh = async (): Promise<boolean> => {
    try {
      const res = await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        setAccessToken(null);
        onAuthChange?.(null);
        return false;
      }
      const data = await res.json();
      setAccessToken(data.access);
      onAuthChange?.(data.user);
      return true;
    } catch {
      return false;
    }
  };

  const runLocked: Promise<boolean> =
    typeof navigator !== "undefined" && navigator.locks
      ? new Promise<boolean>((resolve) => {
          navigator.locks
            .request("ahoum-jwt-refresh", async () => {
              resolve(await doRefresh());
            })
            .catch(() => resolve(false));
        })
      : doRefresh();

  inFlightRefresh = runLocked.finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
}

interface RequestOpts extends RequestInit {
  retryOn401?: boolean;
}

export async function apiFetch<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const { retryOn401 = true, headers, body, ...rest } = opts;
  const finalHeaders = new Headers(headers);
  if (accessToken) {
    finalHeaders.set("Authorization", `Bearer ${accessToken}`);
  }
  if (body && !(body instanceof FormData) && !finalHeaders.has("Content-Type")) {
    finalHeaders.set("Content-Type", "application/json");
  }

  const res = await fetch(path, {
    ...rest,
    body,
    headers: finalHeaders,
    credentials: "include",
  });

  if (res.status === 401 && retryOn401 && !path.includes("/api/auth/refresh")) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiFetch<T>(path, { ...opts, retryOn401: false });
    }
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const code = payload?.code || "ERROR";
    const detail =
      typeof payload?.detail === "string"
        ? payload.detail
        : payload?.detail
          ? JSON.stringify(payload.detail)
          : `Request failed (${res.status})`;
    throw new ApiError(res.status, code, detail);
  }
  return payload as T;
}

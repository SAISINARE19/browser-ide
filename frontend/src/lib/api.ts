// Typed fetch layer over the FastAPI backend. Base is "/api" (Vite proxy in dev, same origin in
// prod) unless VITE_API_BASE_URL points at a separately hosted backend (e.g. Render).
// Every request carries the Clerk session token as a Bearer header; the backend verifies it.

const BASE = `${(import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "")}/api`;

// Fields are declared, not constructor parameter properties (tsconfig: erasableSyntaxOnly).
export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `request failed with ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

// ---- "Waking up server" tracking: free hosting sleeps when idle, so the first call can be slow.
const listeners = new Set<() => void>();
let pending = 0;
let everResponded = false;
const emit = () => listeners.forEach((l) => l());

export const serverStatus = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  /** Primitive snapshot for useSyncExternalStore. */
  waiting: () => pending > 0 && !everResponded,
};

// Latest ID token, kept in sync by AuthProvider so page-close saves (keepalive) need no await.
let cachedToken: string | null = null;
export function setCachedToken(token: string | null) {
  cachedToken = token;
}

let tokenGetter: (() => Promise<string | null>) | null = null;
export function setTokenGetter(fn: (() => Promise<string | null>) | null) {
  tokenGetter = fn;
}

interface RequestOptions {
  auth?: boolean;
  keepalive?: boolean;
}

async function request<T>(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.auth !== false) {
    const token = opts.keepalive ? cachedToken : tokenGetter ? await tokenGetter().catch(() => null) : null;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
      if (!opts.keepalive) cachedToken = token;
    }
  }

  pending += 1;
  emit();
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      keepalive: opts.keepalive,
    });
  } catch {
    throw new ApiError(0, null, "Can't reach the server. Check your connection and try again.");
  } finally {
    pending -= 1;
    emit();
  }
  if (!everResponded) {
    everResponded = true;
    emit();
  }

  // FastAPI reports request-validation failures as 422 with a {detail: [...]} body.
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new ApiError(res.status, errBody);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (err instanceof ApiError) {
    const detail = (err.body as { detail?: unknown } | null)?.detail;
    if (typeof detail === "string" && detail !== "profile_missing") return detail;
    if (Array.isArray(detail) && detail[0] && typeof detail[0] === "object" && "msg" in detail[0]) {
      return String((detail[0] as { msg: unknown }).msg);
    }
    if (err.status === 0) return err.message;
    if (err.status >= 500) return "The server had a problem. Please try again in a moment.";
    return fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

// The response type is yours to declare: nothing infers across the Python boundary, so each
// interface in lib/types.ts mirrors a Pydantic model in backend/models/learntrace.py by hand.
export const apiGet = <T>(path: string, opts?: RequestOptions) => request<T>("GET", path, undefined, opts);
export const apiPost = <T>(path: string, body?: unknown, opts?: RequestOptions) =>
  request<T>("POST", path, body ?? null, opts);
export const apiPut = <T>(path: string, body?: unknown) => request<T>("PUT", path, body ?? null);
export const apiPatch = <T>(path: string, body?: unknown) => request<T>("PATCH", path, body ?? null);
export const apiDelete = <T>(path: string) => request<T>("DELETE", path);

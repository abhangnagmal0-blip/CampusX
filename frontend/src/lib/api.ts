import type { AuthResponse, HealthResponse, MessageResponse, PublicUser } from '../types/auth';

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: ApiErrorDetail[];

  constructor(message: string, status: number, code?: string, details?: ApiErrorDetail[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let accessToken: string | null = null;
let refreshPromise: Promise<AuthResponse | null> | null = null;
let onSessionExpired: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setOnSessionExpired(handler: (() => void) | null) {
  onSessionExpired = handler;
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

const NO_REFRESH_PATHS = [
  '/auth/refresh',
  '/auth/login',
  '/auth/logout',
  '/auth/otp/',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/accept-invite',
];

function shouldAttemptRefresh(path: string): boolean {
  return !NO_REFRESH_PATHS.some((p) => path.includes(p));
}

function parseErrorPayload(body: Record<string, unknown>, status: number): ApiError {
  // Backend shape: { error: { code, message, details? } }
  const errObj =
    body.error && typeof body.error === 'object' && !Array.isArray(body.error)
      ? (body.error as Record<string, unknown>)
      : null;

  if (errObj) {
    const code = typeof errObj.code === 'string' ? errObj.code : undefined;
    const message = typeof errObj.message === 'string' ? errObj.message : `Request failed (${status})`;
    const details = Array.isArray(errObj.details)
      ? (errObj.details as ApiErrorDetail[]).filter(
          (d) => d && typeof d.field === 'string' && typeof d.message === 'string',
        )
      : undefined;
    return new ApiError(message, status, code, details);
  }

  // Fallback for flat shapes or proxy failures when backend is offline
  const hasFlatMessage = typeof body.message === 'string' || typeof body.error === 'string';
  const message =
    typeof body.message === 'string'
      ? body.message
      : typeof body.error === 'string'
        ? body.error
        : status >= 500
          ? import.meta.env.DEV
            ? 'Backend API (http://localhost:4000) is offline. Start PostgreSQL + backend, or use Instant UI Design Preview.'
            : 'Service is temporarily unavailable. Please try again later.'
          : `Request failed (${status})`;
  const code =
    typeof body.code === 'string'
      ? body.code
      : !hasFlatMessage && status >= 500
        ? 'API_OFFLINE'
        : undefined;
  return new ApiError(message, status, code);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOn401 && shouldAttemptRefresh(path)) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return request<T>(path, options, false);
    }
    onSessionExpired?.();
  }

  if (!res.ok) {
    const body = await parseJsonSafe(res);
    throw parseErrorPayload(body, res.status);
  }

  return (await res.json()) as T;
}

export async function checkHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/api/health', { method: 'GET' }, false);
}

export async function loginWithPassword(email: string, password: string): Promise<AuthResponse> {
  const data = await request<AuthResponse>(
    '/api/v1/auth/login',
    { method: 'POST', body: JSON.stringify({ email, password }) },
    false,
  );
  setAccessToken(data.accessToken);
  return data;
}

export async function requestLoginOtp(email: string): Promise<MessageResponse> {
  return request<MessageResponse>(
    '/api/v1/auth/otp/request',
    { method: 'POST', body: JSON.stringify({ email }) },
    false,
  );
}

export async function loginWithOtp(email: string, code: string): Promise<AuthResponse> {
  const data = await request<AuthResponse>(
    '/api/v1/auth/otp/verify',
    { method: 'POST', body: JSON.stringify({ email, code }) },
    false,
  );
  setAccessToken(data.accessToken);
  return data;
}

export async function forgotPassword(email: string): Promise<MessageResponse> {
  return request<MessageResponse>(
    '/api/v1/auth/forgot-password',
    { method: 'POST', body: JSON.stringify({ email }) },
    false,
  );
}

export async function resetPassword(
  email: string,
  code: string,
  newPassword: string,
): Promise<MessageResponse> {
  return request<MessageResponse>(
    '/api/v1/auth/reset-password',
    { method: 'POST', body: JSON.stringify({ email, code, newPassword }) },
    false,
  );
}

export async function acceptInvite(
  email: string,
  code: string,
  password: string,
): Promise<AuthResponse> {
  const data = await request<AuthResponse>(
    '/api/v1/auth/accept-invite',
    { method: 'POST', body: JSON.stringify({ email, code, password }) },
    false,
  );
  setAccessToken(data.accessToken);
  return data;
}

export async function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          credentials: 'include',
        });
        if (!res.ok) {
          setAccessToken(null);
          return null;
        }
        const data = (await res.json()) as AuthResponse;
        setAccessToken(data.accessToken);
        return data;
      } catch {
        setAccessToken(null);
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export async function fetchMe(): Promise<{ user: PublicUser }> {
  return request<{ user: PublicUser }>('/api/v1/auth/me', { method: 'GET' });
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<AuthResponse> {
  const data = await request<AuthResponse>('/api/v1/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  setAccessToken(data.accessToken);
  return data;
}

export async function logout(): Promise<void> {
  try {
    await request<MessageResponse>('/api/v1/auth/logout', { method: 'POST' }, false);
  } finally {
    setAccessToken(null);
  }
}

export async function adminPing(): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/api/v1/admin/ping', { method: 'GET' });
}

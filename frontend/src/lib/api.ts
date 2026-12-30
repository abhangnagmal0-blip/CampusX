import type { AuthResponse, HealthResponse, MessageResponse, PublicUser, Role } from '../types/auth';

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let accessToken: string | null = null;
let refreshPromise: Promise<AuthResponse | null> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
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

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOn401 && !path.includes('/auth/refresh') && !path.includes('/auth/login')) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return request<T>(path, options, false);
    }
  }

  if (!res.ok) {
    const body = await parseJsonSafe(res);
    const nestedError =
      body.error && typeof body.error === 'object'
        ? (body.error as { code?: unknown; message?: unknown })
        : null;
    const hasBackendPayload =
      typeof body.message === 'string' ||
      typeof body.error === 'string' ||
      typeof nestedError?.message === 'string';
    const message =
      typeof nestedError?.message === 'string'
        ? nestedError.message
        : typeof body.message === 'string'
          ? body.message
          : typeof body.error === 'string'
            ? body.error
            : res.status >= 500
              ? 'Server is temporarily unavailable. Please try again shortly.'
              : `Request failed (${res.status})`;
    const code =
      typeof nestedError?.code === 'string'
        ? nestedError.code
        : typeof body.code === 'string'
          ? body.code
          : !hasBackendPayload && res.status >= 500
            ? 'API_OFFLINE'
            : undefined;
    throw new ApiError(message, res.status, code);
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
        const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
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

export interface CorrectionItem {
  id: string;
  entity_type: 'ATTENDANCE_SESSION' | 'MARK';
  entity_id: string;
  proposed_data: Record<string, unknown>;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  decision_note?: string | null;
  created_at: string;
  decided_at?: string | null;
  requested_by_name?: string;
  decided_by_name?: string | null;
}

export async function listCorrections(): Promise<{ items: CorrectionItem[] }> {
  return request<{ items: CorrectionItem[] }>('/api/v1/corrections', { method: 'GET' });
}

export async function createCorrection(payload: {
  entityType: 'ATTENDANCE_SESSION' | 'MARK';
  entityId: string;
  proposedData: Record<string, unknown>;
  reason: string;
}): Promise<{ item: CorrectionItem }> {
  return request<{ item: CorrectionItem }>('/api/v1/corrections', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function decideCorrection(
  id: string,
  decision: 'APPROVED' | 'REJECTED',
  decisionNote?: string,
): Promise<{ item: CorrectionItem }> {
  return request<{ item: CorrectionItem }>(`/api/v1/corrections/${id}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decision, decisionNote }),
  });
}

export interface AuditLogItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  created_at: string;
  actor_name?: string | null;
  actor_email?: string | null;
}

export async function listAuditLogs(limit = 20): Promise<{ items: AuditLogItem[] }> {
  return request<{ items: AuditLogItem[] }>(`/api/v1/audit-logs?limit=${limit}`, { method: 'GET' });
}

// ---- Onboarding & Student Self-Registration ----
export interface ClassSectionOption {
  id: string;
  division: string;
  semester_number: number;
  program_code: string;
}

export async function listDefaultSections(): Promise<{ items: ClassSectionOption[] }> {
  return request<{ items: ClassSectionOption[] }>('/api/v1/onboarding/sections', { method: 'GET' }, false);
}

export async function signupStudent(payload: {
  email: string;
  fullName: string;
  password: string;
  admissionNo: string;
  classSectionId?: string;
  rollNumber?: string;
}): Promise<MessageResponse> {
  return request<MessageResponse>(
    '/api/v1/onboarding/signup',
    { method: 'POST', body: JSON.stringify(payload) },
    false,
  );
}

export async function verifySignupOtp(email: string, code: string): Promise<MessageResponse> {
  return request<MessageResponse>(
    '/api/v1/onboarding/signup/verify-otp',
    { method: 'POST', body: JSON.stringify({ email, code }) },
    false,
  );
}

export interface OnboardingUserItem {
  membership_id: string;
  status: 'PENDING' | 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'LEFT';
  created_at: string;
  user_id: string;
  email: string;
  full_name: string;
  email_verified_at: string | null;
  last_login_at: string | null;
  roles: Role[];
  admission_no?: string | null;
  staff_code?: string | null;
}

export async function listOnboardingUsers(status?: string): Promise<{ items: OnboardingUserItem[] }> {
  const q = status ? `?status=${encodeURIComponent(status)}` : '';
  return request<{ items: OnboardingUserItem[] }>(`/api/v1/onboarding/users${q}`, { method: 'GET' });
}

export async function inviteUser(payload: {
  email: string;
  fullName: string;
  role: Role;
  admissionNo?: string;
  staffCode?: string;
  rollNumber?: string;
  classSectionId?: string;
}): Promise<{ item: { userId: string; membershipId: string; email: string; status: string } }> {
  return request('/api/v1/onboarding/invite', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function importUsersCsv(payload: {
  importType: 'STUDENTS' | 'FACULTY';
  fileName: string;
  csvText: string;
}): Promise<{ importedCount: number; errors: Array<{ row: number; message: string }> }> {
  return request('/api/v1/onboarding/import-csv', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function decidePendingStudent(
  membershipId: string,
  decision: 'APPROVED' | 'REJECTED',
  note?: string,
): Promise<{ item: { membershipId: string; status: string } }> {
  return request(`/api/v1/onboarding/students/${membershipId}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decision, note }),
  });
}

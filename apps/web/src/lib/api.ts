export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? '/api/v1';

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  code?: string;
  data: T;
  details?: Record<string, unknown>;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<ApiEnvelope<T>> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const rawText = await res.text();
  let body: ApiEnvelope<T> | null = null;
  if (rawText) {
    try {
      body = JSON.parse(rawText) as ApiEnvelope<T>;
    } catch {
      body = null;
    }
  }

  if (!res.ok || !body) {
    const err = new Error(
      body?.message ||
        (res.status >= 500
          ? 'The ZamBid API is temporarily unavailable. Please try again in a moment.'
          : `Request failed (HTTP ${res.status}).`)
    ) as Error & {
      code?: string;
      status?: number;
      details?: Record<string, unknown>;
    };
    err.code = body?.code ?? `HTTP_${res.status}`;
    err.status = res.status;
    err.details = body?.details;
    throw err;
  }

  return body;
}

export function formatZmwClient(amountNgwee: number): string {
  const kwacha = Math.floor(amountNgwee / 100);
  const ngwee = amountNgwee % 100;
  const base = kwacha.toLocaleString('en-ZM');
  return ngwee === 0 ? `K${base}` : `K${base}.${String(ngwee).padStart(2, '0')}`;
}

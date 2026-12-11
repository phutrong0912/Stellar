export class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function fetchJson<T>(url: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  if (!response.ok) {
    const details = await response.json().catch(() => null) as { message?: string } | null;
    throw new RequestError(response.status, details?.message ?? 'Không xử lý được yêu cầu.');
  }
  return response.json() as Promise<T>;
}

export function request<T>(base: string, path: string, body?: object, signal?: AbortSignal): Promise<T> {
  return fetchJson<T>(base + '/v1/sample-onboarding' + path, body, signal);
}

export function message(error: unknown): string {
  return error instanceof RequestError ? error.message : 'Không kết nối được máy chủ. Hãy thử lại.';
}

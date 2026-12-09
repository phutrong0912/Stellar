export class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function request<T>(base: string, path: string, token?: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${base}/v1/sample-onboarding${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  if (!response.ok) {
    const details = await response.json().catch(() => null) as { message?: string } | null;
    throw new RequestError(response.status, details?.message ?? 'Không xử lý được yêu cầu.');
  }
  return response.json() as Promise<T>;
}

export function message(error: unknown): string {
  return error instanceof RequestError ? error.message : 'Không kết nối được API hồ sơ mẫu. Hãy thử lại.';
}

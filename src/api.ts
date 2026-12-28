/** What came back from the Python backend. */
export type ApiResult<T> =
  | { status: 'ok'; data: T }
  /** The backend understood the request and said no, with a reason if it has one. */
  | { status: 'refused'; code: number; message: string | null }
  | { status: 'offline' };

/** Never throws. Vite passes everything under /api on to the backend. */
export const request = async <T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  signal?: AbortSignal
): Promise<ApiResult<T>> => {
  try {
    const response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    if (response.status === 204) return { status: 'ok', data: undefined as T };
    // Fails when the answer did not come from the backend but from something before it.
    const data = await response.json();
    if (response.ok) return { status: 'ok', data };
    const message = typeof data.detail === 'string' ? data.detail : null;
    if (message !== null || response.status === 422) {
      return { status: 'refused', code: response.status, message };
    }
  } catch {
    // Not reachable, or not our backend.
  }
  return { status: 'offline' };
};

export const postJson = <T>(path: string, body: unknown, signal?: AbortSignal) =>
  request<T>('POST', path, body, signal);

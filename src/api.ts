/** What came back from the Python backend. */
export type ApiResult<T> =
  | { status: 'ok'; data: T }
  /** The backend understood the request and said no, with a reason if it has one. */
  | { status: 'refused'; message: string | null }
  | { status: 'offline' };

/** Never throws. Vite passes everything under /api on to the backend. */
export const postJson = async <T>(
  path: string,
  body: unknown,
  signal?: AbortSignal
): Promise<ApiResult<T>> => {
  try {
    const response = await fetch(`/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (response.ok) return { status: 'ok', data: await response.json() };
    if (response.status === 422) {
      const { detail } = await response.json();
      return { status: 'refused', message: typeof detail === 'string' ? detail : null };
    }
  } catch {
    // Not reachable, or the answer did not come from the backend.
  }
  return { status: 'offline' };
};

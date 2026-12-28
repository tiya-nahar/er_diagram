/** Shown when the Python backend does not answer. */
export function ServerOffline({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
      {import.meta.env.DEV ? (
        <>
          <p className="font-semibold text-slate-900">The Python server is not answering.</p>
          <p>Start it in a second terminal, from the backend folder:</p>
          <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3 text-slate-100">
            .venv\Scripts\python -m uvicorn app.main:app --reload
          </pre>
        </>
      ) : (
        <>
          <p className="font-semibold text-slate-900">The SQL server is not answering yet.</p>
          <p>
            It sleeps when nobody uses it and can take a minute to wake up. Your design is
            safe in this browser.
          </p>
        </>
      )}
      <button
        type="button"
        onClick={onRetry}
        className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white transition hover:bg-slate-700"
      >
        Try again
      </button>
    </div>
  );
}

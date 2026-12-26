import { useEffect, useState } from 'react';
import { Check, Copy, Download, TriangleAlert } from 'lucide-react';
import type { DesignModel } from '../../model';
import { useDesignStore } from '../../store/designStore';

interface SqlExport {
  sql: string;
  notes: string[];
}

type Result = SqlExport | 'offline' | 'refused';

const requestSql = async (model: DesignModel, signal: AbortSignal): Promise<Result> => {
  const response = await fetch('/api/sql/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(model),
    signal,
  });
  if (response.status === 422) return 'refused';
  // Without the Python server, the answer is an error or a web page.
  if (!response.ok) return 'offline';
  return response.json();
};

/** Shows the design as PostgreSQL, written by the Python backend. */
export function SqlView({
  mustFix,
  onOpenCheck,
}: {
  /** How many serious problems the design still has. */
  mustFix: number;
  onOpenCheck: () => void;
}) {
  const model = useDesignStore((state) => state.model);
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);
  const isEmpty = model.entities.length === 0;

  useEffect(() => {
    if (isEmpty) return;
    const request = new AbortController();
    requestSql(model, request.signal)
      .catch((): Result => 'offline')
      .then((next) => {
        // A newer design has already been sent, so this answer is out of date.
        if (!request.signal.aborted) setResult(next);
      });
    return () => request.abort();
  }, [model, isEmpty, attempt]);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-5 rounded-3xl border border-slate-200 bg-white p-6">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">SQL</h2>
          <p className="mt-1 text-sm text-slate-500">
            Your design as PostgreSQL tables. Run it in an empty database.
          </p>
        </div>

        {isEmpty ? (
          <p className="text-sm text-slate-500">There is no SQL yet. Add an entity first.</p>
        ) : (
          <>
            {mustFix > 0 && (
              <p className="flex flex-wrap items-center gap-x-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <TriangleAlert size={16} />
                This design still has {mustFix} {mustFix === 1 ? 'thing' : 'things'} to fix, so
                the SQL may be incomplete.
                <button
                  type="button"
                  onClick={onOpenCheck}
                  className="font-semibold underline underline-offset-4"
                >
                  See what to fix
                </button>
              </p>
            )}
            {result === null && <p className="text-sm text-slate-500">Writing the SQL…</p>}
            {result === 'offline' && (
              <div role="alert" className="space-y-3 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
                <p className="font-semibold text-slate-900">The Python server is not answering.</p>
                <p>Start it in a second terminal, from the backend folder:</p>
                <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3 text-slate-100">
                  .venv\Scripts\python -m uvicorn app.main:app --reload
                </pre>
                <button
                  type="button"
                  onClick={() => setAttempt((count) => count + 1)}
                  className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white transition hover:bg-slate-700"
                >
                  Try again
                </button>
              </div>
            )}
            {result === 'refused' && (
              <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-900">
                The server could not read this design. Undo your last change and try again.
              </p>
            )}
            {result !== null && typeof result === 'object' && (
              <SqlResult result={result} fileName={fileNameOf(model.name)} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

const fileNameOf = (name: string) =>
  `${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '') || 'design'}.sql`;

function SqlResult({ result: { sql, notes }, fileName }: { result: SqlExport; fileName: string }) {
  // The text that was copied, so the tick goes away when the SQL changes.
  const [copied, setCopied] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(sql);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([sql], { type: 'application/sql' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={copy}
          className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
        >
          {copied === sql ? <Check size={16} /> : <Copy size={16} />}
          {copied === sql ? 'Copied' : 'Copy SQL'}
        </button>
        <button
          type="button"
          onClick={download}
          className="flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <Download size={16} /> Download {fileName}
        </button>
        {copyFailed && (
          <span role="alert" className="text-sm text-red-700">
            The browser did not allow copying. Use Download instead.
          </span>
        )}
      </div>
      {notes.length > 0 && (
        <div className="text-sm text-slate-700">
          <h3 className="font-semibold text-slate-900">Good to know</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {notes.map((note) => (
              <li key={note} className="break-words">{note}</li>
            ))}
          </ul>
        </div>
      )}
      <pre
        aria-label="Generated SQL"
        className="overflow-x-auto rounded-2xl bg-slate-900 p-5 text-sm leading-6 text-slate-100"
      >
        {sql}
      </pre>
    </>
  );
}

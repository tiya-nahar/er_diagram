import { useEffect, useState } from 'react';
import { Check, FolderOpen, PenLine, Redo2, TriangleAlert, Undo2, Workflow, X } from 'lucide-react';
import { useDesignStore } from '../../store/designStore';
import { CanvasView } from './CanvasView';
import { FormView } from './FormView';
import { ProjectsView } from './ProjectsView';
import { TextField } from './fields';
import { isTyping } from './isTyping';

type View = 'form' | 'canvas' | 'projects';

const VIEWS = [
  { id: 'form', label: 'Form', Icon: PenLine },
  { id: 'canvas', label: 'Canvas', Icon: Workflow },
] as const;

/** Form and canvas are two ways to edit the same Design Model. */
export function DesignWorkspace() {
  const [view, setView] = useState<View>('form');
  const name = useDesignStore((state) => state.model.name);
  const saveStatus = useDesignStore((state) => state.saveStatus);
  const error = useDesignStore((state) => state.error);
  const canUndo = useDesignStore((state) => state.past.length > 0);
  const canRedo = useDesignStore((state) => state.future.length > 0);
  const { run, undo, redo, dismissError } = useDesignStore.getState();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' || key === 'y') {
        event.preventDefault();
        if (key === 'y' || event.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  // Changes save themselves; warn only when the browser refused.
  useEffect(() => {
    if (saveStatus !== 'failed') return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveStatus]);

  return (
    <div className="flex h-screen flex-col gap-4 p-4 text-slate-900">
      <header className="flex flex-wrap items-center gap-4 rounded-3xl border border-slate-200 bg-white px-5 py-3">
        <h1 className="text-lg font-bold">ER Genie</h1>
        <TextField
          label="Design name"
          value={name}
          onSave={(next) => run({ type: 'renameModel', name: next })}
        />
        {saveStatus === 'saved' && (
          <span className="flex items-center gap-1 text-sm text-slate-500">
            <Check size={15} /> Saved
          </span>
        )}
        {saveStatus === 'failed' && (
          <span
            role="alert"
            title="The browser refused to store this design. Its storage may be full or blocked."
            className="flex items-center gap-1 text-sm font-semibold text-red-700"
          >
            <TriangleAlert size={15} /> Not saved
          </span>
        )}

        <nav className="mx-auto flex gap-1 rounded-2xl bg-slate-100 p-1">
          {VIEWS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => setView(id)}
              className={`flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold transition ${
                view === id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </nav>

        <div className="flex gap-2">
          <button
            type="button"
            aria-pressed={view === 'projects'}
            onClick={() => setView('projects')}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
              view === 'projects'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FolderOpen size={16} /> My designs
          </button>
          <HistoryButton label="Undo" onClick={undo} disabled={!canUndo}>
            <Undo2 size={18} />
          </HistoryButton>
          <HistoryButton label="Redo" onClick={redo} disabled={!canRedo}>
            <Redo2 size={18} />
          </HistoryButton>
        </div>
      </header>

      <main className="min-h-0 flex-1">
        {view === 'form' && <FormView onOpenCanvas={() => setView('canvas')} />}
        {view === 'canvas' && <CanvasView />}
        {view === 'projects' && <ProjectsView onOpen={() => setView('form')} />}
      </main>

      {error && (
        <div
          role="alert"
          className="fixed bottom-6 left-1/2 z-50 flex max-w-xl -translate-x-1/2 items-start gap-3 rounded-2xl bg-slate-900 px-5 py-3 text-sm text-white shadow-lg"
        >
          <span>{error}</span>
          <button type="button" aria-label="Dismiss" onClick={dismissError}>
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

function HistoryButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="rounded-xl border border-slate-200 p-2 text-slate-700 transition hover:bg-slate-50 disabled:opacity-30"
    >
      {children}
    </button>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Check, Database, FolderOpen, ListChecks, PenLine, Redo2, Sparkles, TriangleAlert, Undo2, Workflow, X } from 'lucide-react';
import { validateModel, type ValidationRule } from '../../model';
import { useAssistantStore } from '../../store/assistant';
import { useDesignStore, type SpotPart } from '../../store/designStore';
import { go } from '../../route';
import { Logo } from '../Logo';
import { AssistantPanel } from './AssistantPanel';
import { CanvasView } from './CanvasView';
import { CheckView } from './CheckView';
import { FormView } from './FormView';
import { SqlView } from './SqlView';
import { TextField } from './fields';
import { isTyping } from './isTyping';

type View = 'form' | 'canvas' | 'sql' | 'check';

const VIEWS = [
  { id: 'form', label: 'Form', Icon: PenLine },
  { id: 'canvas', label: 'Canvas', Icon: Workflow },
  { id: 'sql', label: 'SQL', Icon: Database },
] as const;

/** Where in an item's options each kind of problem is fixed. */
const PART_TO_FIX: Record<ValidationRule, SpotPart> = {
  'VR-001': 'attributes',
  'VR-002': 'name',
  'VR-003': 'relationships',
  'VR-004': 'mustHave',
  'VR-005': 'weak',
  'VR-007': 'mustHave',
  'VR-008': 'name',
  'VR-009': 'attributes',
  'VR-010': 'attributes',
};

/** Form and canvas are two ways to edit the same Design Model; SQL is made from it. */
export function DesignWorkspace() {
  // A design with something in it opens as its diagram, a new one as the form.
  const [view, setView] = useState<View>(() =>
    useDesignStore.getState().model.entities.length > 0 ? 'canvas' : 'form'
  );
  // The card the form opens with, when a problem in the check leads there.
  const [formCard, setFormCard] = useState<string | null>(null);
  const show = (next: View, card: string | null = null) => {
    setFormCard(card);
    setView(next);
  };

  const model = useDesignStore((state) => state.model);
  const name = model.name;
  const issues = useMemo(() => validateModel(model), [model]);
  const saveStatus = useDesignStore((state) => state.saveStatus);
  const error = useDesignStore((state) => state.error);
  const canUndo = useDesignStore((state) => state.past.length > 0);
  const canRedo = useDesignStore((state) => state.future.length > 0);
  const isAssistantOpen = useAssistantStore((state) => state.isOpen);
  const { setOpen: openAssistant } = useAssistantStore.getState();
  const { run, select, showSpot, undo, redo, dismissError } = useDesignStore.getState();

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
        <Logo />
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
              onClick={() => show(id)}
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

        <div className="flex flex-wrap gap-2">
          <HeaderButton isOpen={isAssistantOpen} onClick={() => openAssistant(!isAssistantOpen)}>
            <Sparkles size={16} /> Ask AI
          </HeaderButton>
          <HeaderButton isOpen={view === 'check'} onClick={() => show('check')}>
            <ListChecks size={16} /> Check design
            {issues.length > 0 && (
              <span
                title={`${issues.length} to look at`}
                className={`min-w-5 rounded-full px-1.5 text-center text-xs leading-5 ${
                  issues[0].severity === 'high'
                    ? 'bg-red-600 text-white'
                    : 'bg-amber-400 text-slate-950'
                }`}
              >
                {issues.length}
              </span>
            )}
          </HeaderButton>
          <HeaderButton isOpen={false} onClick={() => go('/designs')}>
            <FolderOpen size={16} /> My designs
          </HeaderButton>
          <HistoryButton label="Undo" onClick={undo} disabled={!canUndo}>
            <Undo2 size={18} />
          </HistoryButton>
          <HistoryButton label="Redo" onClick={redo} disabled={!canRedo}>
            <Redo2 size={18} />
          </HistoryButton>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-4">
        <main className="min-w-0 flex-1">
          {view === 'form' && (
            <FormView initialCard={formCard} onOpenCanvas={() => show('canvas')} />
          )}
          {view === 'canvas' && <CanvasView />}
          {view === 'sql' && (
            <SqlView
              mustFix={issues.filter((issue) => issue.severity === 'high').length}
              onOpenCheck={() => show('check')}
            />
          )}
          {view === 'check' && (
            <CheckView
              issues={issues}
              onOpen={(where, { rule, targetId }) => {
                if (where === 'canvas') select(targetId);
                // In the form, an attribute is found inside its entity's card.
                const owner = model.entities.find((e) =>
                  e.attributes.some((a) => a.id === targetId)
                );
                show(where, owner?.id ?? targetId);
                showSpot({ targetId, part: PART_TO_FIX[rule] });
              }}
            />
          )}
        </main>
        {isAssistantOpen && <AssistantPanel onFirstAccepted={() => show('canvas')} />}
      </div>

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

function HeaderButton({
  isOpen,
  onClick,
  children,
}: {
  isOpen: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={isOpen}
      onClick={onClick}
      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
        isOpen
          ? 'border-slate-900 bg-slate-900 text-white'
          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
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

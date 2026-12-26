import { CircleCheck } from 'lucide-react';
import type { DesignModel, Severity, ValidationIssue } from '../../model';
import { useDesignStore } from '../../store/designStore';

const GROUPS: { severity: Severity; title: string; hint: string; dot: string }[] = [
  {
    severity: 'high',
    title: 'Must fix',
    hint: 'The database will not work properly until these are fixed.',
    dot: 'bg-red-600',
  },
  {
    severity: 'medium',
    title: 'Should check',
    hint: 'Something looks incomplete. Fix it unless you meant it.',
    dot: 'bg-amber-500',
  },
  {
    severity: 'low',
    title: 'Suggestions',
    hint: 'Small things that make the design easier to understand.',
    dot: 'bg-slate-400',
  },
];

/** Lists what is wrong with the design. Fixing happens in the form or canvas. */
export function CheckView({
  issues,
  onOpenForm,
  onOpenCanvas,
}: {
  issues: ValidationIssue[];
  /** Receives the form card to open. */
  onOpenForm: (cardId: string) => void;
  onOpenCanvas: (targetId: string) => void;
}) {
  const model = useDesignStore((state) => state.model);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-slate-200 bg-white p-6">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Check design</h2>
          <p className="mt-1 text-sm text-slate-500">
            This list updates by itself as you fix things. Nothing is changed for you.
          </p>
        </div>

        {issues.length === 0 &&
          (model.entities.length === 0 ? (
            <p className="text-sm text-slate-500">
              There is nothing to check yet. Add an entity first.
            </p>
          ) : (
            <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-900">
              <CircleCheck size={20} /> No problems found.
            </p>
          ))}

        {GROUPS.map(({ severity, title, hint, dot }) => {
          const group = issues.filter((issue) => issue.severity === severity);
          if (group.length === 0) return null;
          return (
            <section key={severity} aria-label={title}>
              <h3 className="flex items-center gap-2 font-semibold text-slate-900">
                <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
                {title} ({group.length})
              </h3>
              <p className="mt-0.5 text-sm text-slate-500">{hint}</p>
              <ul className="mt-3 divide-y divide-slate-200 rounded-2xl border border-slate-200">
                {group.map((issue) => (
                  <li key={issue.id} className="flex flex-wrap items-center gap-3 p-4">
                    <div className="min-w-0 flex-1 basis-72">
                      <p title={issue.rule} className="break-words font-medium text-slate-900">
                        {issue.message}
                      </p>
                      <p className="mt-0.5 break-words text-sm text-slate-600">{issue.fix}</p>
                    </div>
                    <div className="flex gap-2">
                      <OpenButton onClick={() => onOpenForm(cardOf(model, issue.targetId))}>
                        Open in form
                      </OpenButton>
                      <OpenButton onClick={() => onOpenCanvas(issue.targetId)}>
                        Open in canvas
                      </OpenButton>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** In the form, an attribute is found inside its entity's card. */
const cardOf = (model: DesignModel, targetId: string) =>
  model.entities.find((e) => e.attributes.some((a) => a.id === targetId))?.id ?? targetId;

function OpenButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-amber-400 hover:bg-amber-50"
    >
      {children}
    </button>
  );
}

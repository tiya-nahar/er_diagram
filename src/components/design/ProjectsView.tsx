import { useState } from 'react';
import { Copy, FileInput, Trash2 } from 'lucide-react';
import { createDesignModel } from '../../model';
import { useDesignStore } from '../../store/designStore';
import { projects, type Project } from '../../store/projects';
import { QuickAdd } from './fields';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function ProjectsView({
  onOpen,
  onImport,
}: {
  onOpen: () => void;
  onImport: () => void;
}) {
  const currentId = useDesignStore((state) => state.model.id);
  const { openProject, startNew } = useDesignStore.getState();
  const [saved, setSaved] = useState<Project[]>(() => projects?.list() ?? []);
  const [problem, setProblem] = useState('');
  const refresh = () => setSaved(projects?.list() ?? []);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-5 rounded-3xl border border-slate-200 bg-white p-6">
        <div>
          <h2 className="text-xl font-semibold">My designs</h2>
          <p className="mt-1 text-sm text-slate-500">
            Saved in this browser on this computer. Clearing the browser's site
            data deletes them.
          </p>
        </div>

        <QuickAdd
          placeholder="Name of the new design, e.g. Hospital"
          button="New design"
          onAdd={(name) => {
            startNew(createDesignModel(name));
            onOpen();
            return true;
          }}
        />

        <button
          type="button"
          onClick={onImport}
          className="flex items-center gap-2 text-sm font-semibold underline decoration-amber-400 decoration-2 underline-offset-4"
        >
          <FileInput size={16} /> Import from SQL
        </button>

        {problem && (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
            {problem}
          </p>
        )}
        {saved.length === 0 && (
          <p className="text-sm text-slate-500">No saved designs yet.</p>
        )}

        <ul className="space-y-3">
          {saved.map((project) => {
            const { model, updatedAt } = project;
            const isCurrent = model.id === currentId;
            return (
              <li
                key={model.id}
                className={`flex items-center gap-1 rounded-2xl border p-2 ${
                  isCurrent ? 'border-amber-400' : 'border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!isCurrent) openProject(project);
                    onOpen();
                  }}
                  className="min-w-0 flex-1 rounded-xl px-3 py-2 text-left transition hover:bg-slate-50"
                >
                  <span className="block truncate font-semibold">
                    {model.name}
                    {isCurrent && (
                      <span className="ml-2 text-sm font-medium text-amber-600">Open now</span>
                    )}
                  </span>
                  <span className="block text-sm text-slate-500">
                    {count(model.entities.length, 'entity', 'entities')},{' '}
                    {count(model.relationships.length, 'relationship', 'relationships')}
                    {' · '}
                    {new Date(updatedAt).toLocaleString([], {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Duplicate ${model.name}`}
                  title={`Duplicate ${model.name}`}
                  onClick={() => {
                    try {
                      projects?.duplicate(project, Date.now());
                      setProblem('');
                    } catch {
                      setProblem('The copy could not be saved. Browser storage may be full.');
                    }
                    refresh();
                  }}
                  className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <Copy size={17} />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${model.name}`}
                  title={`Delete ${model.name}`}
                  onClick={() => {
                    if (!window.confirm(`Delete "${model.name}" for good? This cannot be undone.`)) {
                      return;
                    }
                    projects?.remove(model.id);
                    if (isCurrent) openProject(null);
                    refresh();
                  }}
                  className="rounded-xl p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={17} />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

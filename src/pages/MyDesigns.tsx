import { useEffect, useState, type ReactNode } from 'react';
import { Code, Copy, Download, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { Link } from '../components/Link';
import { downloadFile, fileNameOf } from '../download';
import { examples } from '../model/examples';
import { go } from '../route';
import { useDesignStore } from '../store/designStore';
import { openExample } from '../store/openExample';
import { readProjectFile, writeProjectFile } from '../store/projectFile';
import { onProjectsChange, projects, type Project } from '../store/projects';
import { AskAi } from './AskAi';
import { DesignCard } from './DesignCard';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const START =
  'flex cursor-pointer items-center gap-4 rounded-2xl p-5 text-left transition focus-within:outline-2';
const PLAIN = `${START} border border-slate-400 hover:border-ink hover:bg-slate-50`;

export function MyDesigns() {
  const currentId = useDesignStore((state) => state.model.id);
  const { openProject, startNew } = useDesignStore.getState();
  const [saved, setSaved] = useState<Project[]>(() => projects?.list() ?? []);
  const [search, setSearch] = useState('');
  const [problem, setProblem] = useState('');
  // Also when designs arrive from the user's account.
  useEffect(() => onProjectsChange(() => setSaved(projects?.list() ?? [])), []);
  const wanted = search.trim().toLowerCase();
  const found = saved.filter(({ model }) => model.name.toLowerCase().includes(wanted));

  const openFile = async (file: File | undefined) => {
    if (!file) return;
    const opened = readProjectFile(await file.text());
    if (!opened) {
      setProblem(`"${file.name}" is not a design file from ER Genie.`);
      return;
    }
    startNew(opened.model, opened.positions);
    go('/design');
  };

  const duplicate = (project: Project) => {
    try {
      projects?.duplicate(project, Date.now());
      setProblem('');
    } catch {
      setProblem('The copy could not be saved. Browser storage may be full.');
    }
  };

  const remove = ({ model }: Project) => {
    if (!window.confirm(`Delete "${model.name}" for good? This cannot be undone.`)) return;
    projects?.remove(model.id);
    if (model.id === currentId) openProject(null);
  };

  return (
    <div className="space-y-9">
      <section className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">Start something new</h1>
        <AskAi />
        <div className="grid gap-4 lg:grid-cols-3">
          <button
            type="button"
            onClick={() => {
              openProject(null);
              go('/design');
            }}
            className={`${START} border-2 border-ink bg-amber-brand hover:bg-amber-soft`}
          >
            <Plus size={22} />
            <StartText title="Blank design">Begin with a form</StartText>
          </button>
          <Link to="/import" className={PLAIN}>
            <Code size={22} />
            <StartText title="From SQL">Paste your tables</StartText>
          </Link>
          <label className={PLAIN}>
            <FolderOpen size={22} />
            <StartText title="From a file">Open a saved design</StartText>
            <input
              type="file"
              accept=".json"
              className="sr-only"
              onChange={(event) => {
                void openFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="mr-1 font-semibold">Or an example:</span>
          {examples.map((example) => (
            <button
              key={example.model.id}
              type="button"
              onClick={() => {
                openExample(example);
                go('/design');
              }}
              className="min-h-11 rounded-full border border-slate-400 px-4.5 font-medium transition hover:border-ink hover:bg-slate-50"
            >
              {example.model.name}
            </button>
          ))}
        </div>
        {problem && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">
            {problem}
          </p>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold">My designs</h2>
          {saved.length > 0 && (
            <input
              type="search"
              aria-label="Search designs"
              placeholder="Search designs"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-400 px-4 outline-none focus:border-ink sm:w-72"
            />
          )}
        </div>
        {saved.length === 0 && (
          <p className="text-slate-600">Nothing here yet. What you make is saved here by itself.</p>
        )}
        {saved.length > 0 && found.length === 0 && (
          <p className="text-slate-600">No design has that name.</p>
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(270px,100%),1fr))] gap-5">
          {found.map((project) => {
            const { model, positions, updatedAt } = project;
            return (
              <DesignCard
                key={model.id}
                model={model}
                positions={positions}
                onOpen={() => {
                  // Opening it again would throw away its undo history.
                  if (model.id !== currentId) openProject(project);
                  go('/design');
                }}
                actions={
                  <>
                    <CardButton
                      label={`Download ${model.name}`}
                      onClick={() =>
                        downloadFile(
                          new Blob([writeProjectFile(project)], { type: 'application/json' }),
                          `${fileNameOf(model.name)}.json`
                        )
                      }
                    >
                      <Download size={17} />
                    </CardButton>
                    <CardButton label={`Duplicate ${model.name}`} onClick={() => duplicate(project)}>
                      <Copy size={17} />
                    </CardButton>
                    <CardButton label={`Delete ${model.name}`} onClick={() => remove(project)}>
                      <Trash2 size={17} />
                    </CardButton>
                  </>
                }
              >
                <span className="block">
                  {count(model.entities.length, 'entity', 'entities')},{' '}
                  {count(model.relationships.length, 'relationship', 'relationships')}
                </span>
                {new Date(updatedAt).toLocaleString([], {
                  day: 'numeric',
                  month: 'short',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </DesignCard>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function StartText({ title, children }: { title: string; children: ReactNode }) {
  return (
    <span>
      <b className="block text-lg leading-snug">{title}</b>
      {children}
    </span>
  );
}

function CardButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="rounded-lg p-2.5 text-slate-500 transition hover:bg-slate-100 hover:text-ink"
    >
      {children}
    </button>
  );
}

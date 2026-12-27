import { useState } from 'react';
import { ArrowLeft, FileUp } from 'lucide-react';
import { postJson } from '../../api';
import {
  applyOperations,
  createDesignModel,
  type DesignModel,
  type ModelOperation,
} from '../../model';
import { useDesignStore } from '../../store/designStore';
import { ServerOffline } from './ServerOffline';

type State =
  | { step: 'write' | 'reading' | 'offline' }
  | { step: 'refused'; message: string }
  /** Nothing is saved until the user accepts this. */
  | { step: 'proposal'; model: DesignModel; notes: string[] };

/** Turns SQL into a new design, after showing what it would be. */
export function ImportView({
  onBack,
  onCreated,
}: {
  onBack: () => void;
  onCreated: () => void;
}) {
  const startNew = useDesignStore((state) => state.startNew);
  const [name, setName] = useState('');
  const [sql, setSql] = useState('');
  const [state, setState] = useState<State>({ step: 'write' });

  const read = async () => {
    setState({ step: 'reading' });
    const result = await postJson<{ operations: ModelOperation[]; notes: string[] }>(
      '/sql/import',
      { sql }
    );
    if (result.status === 'offline') return setState({ step: 'offline' });
    if (result.status === 'refused') {
      return setState({
        step: 'refused',
        message: result.message ?? 'This SQL is too long to import.',
      });
    }
    // The same rules as for any other change decide whether the design is valid.
    const applied = applyOperations(createDesignModel('Imported design'), result.data.operations);
    setState(
      applied.ok
        ? { step: 'proposal', model: applied.model, notes: result.data.notes }
        : { step: 'refused', message: `These tables do not fit a design: ${applied.message}` }
    );
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    setSql(await file.text());
    if (!name) setName(file.name.replace(/\.sql$/i, ''));
    setState({ step: 'write' });
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-5 rounded-3xl border border-slate-200 bg-white p-6">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft size={16} /> My designs
          </button>
          <h2 className="mt-3 text-xl font-semibold">Import from SQL</h2>
          <p className="mt-1 text-sm text-slate-500">
            Paste the CREATE TABLE commands of a database to get its ER diagram. The SQL is
            only read, never run.
          </p>
        </div>

        <textarea
          aria-label="SQL to import"
          value={sql}
          onChange={(event) => {
            setSql(event.target.value);
            // What was shown no longer belongs to this text.
            setState({ step: 'write' });
          }}
          placeholder={'CREATE TABLE student (\n    student_id INT PRIMARY KEY,\n    name VARCHAR(100)\n);'}
          rows={12}
          spellCheck={false}
          className="w-full rounded-2xl border border-slate-300 p-4 font-mono text-sm outline-none focus:border-amber-400"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={read}
            disabled={!sql.trim() || state.step === 'reading'}
            className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-40"
          >
            {state.step === 'reading' ? 'Reading…' : 'Read SQL'}
          </button>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition focus-within:border-amber-400 hover:bg-slate-50">
            <FileUp size={16} /> Choose a .sql file
            <input
              type="file"
              accept=".sql,.txt"
              className="sr-only"
              onChange={(event) => {
                void readFile(event.target.files?.[0]);
                // Lets the same file be chosen again after it was changed.
                event.target.value = '';
              }}
            />
          </label>
        </div>

        {state.step === 'offline' && <ServerOffline onRetry={read} />}
        {state.step === 'refused' && (
          <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-900">
            {state.message}
          </p>
        )}
        {state.step === 'proposal' && (
          <Proposal
            model={state.model}
            notes={state.notes}
            name={name}
            onRename={setName}
            onAccept={() => {
              startNew({ ...state.model, name: name.trim() || state.model.name });
              onCreated();
            }}
          />
        )}
      </div>
    </div>
  );
}

function Proposal({
  model: { entities, relationships, name: defaultName },
  notes,
  name,
  onRename,
  onAccept,
}: {
  model: DesignModel;
  notes: string[];
  name: string;
  onRename: (name: string) => void;
  onAccept: () => void;
}) {
  const nameOf = (id: string) => entities.find((e) => e.id === id)?.name;

  return (
    <section aria-label="What was found" className="space-y-4 border-t border-slate-200 pt-5">
      <h3 className="text-lg font-semibold">
        Found {entities.length} {entities.length === 1 ? 'entity' : 'entities'} and{' '}
        {relationships.length} {relationships.length === 1 ? 'relationship' : 'relationships'}
      </h3>
      <ul className="space-y-1.5 text-sm">
        {entities.map((entity) => (
          <li key={entity.id} className="break-words text-slate-600">
            <span className="font-semibold text-slate-900">{entity.name}</span>
            {entity.kind !== 'strong' && ` (${entity.kind})`}
            {entity.attributes.length > 0 &&
              `: ${entity.attributes.map((a) => a.name).join(', ')}`}
          </li>
        ))}
      </ul>
      {relationships.length > 0 && (
        <ul className="space-y-1.5 text-sm text-slate-600">
          {relationships.map(({ id, name: label, participants: [a, b] }) => (
            <li key={id} className="break-words">
              {nameOf(a.entityId)} {a.multiplicity} : {b.multiplicity} {nameOf(b.entityId)}
              {' · '}
              {label}
              {a.role && ` (${[a.role, b.role].filter(Boolean).join(' / ')})`}
            </li>
          ))}
        </ul>
      )}
      {notes.length > 0 && (
        <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">Please check</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {notes.map((note, index) => (
              <li key={index} className="break-words">{note}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <input
          aria-label="Name of the new design"
          value={name}
          onChange={(event) => onRename(event.target.value)}
          placeholder={defaultName}
          className="min-w-0 flex-1 basis-56 rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-amber-400"
        />
        <button
          type="button"
          onClick={onAccept}
          className="rounded-xl bg-amber-400 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
        >
          Create this design
        </button>
      </div>
      <p className="text-sm text-slate-500">
        This makes a new design. Your other designs stay as they are.
      </p>
    </section>
  );
}

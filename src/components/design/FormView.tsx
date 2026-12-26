import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { exampleOperations } from '../../model/example';
import { useDesignStore } from '../../store/designStore';
import { EntityEditor } from './EntityEditor';
import { RelationshipEditor } from './RelationshipEditor';
import { NewRelationship } from './NewRelationship';
import { QuickAdd, TextField } from './fields';

export function FormView({
  initialCard,
  onOpenCanvas,
}: {
  /** The entity or relationship to start with open and in view. */
  initialCard: string | null;
  onOpenCanvas: () => void;
}) {
  const model = useDesignStore((state) => state.model);
  const run = useDesignStore((state) => state.run);
  const remove = useDesignStore((state) => state.remove);
  const [openId, setOpenId] = useState<string | null>(initialCard);

  useEffect(() => {
    if (initialCard) document.getElementById(`card-${initialCard}`)?.scrollIntoView();
  }, [initialCard]);

  const toggle = (id: string) => setOpenId(openId === id ? null : id);
  const nameOf = (id: string) =>
    model.entities.find((e) => e.id === id)?.name ?? '';

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-6xl gap-6 pb-8 lg:grid-cols-2">
        <Section
          step="Step 1"
          title="Entities"
          hint="The things you want to store data about, such as Student or Course."
        >
          <QuickAdd
            placeholder="New entity, e.g. Student"
            button="Add entity"
            onAdd={(name) => {
              const id = uuidv4();
              const added = run({ type: 'createEntity', id, name });
              if (added) setOpenId(id);
              return added;
            }}
          />
          {model.entities.length === 0 && (
            <p className="text-sm text-slate-500">
              Nothing here yet. Add your first entity, or{' '}
              <button
                type="button"
                onClick={() => run(...exampleOperations)}
                className="font-semibold text-slate-900 underline decoration-amber-400 decoration-2 underline-offset-4"
              >
                load a college example
              </button>{' '}
              to see how it works.
            </p>
          )}
          {model.entities.map((entity) => (
            <Card
              key={entity.id}
              id={entity.id}
              name={entity.name}
              what="Entity"
              summary={`${entity.kind === 'strong' ? '' : `${entity.kind}, `}${entity.attributes.length} attribute${entity.attributes.length === 1 ? '' : 's'}`}
              isOpen={openId === entity.id}
              onToggle={() => toggle(entity.id)}
              onRename={(name) =>
                run({ type: 'updateEntity', entityId: entity.id, name })
              }
              onDelete={() => remove({ type: 'deleteEntity', entityId: entity.id })}
            >
              <EntityEditor entity={entity} onOpenRelationship={setOpenId} />
            </Card>
          ))}
        </Section>

        <Section
          step="Step 2"
          title="Relationships"
          hint="How your entities are connected, such as Student enrolls in Course."
        >
          {model.entities.length === 0 ? (
            <p className="text-sm text-slate-500">Add an entity first.</p>
          ) : (
            <NewRelationship onAdded={setOpenId} />
          )}
          {model.relationships.map((relationship) => {
            const [a, b] = relationship.participants;
            return (
              <Card
                key={relationship.id}
                id={relationship.id}
                name={relationship.name}
                what="Relationship"
                summary={`${nameOf(a.entityId)} ${a.multiplicity} : ${b.multiplicity} ${nameOf(b.entityId)}`}
                isOpen={openId === relationship.id}
                onToggle={() => toggle(relationship.id)}
                onRename={(name) =>
                  run({
                    type: 'updateRelationship',
                    relationshipId: relationship.id,
                    name,
                  })
                }
                onDelete={() =>
                  remove({
                    type: 'deleteRelationship',
                    relationshipId: relationship.id,
                  })
                }
              >
                <RelationshipEditor relationship={relationship} />
              </Card>
            );
          })}
        </Section>

        {model.entities.length > 0 && (
          <div className="flex justify-center lg:col-span-2">
            <button
              type="button"
              onClick={onOpenCanvas}
              className="rounded-2xl bg-amber-400 px-8 py-3 font-semibold text-slate-950 transition hover:bg-amber-300"
            >
              See the ER diagram
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Section({
  step,
  title,
  hint,
  children,
}: {
  step: string;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 self-start rounded-3xl border border-slate-200 bg-white p-6">
      <div>
        <p className="text-sm font-semibold text-amber-600">{step}</p>
        <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">{hint}</p>
      </div>
      {children}
    </section>
  );
}

function Card({
  id,
  name,
  what,
  summary,
  isOpen,
  onToggle,
  onRename,
  onDelete,
  children,
}: {
  id: string;
  name: string;
  what: string;
  summary: string;
  isOpen: boolean;
  onToggle: () => void;
  onRename: (name: string) => boolean;
  onDelete: () => void;
  children: ReactNode;
}) {
  return (
    <div id={`card-${id}`} className="scroll-mt-4 rounded-2xl border border-slate-200">
      <div className="flex items-center gap-1 p-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-2 text-left transition hover:bg-slate-50"
        >
          {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
          <span className="truncate font-semibold text-slate-900">{name}</span>
          <span className="ml-auto truncate text-sm text-slate-500">{summary}</span>
        </button>
        <button
          type="button"
          aria-label={`Delete ${name}`}
          title={`Delete ${name}`}
          onClick={onDelete}
          className="rounded-xl p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 size={16} />
        </button>
      </div>
      {isOpen && (
        <div className="space-y-4 border-t border-slate-200 p-4">
          <TextField
            label={`${what} name`}
            className="w-full font-semibold"
            value={name}
            onSave={onRename}
          />
          {children}
        </div>
      )}
    </div>
  );
}

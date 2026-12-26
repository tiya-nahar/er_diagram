import { ChevronRight, Trash2 } from 'lucide-react';
import {
  identifierOf,
  toggleIdentifier,
  type AttributeKind,
  type ModelAttribute,
  type ModelEntity,
} from '../../model';
import { useDesignStore } from '../../store/designStore';
import { CheckField, QuickAdd, SelectField, TextField } from './fields';
import { NewRelationship } from './NewRelationship';
import { Spot } from './Spot';

const ATTRIBUTE_KINDS: { value: AttributeKind; label: string }[] = [
  { value: 'simple', label: 'Simple' },
  { value: 'composite', label: 'Composite (has parts)' },
  { value: 'multivalued', label: 'Multivalued (many values)' },
  { value: 'derived', label: 'Derived (calculated)' },
];

/** Used by both the form and the canvas side panel. */
export function EntityEditor({
  entity,
  onOpenRelationship,
}: {
  entity: ModelEntity;
  onOpenRelationship: (id: string) => void;
}) {
  const run = useDesignStore((state) => state.run);
  const topLevel = entity.attributes.filter((a) => a.parentId === null);

  return (
    <div className="space-y-5">
      {entity.kind === 'associative' ? (
        <p className="text-sm text-slate-500">
          Associative entity, made from a many-to-many relationship.
        </p>
      ) : (
        <Spot id={entity.id} part="weak" className="space-y-3">
          <CheckField
            checked={entity.kind === 'weak'}
            onChange={(weak) =>
              run({ type: weak ? 'markWeak' : 'unmarkWeak', entityId: entity.id })
            }
          >
            Weak entity (cannot be identified without another entity)
          </CheckField>
          {entity.kind === 'weak' && <OwnerField entity={entity} />}
        </Spot>
      )}

      <Spot id={entity.id} part="attributes" className="space-y-3">
        <h4 className="text-sm font-semibold text-slate-900">Attributes</h4>
        {topLevel.map((attribute) => (
          <AttributeRow key={attribute.id} entity={entity} attribute={attribute} />
        ))}
        <QuickAdd
          placeholder="New attribute, e.g. Email"
          button="Add"
          onAdd={(name) => run({ type: 'addAttribute', entityId: entity.id, name })}
        />
      </Spot>

      <Connections entity={entity} onOpen={onOpenRelationship} />
    </div>
  );
}

function Connections({
  entity,
  onOpen,
}: {
  entity: ModelEntity;
  onOpen: (id: string) => void;
}) {
  const model = useDesignStore((state) => state.model);
  const nameOf = (id: string) => model.entities.find((e) => e.id === id)?.name;
  const connected = model.relationships.filter((r) =>
    r.participants.some((p) => p.entityId === entity.id)
  );

  return (
    <Spot id={entity.id} part="relationships" className="space-y-3">
      <h4 className="text-sm font-semibold text-slate-900">Relationships</h4>
      {connected.map(({ id, name, participants: [a, b] }) => (
        <button
          key={id}
          type="button"
          title={`Open ${name}`}
          onClick={() => onOpen(id)}
          className="flex w-full items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-amber-400"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className="block truncate text-sm text-slate-500">
              {nameOf(a.entityId)} {a.multiplicity} : {b.multiplicity}{' '}
              {nameOf(b.entityId)}
            </span>
          </span>
          <ChevronRight size={16} className="shrink-0 text-slate-400" />
        </button>
      ))}
      {model.entities.length > 1 ? (
        <NewRelationship fromId={entity.id} />
      ) : (
        <p className="text-sm text-slate-500">
          Add another entity to connect {entity.name} with it.
        </p>
      )}
    </Spot>
  );
}

function OwnerField({ entity }: { entity: ModelEntity }) {
  const model = useDesignStore((state) => state.model);
  const run = useDesignStore((state) => state.run);

  const choices = model.relationships.flatMap((relationship) => {
    const side = relationship.participants.findIndex((p) => p.entityId === entity.id);
    const owner = model.entities.find(
      (e) => e.id === relationship.participants[side === 0 ? 1 : 0].entityId
    );
    if (side === -1 || !owner || owner.id === entity.id) return [];
    return [{ relationship, side: side as 0 | 1, owner }];
  });

  if (choices.length === 0) {
    return (
      <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Next, add a relationship between {entity.name} and the entity it depends on.
        Then you can choose its owner here.
      </p>
    );
  }

  return (
    <div className="space-y-1">
      <SelectField
        label="Owner"
        className="w-full"
        value={entity.owningRelationshipId ?? ''}
        onChange={(relationshipId) => {
          const choice = choices.find((c) => c.relationship.id === relationshipId);
          if (!choice) return;
          run(
            {
              type: 'setConstraint',
              relationshipId,
              side: choice.side === 0 ? 1 : 0,
              multiplicity: '1',
            },
            {
              type: 'setConstraint',
              relationshipId,
              side: choice.side,
              participation: 'total',
            },
            { type: 'assignOwner', entityId: entity.id, relationshipId }
          );
        }}
        options={[
          ...(entity.owningRelationshipId
            ? []
            : [{ value: '', label: 'Choose the owner…' }]),
          ...choices.map(({ relationship, owner }) => ({
            value: relationship.id,
            label: `Owned by ${owner.name} (through ${relationship.name})`,
          })),
        ]}
      />
      <p className="text-xs text-slate-500">
        Choosing an owner also sets that relationship so every {entity.name} has
        exactly one owner.
      </p>
    </div>
  );
}

/** One attribute's options; also shown alone when it is clicked on the canvas. */
export function AttributeRow({
  entity,
  attribute,
}: {
  entity: ModelEntity;
  attribute: ModelAttribute;
}) {
  const run = useDesignStore((state) => state.run);
  const remove = useDesignStore((state) => state.remove);

  const target = { entityId: entity.id, attributeId: attribute.id };
  const isKey = identifierOf(entity)?.attributeIds.includes(attribute.id) ?? false;
  const parts = entity.attributes.filter((a) => a.parentId === attribute.id);
  const canBeKey = attribute.kind === 'simple' || attribute.kind === 'composite';

  return (
    <Spot
      id={attribute.id}
      className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3"
    >
      <div className="flex gap-2">
        <TextField
          label="Attribute name"
          className="flex-1"
          value={attribute.name}
          onSave={(name) => run({ type: 'updateAttribute', ...target, name })}
        />
        <button
          type="button"
          aria-label={`Delete ${attribute.name}`}
          title={`Delete ${attribute.name}`}
          onClick={() => remove({ type: 'removeAttribute', ...target })}
          className="shrink-0 rounded-xl p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 size={16} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SelectField
          label={`Kind of ${attribute.name}`}
          className="flex-1 basis-32"
          value={attribute.kind}
          onChange={(kind) =>
            run({ type: 'updateAttribute', ...target, kind: kind as AttributeKind })
          }
          options={ATTRIBUTE_KINDS}
        />
        {attribute.kind !== 'composite' && (
          <TextField
            label={`Data type of ${attribute.name}`}
            className="flex-1 basis-28"
            placeholder="Data type, e.g. INT"
            value={attribute.dataType}
            onSave={(dataType) =>
              run({ type: 'updateAttribute', ...target, dataType })
            }
          />
        )}
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <CheckField
          checked={isKey}
          disabled={!canBeKey}
          onChange={() => run(...toggleIdentifier(entity, attribute.id))}
        >
          {entity.kind === 'weak' ? 'Partial key' : 'Primary key'}
        </CheckField>
        <CheckField
          checked={isKey || !attribute.nullable}
          disabled={isKey}
          onChange={(required) =>
            run({ type: 'updateAttribute', ...target, nullable: !required })
          }
        >
          Required
        </CheckField>
      </div>

      {attribute.kind === 'composite' && (
        <div className="space-y-2 border-l-2 border-slate-300 pl-3">
          {parts.map((part) => (
            <AttributeRow key={part.id} entity={entity} attribute={part} />
          ))}
          <QuickAdd
            placeholder={`Part of ${attribute.name}`}
            button="Add part"
            onAdd={(name) =>
              run({
                type: 'addAttribute',
                entityId: entity.id,
                name,
                parentId: attribute.id,
              })
            }
          />
        </div>
      )}
    </Spot>
  );
}

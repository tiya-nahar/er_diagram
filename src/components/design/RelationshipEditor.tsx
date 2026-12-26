import type {
  ModelRelationship,
  Multiplicity,
} from '../../model';
import { useDesignStore } from '../../store/designStore';
import { CheckField, SelectField, TextField } from './fields';
import { Spot } from './Spot';
import { relationshipTypes } from './relationshipTypes';

/** Used by both the form and the canvas side panel. */
export function RelationshipEditor({
  relationship,
}: {
  relationship: ModelRelationship;
}) {
  const entities = useDesignStore((state) => state.model.entities);
  const run = useDesignStore((state) => state.run);

  const { id: relationshipId, participants } = relationship;
  const [first, second] = participants;
  const isSelf = first.entityId === second.entityId;
  const nameOf = (side: 0 | 1) =>
    participants[side].role ||
    entities.find((e) => e.id === participants[side].entityId)?.name ||
    '';

  const type = `${first.multiplicity}:${second.multiplicity}`;

  return (
    <div className="space-y-4">
      {([0, 1] as const).map((side) => (
        <div key={side} className="flex flex-wrap gap-2">
          <SelectField
            label={side === 0 ? 'First entity' : 'Second entity'}
            className="flex-1 basis-32"
            value={participants[side].entityId}
            onChange={(entityId) =>
              run({ type: 'setParticipant', relationshipId, side, entityId })
            }
            options={entities.map((e) => ({ value: e.id, label: e.name }))}
          />
          <TextField
            label={side === 0 ? 'Role of the first entity' : 'Role of the second entity'}
            className="flex-1 basis-28"
            placeholder={isSelf ? 'Role (needed)' : 'Role (optional)'}
            value={participants[side].role}
            onSave={(role) =>
              run({ type: 'setParticipant', relationshipId, side, role })
            }
          />
        </div>
      ))}

      <SelectField
        label="Type of relationship"
        className="w-full"
        value={type}
        onChange={(value) => {
          const [a, b] = value.split(':') as [Multiplicity, Multiplicity];
          run(
            { type: 'setConstraint', relationshipId, side: 0, multiplicity: a },
            { type: 'setConstraint', relationshipId, side: 1, multiplicity: b }
          );
        }}
        options={relationshipTypes(nameOf(0), nameOf(1))}
      />

      <Spot id={relationshipId} part="mustHave" className="space-y-2">
        {([0, 1] as const).map((side) => (
          <CheckField
            key={side}
            checked={participants[side].participation === 'total'}
            onChange={(total) =>
              run({
                type: 'setConstraint',
                relationshipId,
                side,
                participation: total ? 'total' : 'partial',
              })
            }
          >
            Every {nameOf(side)} must have a {nameOf(side === 0 ? 1 : 0)}
          </CheckField>
        ))}
      </Spot>

      {type === 'N:N' && (
        <div className="rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">
          <p>
            Does this relationship need its own details, such as a date or grade?
          </p>
          <button
            type="button"
            onClick={() => run({ type: 'convertToAssociative', relationshipId })}
            className="mt-2 font-semibold text-slate-900 underline decoration-amber-400 decoration-2 underline-offset-4"
          >
            Turn it into an entity
          </button>
        </div>
      )}
    </div>
  );
}

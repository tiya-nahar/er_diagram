import { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type { Multiplicity } from '../../model';
import { useDesignStore } from '../../store/designStore';
import { QuickAdd, SelectField } from './fields';
import { relationshipTypes } from './relationshipTypes';

export function NewRelationship({
  fromId,
  onAdded,
}: {
  /** Fixes the first side, for connecting one particular entity. */
  fromId?: string;
  onAdded?: (id: string) => void;
}) {
  const entities = useDesignStore((state) => state.model.entities);
  const run = useDesignStore((state) => state.run);
  const [chosen, setChosen] = useState<[string, string]>(['', '']);
  const [roles, setRoles] = useState<[string, string]>(['', '']);
  const [type, setType] = useState('1:N');

  // Falls back to real entities when a chosen one has been deleted.
  const find = (id?: string) => entities.find((e) => e.id === id);
  const firstEntity = find(fromId) ?? find(chosen[0]) ?? entities[0];
  const secondEntity =
    find(chosen[1]) ??
    entities.find((e) => e.id !== firstEntity.id) ??
    firstEntity;
  const first = firstEntity.id;
  const second = secondEntity.id;
  const isSelf = first === second;
  const options = entities.map((e) => ({ value: e.id, label: e.name }));

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {!fromId && (
          <SelectField
            label="Connect this entity"
            className="flex-1"
            value={first}
            onChange={(id) => setChosen([id, second])}
            options={options}
          />
        )}
        <span className="text-sm text-slate-500">{fromId ? 'Connect with' : 'with'}</span>
        <SelectField
          label="To this entity"
          className="flex-1"
          value={second}
          onChange={(id) => setChosen([first, id])}
          options={options}
        />
      </div>
      {isSelf && (
        <div className="space-y-2">
          <p className="text-sm text-slate-500">
            This connects an entity to itself, so give each side a role.
          </p>
          <div className="flex gap-2">
            {([0, 1] as const).map((side) => (
              <input
                key={side}
                aria-label={side === 0 ? 'First role' : 'Second role'}
                placeholder={side === 0 ? 'e.g. manager' : 'e.g. employee'}
                value={roles[side]}
                onChange={(event) =>
                  setRoles(
                    side === 0
                      ? [event.target.value, roles[1]]
                      : [roles[0], event.target.value]
                  )
                }
                className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-amber-400"
              />
            ))}
          </div>
        </div>
      )}
      <SelectField
        label="Type of new relationship"
        className="w-full"
        value={type}
        onChange={setType}
        options={relationshipTypes(
          (isSelf && roles[0]) || firstEntity.name,
          (isSelf && roles[1]) || secondEntity.name
        )}
      />
      <QuickAdd
        placeholder="Relationship name, e.g. Enrolls"
        button={fromId ? 'Connect' : 'Add relationship'}
        onAdd={(name) => {
          const id = uuidv4();
          const [a, b] = type.split(':') as [Multiplicity, Multiplicity];
          const added = run({
            type: 'createRelationship',
            id,
            name,
            participants: [
              { entityId: first, role: isSelf ? roles[0] : '', multiplicity: a },
              { entityId: second, role: isSelf ? roles[1] : '', multiplicity: b },
            ],
          });
          if (added) {
            onAdded?.(id);
            setRoles(['', '']);
            setType('1:N');
          }
          return added;
        }}
      />
    </div>
  );
}

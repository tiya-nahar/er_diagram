import { identifierOf, isIdentifying } from './identifier';
import type { DesignModel, ModelAttribute, ModelEntity } from './types';

/** A column an entity needs in order to point at another entity. */
export interface ReferenceColumn {
  name: string;
  dataType: string;
  /** The attribute this column is a copy of. */
  attributeId: string;
}

export interface Reference {
  relationshipId: string;
  targetEntityId: string;
  /** True when the key it copies becomes part of the entity's own key. */
  identifying: boolean;
  required: boolean;
  columns: ReferenceColumn[];
}

/** Composite attributes stand for their parts. */
const leavesOf = (entity: ModelEntity, attribute: ModelAttribute): ModelAttribute[] => {
  const parts = entity.attributes.filter((a) => a.parentId === attribute.id);
  return parts.length === 0
    ? [attribute]
    : parts.flatMap((part) => leavesOf(entity, part));
};

/**
 * The foreign keys implied by one-to-one and one-to-many relationships, by
 * entity id. They are worked out from the model, never stored in it.
 *
 * Many-to-many relationships need a table of their own, so they give none. Nor
 * does a target that has no key yet, or one the user has already referenced
 * with an explicit foreign key.
 */
export const deriveReferences = (model: DesignModel): Map<string, Reference[]> => {
  const entityById = new Map(model.entities.map((e) => [e.id, e]));
  const result = new Map<string, Reference[]>();

  const targetsOf = (entity: ModelEntity) =>
    model.relationships.flatMap((relationship) => {
      const [first, second] = relationship.participants;
      if (first.multiplicity === 'N' && second.multiplicity === 'N') return [];

      // The "many" side holds the key. In a one-to-one, the side that must take
      // part does, since its column is then never empty.
      const holder =
        first.multiplicity !== second.multiplicity
          ? first.multiplicity === 'N' ? first : second
          : entityById.get(first.entityId)?.owningRelationshipId === relationship.id ||
              (first.participation === 'total' &&
                second.participation === 'partial' &&
                entityById.get(second.entityId)?.owningRelationshipId !== relationship.id)
            ? first
            : second;
      const target = holder === first ? second : first;
      return holder.entityId === entity.id ? [{ relationship, holder, target }] : [];
    });

  /** Everything that identifies an entity, including its owner's key. */
  const identityOf = (entity: ModelEntity): ReferenceColumn[] => {
    const own = (identifierOf(entity)?.attributeIds ?? [])
      .map((id) => entity.attributes.find((a) => a.id === id))
      .filter((a): a is ModelAttribute => a !== undefined)
      .flatMap((a) => leavesOf(entity, a))
      .map((a) => ({ name: a.name, dataType: a.dataType, attributeId: a.id }));
    if (entity.kind === 'strong') return own;

    const borrowed = referencesOf(entity)
      .filter((r) => r.identifying)
      .flatMap((r) => r.columns);
    if (entity.kind === 'associative') return own.length > 0 ? own : borrowed;
    return borrowed.length > 0 && own.length > 0 ? [...borrowed, ...own] : [];
  };

  const referencesOf = (entity: ModelEntity): Reference[] => {
    const known = result.get(entity.id);
    if (known) return known;

    const taken = new Set(entity.attributes.map((a) => a.name.toLowerCase()));
    const references: Reference[] = [];
    // Set early, because entities that point at each other must not loop.
    result.set(entity.id, references);

    targetsOf(entity)
      .sort(
        (a, b) =>
          Number(b.relationship.id === entity.owningRelationshipId) -
          Number(a.relationship.id === entity.owningRelationshipId)
      )
      .forEach(({ relationship, holder, target }) => {
        const targetEntity = entityById.get(target.entityId);
        if (
          !targetEntity ||
          entity.foreignKeys.some((fk) => fk.targetEntityId === targetEntity.id)
        ) {
          return;
        }

        const columns = identityOf(targetEntity).map((column) => {
          const options = [
            // "ID" alone would not say whose it is.
            ...(target.role || /^id$/i.test(column.name) ? [] : [column.name]),
            `${target.role || targetEntity.name} ${column.name}`,
            `${relationship.name} ${column.name}`,
          ];
          let name = options.find((option) => !taken.has(option.toLowerCase()));
          for (let n = 2; name === undefined; n += 1) {
            const numbered = `${options[0]} ${n}`;
            if (!taken.has(numbered.toLowerCase())) name = numbered;
          }
          taken.add(name.toLowerCase());
          return { ...column, name };
        });
        if (columns.length === 0) return;

        references.push({
          relationshipId: relationship.id,
          targetEntityId: targetEntity.id,
          identifying: isIdentifying(relationship, entity),
          required: holder.participation === 'total',
          columns,
        });
      });

    return references;
  };

  model.entities.forEach(referencesOf);
  return result;
};

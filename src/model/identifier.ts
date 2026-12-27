import type { ModelOperation } from './operations';
import type { ModelEntity, ModelKey, ModelRelationship } from './types';

/** The key that identifies an entity: partial for weak entities, else primary. */
export const identifierOf = (entity: ModelEntity): ModelKey | undefined =>
  entity.keys.find((key) => key.role === 'primary' || key.role === 'partial');

/**
 * Whether the key of the other side is part of this entity's key: always for the
 * owner of a weak entity, and for every required link of an associative entity
 * without a primary key of its own. The SQL export has the same rule.
 */
export const isIdentifying = (
  relationship: ModelRelationship,
  entity: ModelEntity
): boolean => {
  if (entity.owningRelationshipId === relationship.id) return true;
  if (entity.kind !== 'associative' || identifierOf(entity)) return false;
  const [first, second] = relationship.participants;
  return [
    [first, second],
    [second, first],
  ].some(
    ([own, other]) =>
      own.entityId === entity.id &&
      other.entityId !== entity.id &&
      own.multiplicity === 'N' &&
      own.participation === 'total' &&
      other.multiplicity === '1'
  );
};

/** The operations behind ticking or unticking an attribute's "Key" box. */
export const toggleIdentifier = (
  entity: ModelEntity,
  attributeId: string
): ModelOperation[] => {
  const entityId = entity.id;
  const current = identifierOf(entity);

  if (current) {
    const attributeIds = current.attributeIds.includes(attributeId)
      ? current.attributeIds.filter((id) => id !== attributeId)
      : [...current.attributeIds, attributeId];

    return attributeIds.length === 0
      ? [{ type: 'removeKey', entityId, keyId: current.id }]
      : [{ type: 'setKeyAttributes', entityId, keyId: current.id, attributeIds }];
  }

  const candidate = entity.keys.find(
    (key) => key.attributeIds.length === 1 && key.attributeIds[0] === attributeId
  );
  if (candidate && entity.kind !== 'weak') {
    return [{ type: 'setPrimaryKey', entityId, keyId: candidate.id }];
  }

  const operations: ModelOperation[] = candidate
    ? [{ type: 'removeKey', entityId, keyId: candidate.id }]
    : [];
  operations.push({
    type: 'defineKey',
    entityId,
    attributeIds: [attributeId],
    role: entity.kind === 'weak' ? 'partial' : 'primary',
  });
  return operations;
};

import type { DesignModel } from './types';

type Data = Record<string, unknown>;

const isData = (value: unknown): value is Data =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isOneOf = (value: unknown, options: string[]) => isText(value) && options.includes(value);
const isListOf = (value: unknown, check: (item: Data) => boolean): value is Data[] =>
  Array.isArray(value) && value.every((item) => isData(item) && check(item));
const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isText);

const isDescribed = (item: Data) =>
  isText(item.id) && isText(item.name) && isText(item.description);

/** Whether following the links from every id comes to an end. */
const endsEverywhere = (next: Map<string, string | null>) =>
  [...next.keys()].every((start) => {
    const seen = new Set<string>();
    let current: string | null = start;
    while (current !== null) {
      if (seen.has(current) || !next.has(current)) return false;
      seen.add(current);
      current = next.get(current) ?? null;
    }
    return true;
  });

const isEntity = (entity: Data) => {
  if (
    !isDescribed(entity) ||
    !isOneOf(entity.kind, ['strong', 'weak', 'associative']) ||
    !(entity.owningRelationshipId === null || isText(entity.owningRelationshipId)) ||
    !isListOf(
      entity.attributes,
      (a) =>
        isDescribed(a) &&
        isOneOf(a.kind, ['simple', 'composite', 'multivalued', 'derived']) &&
        isText(a.dataType) &&
        typeof a.nullable === 'boolean' &&
        (a.parentId === null || isText(a.parentId))
    )
  ) {
    return false;
  }
  const parents = new Map(
    entity.attributes.map((a) => [a.id as string, a.parentId as string | null])
  );
  const usesOwnAttributes = (key: Data) =>
    isText(key.id) &&
    isTextList(key.attributeIds) &&
    key.attributeIds.every((id) => parents.has(id));
  return (
    endsEverywhere(parents) &&
    isListOf(
      entity.keys,
      (key) => usesOwnAttributes(key) && isOneOf(key.role, ['primary', 'candidate', 'partial'])
    ) &&
    isListOf(
      entity.foreignKeys,
      (key) => usesOwnAttributes(key) && isText(key.targetEntityId) && isText(key.targetKeyId)
    )
  );
};

/**
 * Whether data from outside, such as a file, really is a design. The rest of the
 * app trusts a design completely, so one broken link in it could stop the app.
 */
export const isDesignModel = (value: unknown): value is DesignModel => {
  if (
    !isData(value) ||
    !isText(value.id) ||
    !isText(value.name) ||
    typeof value.version !== 'number' ||
    !isListOf(value.entities, isEntity) ||
    !isListOf(
      value.relationships,
      (r) =>
        isDescribed(r) &&
        Array.isArray(r.participants) &&
        r.participants.length === 2 &&
        isListOf(
          r.participants,
          (p) =>
            isText(p.entityId) &&
            isText(p.role) &&
            isOneOf(p.multiplicity, ['1', 'N']) &&
            isOneOf(p.participation, ['partial', 'total'])
        )
    )
  ) {
    return false;
  }

  const { entities, relationships } = value as unknown as DesignModel;
  const ids = [...entities.flatMap((e) => [e, ...e.attributes]), ...relationships].map((x) => x.id);
  const entityById = new Map(entities.map((e) => [e.id, e]));
  const ownerOf = (entityId: string, relationshipId: string) =>
    relationships
      .find((r) => r.id === relationshipId && r.participants.some((p) => p.entityId === entityId))
      ?.participants.find((p) => p.entityId !== entityId)?.entityId;

  return (
    new Set(ids).size === ids.length &&
    relationships.every((r) => r.participants.every((p) => entityById.has(p.entityId))) &&
    entities.every((e) =>
      e.foreignKeys.every((fk) =>
        entityById.get(fk.targetEntityId)?.keys.some((key) => key.id === fk.targetKeyId)
      )
    ) &&
    // An owner that cannot be found leads nowhere, which also counts as broken.
    endsEverywhere(
      new Map(
        entities.map((e) => [
          e.id,
          e.owningRelationshipId === null ? null : (ownerOf(e.id, e.owningRelationshipId) ?? ''),
        ])
      )
    )
  );
};

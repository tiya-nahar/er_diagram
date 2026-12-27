import { v4 as uuidv4 } from 'uuid';
import type {
  AttributeKind,
  DesignModel,
  KeyRole,
  ModelAttribute,
  ModelEntity,
  ModelKey,
  ModelRelationship,
  Multiplicity,
  Participant,
  ParticipationKind,
} from './types';

/**
 * Every change to a Design Model is one of these plain objects. The canvas, the
 * form, SQL import and AI suggestions all use the same list, so none of them can
 * bypass the rules. Creating operations accept an optional id, which lets a
 * batch refer to something created earlier in the same batch.
 *
 * `cascade` is the user's explicit "yes, also remove what depends on this".
 * Without it, a removal that would leave broken references is refused.
 */
export type ModelOperation =
  | { type: 'renameModel'; name: string }
  | {
      type: 'createEntity';
      id?: string;
      name: string;
      description?: string;
      weak?: boolean;
      associative?: boolean;
    }
  | { type: 'updateEntity'; entityId: string; name?: string; description?: string }
  | { type: 'deleteEntity'; entityId: string; cascade?: boolean }
  | { type: 'markWeak'; entityId: string }
  | { type: 'unmarkWeak'; entityId: string }
  | { type: 'assignOwner'; entityId: string; relationshipId: string }
  | {
      type: 'addAttribute';
      id?: string;
      entityId: string;
      name: string;
      description?: string;
      kind?: AttributeKind;
      dataType?: string;
      nullable?: boolean;
      parentId?: string;
    }
  | {
      type: 'updateAttribute';
      entityId: string;
      attributeId: string;
      name?: string;
      description?: string;
      kind?: AttributeKind;
      dataType?: string;
      nullable?: boolean;
    }
  | {
      type: 'removeAttribute';
      entityId: string;
      attributeId: string;
      cascade?: boolean;
    }
  | {
      type: 'defineKey';
      id?: string;
      entityId: string;
      attributeIds: string[];
      role: KeyRole;
    }
  | { type: 'setKeyAttributes'; entityId: string; keyId: string; attributeIds: string[] }
  | { type: 'setPrimaryKey'; entityId: string; keyId: string }
  | { type: 'removeKey'; entityId: string; keyId: string; cascade?: boolean }
  | {
      type: 'defineForeignKey';
      id?: string;
      entityId: string;
      attributeIds: string[];
      targetEntityId: string;
      targetKeyId: string;
    }
  | { type: 'removeForeignKey'; entityId: string; foreignKeyId: string }
  | {
      type: 'createRelationship';
      id?: string;
      name: string;
      description?: string;
      participants: [ParticipantInput, ParticipantInput];
    }
  | {
      type: 'updateRelationship';
      relationshipId: string;
      name?: string;
      description?: string;
    }
  | {
      type: 'setConstraint';
      relationshipId: string;
      side: 0 | 1;
      multiplicity?: Multiplicity;
      participation?: ParticipationKind;
    }
  | {
      type: 'setParticipant';
      relationshipId: string;
      side: 0 | 1;
      entityId?: string;
      role?: string;
    }
  | { type: 'deleteRelationship'; relationshipId: string; cascade?: boolean }
  | {
      type: 'convertToAssociative';
      id?: string;
      relationshipId: string;
      /** Defaults to the relationship's name. */
      name?: string;
    };

export interface ParticipantInput {
  entityId: string;
  role?: string;
  multiplicity: Multiplicity;
  participation?: ParticipationKind;
}

export type ModelErrorCode =
  | 'NOT_FOUND'
  | 'INVALID_NAME'
  | 'DUPLICATE_NAME'
  | 'DUPLICATE_ID'
  | 'IN_USE'
  | 'INVALID_KEY'
  | 'INVALID_REFERENCE'
  | 'INVALID_WEAK_ENTITY'
  | 'INVALID_ATTRIBUTE'
  | 'INVALID_RELATIONSHIP';

export type OperationResult =
  | { ok: true; model: DesignModel }
  | { ok: false; code: ModelErrorCode; message: string; failedIndex: number };

class ModelError extends Error {
  readonly code: ModelErrorCode;

  constructor(code: ModelErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

const fail = (code: ModelErrorCode, message: string): never => {
  throw new ModelError(code, message);
};

export const createDesignModel = (
  name: string,
  id: string = uuidv4()
): DesignModel => ({
  id,
  name: name.trim() || 'Untitled design',
  version: 0,
  entities: [],
  relationships: [],
});

export const applyOperation = (
  model: DesignModel,
  operation: ModelOperation
): OperationResult => applyOperations(model, [operation]);

/**
 * Applies all operations or none of them. The model passed in is never changed.
 */
export const applyOperations = (
  model: DesignModel,
  operations: ModelOperation[]
): OperationResult => {
  if (operations.length === 0) return { ok: true, model };

  const draft = structuredClone(model);
  let index = 0;

  try {
    for (; index < operations.length; index += 1) {
      mutate(draft, operations[index]);
    }
  } catch (error) {
    if (error instanceof ModelError) {
      return {
        ok: false,
        code: error.code,
        message: error.message,
        failedIndex: index,
      };
    }
    throw error;
  }

  draft.version = model.version + 1;
  return { ok: true, model: draft };
};

// --- Lookups and shared checks ---------------------------------------------

const getEntity = (model: DesignModel, id: string): ModelEntity =>
  model.entities.find((entity) => entity.id === id) ??
  fail('NOT_FOUND', 'That entity no longer exists.');

const getAttribute = (entity: ModelEntity, id: string): ModelAttribute =>
  entity.attributes.find((attribute) => attribute.id === id) ??
  fail('NOT_FOUND', `That attribute does not exist in "${entity.name}".`);

const getKey = (entity: ModelEntity, id: string): ModelKey =>
  entity.keys.find((key) => key.id === id) ??
  fail('NOT_FOUND', `That key does not exist in "${entity.name}".`);

const getRelationship = (model: DesignModel, id: string): ModelRelationship =>
  model.relationships.find((relationship) => relationship.id === id) ??
  fail('NOT_FOUND', 'That relationship no longer exists.');

const cleanName = (name: string, what: string): string =>
  name.trim() || fail('INVALID_NAME', `${what} needs a name.`);

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const uniqueEntityName = (model: DesignModel, name: string, ownId?: string) => {
  const clean = cleanName(name, 'An entity');
  if (model.entities.some((e) => e.id !== ownId && sameName(e.name, clean))) {
    fail('DUPLICATE_NAME', `An entity named "${clean}" already exists.`);
  }
  return clean;
};

const uniqueAttributeName = (
  entity: ModelEntity,
  name: string,
  ownId?: string
) => {
  const clean = cleanName(name, 'An attribute');
  if (entity.attributes.some((a) => a.id !== ownId && sameName(a.name, clean))) {
    fail('DUPLICATE_NAME', `"${entity.name}" already has an attribute named "${clean}".`);
  }
  return clean;
};

const claimId = (model: DesignModel, requested?: string): string => {
  if (requested === undefined) return uuidv4();

  const taken =
    model.relationships.some((r) => r.id === requested) ||
    model.entities.some(
      (e) =>
        e.id === requested ||
        [...e.attributes, ...e.keys, ...e.foreignKeys].some(
          (item) => item.id === requested
        )
    );

  return taken || requested === ''
    ? fail('DUPLICATE_ID', `The id "${requested}" cannot be used.`)
    : requested;
};

const checkKeyAttributes = (
  entity: ModelEntity,
  attributeIds: string[],
  ownKeyId?: string
) => {
  checkMembers(entity, attributeIds, 'A key');

  const duplicate = entity.keys.some(
    (key) =>
      key.id !== ownKeyId &&
      key.attributeIds.length === attributeIds.length &&
      key.attributeIds.every((id) => attributeIds.includes(id))
  );
  if (duplicate) {
    fail('INVALID_KEY', `"${entity.name}" already has a key with these attributes.`);
  }
};

const checkMembers = (
  entity: ModelEntity,
  attributeIds: string[],
  what: string
) => {
  if (attributeIds.length === 0) {
    fail('INVALID_KEY', `${what} needs at least one attribute.`);
  }
  if (new Set(attributeIds).size !== attributeIds.length) {
    fail('INVALID_KEY', `${what} cannot use the same attribute twice.`);
  }
  attributeIds.forEach((id) => {
    const attribute = getAttribute(entity, id);
    if (!canBeKeyMember(attribute.kind)) {
      fail(
        'INVALID_KEY',
        `"${attribute.name}" is ${attribute.kind}, so it cannot be part of a key.`
      );
    }
  });
};

const canBeKeyMember = (kind: AttributeKind) =>
  kind === 'simple' || kind === 'composite';

const isKeyReferenced = (model: DesignModel, keyId: string) =>
  model.entities.some((e) => e.foreignKeys.some((fk) => fk.targetKeyId === keyId));

/** Removes keys and every foreign key that points at them. */
const dropKeys = (model: DesignModel, entity: ModelEntity, keyIds: string[]) => {
  entity.keys = entity.keys.filter((key) => !keyIds.includes(key.id));
  model.entities.forEach((e) => {
    e.foreignKeys = e.foreignKeys.filter((fk) => !keyIds.includes(fk.targetKeyId));
  });
};

const dropRelationships = (model: DesignModel, ids: string[]) => {
  model.relationships = model.relationships.filter((r) => !ids.includes(r.id));
  model.entities.forEach((entity) => {
    if (entity.owningRelationshipId && ids.includes(entity.owningRelationshipId)) {
      entity.owningRelationshipId = null;
    }
  });
};

/** The entity on the other side of a weak entity's owning relationship. */
const ownerIdOf = (model: DesignModel, entity: ModelEntity): string | null => {
  const relationship = model.relationships.find(
    (r) => r.id === entity.owningRelationshipId
  );
  return (
    relationship?.participants.find((p) => p.entityId !== entity.id)?.entityId ?? null
  );
};

const checkOwnership = (
  model: DesignModel,
  weak: ModelEntity,
  relationship: ModelRelationship
) => {
  const own = relationship.participants.find((p) => p.entityId === weak.id);
  const owner = relationship.participants.find((p) => p.entityId !== weak.id);

  if (!own || !owner) {
    return fail(
      'INVALID_WEAK_ENTITY',
      `"${relationship.name}" does not connect "${weak.name}" to another entity.`
    );
  }
  if (owner.multiplicity !== '1') {
    fail(
      'INVALID_WEAK_ENTITY',
      `"${weak.name}" must belong to exactly one owner, so the owner side of "${relationship.name}" must be 1.`
    );
  }
  if (own.participation !== 'total') {
    fail(
      'INVALID_WEAK_ENTITY',
      `"${weak.name}" cannot exist without its owner, so its participation in "${relationship.name}" must be total.`
    );
  }

  const visited = new Set([weak.id]);
  let current: string | null = owner.entityId;
  while (current) {
    if (visited.has(current)) {
      fail('INVALID_WEAK_ENTITY', 'Weak entities cannot own each other in a circle.');
    }
    visited.add(current);
    current = ownerIdOf(model, getEntity(model, current));
  }
};

const toParticipant = (input: ParticipantInput): Participant => ({
  entityId: input.entityId,
  role: input.role?.trim() ?? '',
  multiplicity: input.multiplicity,
  participation: input.participation ?? 'partial',
});

const checkParticipants = (model: DesignModel, [first, second]: Participant[]) => {
  const entity = getEntity(model, first.entityId);
  getEntity(model, second.entityId);

  if (
    first.entityId === second.entityId &&
    (!first.role || !second.role || sameName(first.role, second.role))
  ) {
    fail(
      'INVALID_RELATIONSHIP',
      `"${entity.name}" is related to itself, so each side needs its own role, such as "manager" and "employee".`
    );
  }
};

const newEntity = (
  id: string,
  name: string,
  kind: ModelEntity['kind'],
  description = ''
): ModelEntity => ({
  id,
  name,
  description,
  kind,
  attributes: [],
  keys: [],
  foreignKeys: [],
  owningRelationshipId: null,
});

// --- The operations --------------------------------------------------------

/** Changes `model` in place. Only ever called on a private copy. */
const mutate = (model: DesignModel, op: ModelOperation): void => {
  switch (op.type) {
    case 'renameModel':
      model.name = cleanName(op.name, 'A design');
      return;

    case 'createEntity':
      if (op.weak && op.associative) {
        fail('INVALID_WEAK_ENTITY', 'An entity cannot be both weak and associative.');
      }
      model.entities.push(
        newEntity(
          claimId(model, op.id),
          uniqueEntityName(model, op.name),
          op.weak ? 'weak' : op.associative ? 'associative' : 'strong',
          op.description
        )
      );
      return;

    case 'updateEntity': {
      const entity = getEntity(model, op.entityId);
      if (op.name !== undefined) {
        entity.name = uniqueEntityName(model, op.name, entity.id);
      }
      if (op.description !== undefined) entity.description = op.description;
      return;
    }

    case 'deleteEntity': {
      const entity = getEntity(model, op.entityId);
      const relationships = model.relationships.filter((r) =>
        r.participants.some((p) => p.entityId === entity.id)
      );
      const referencedBy = model.entities.filter(
        (e) =>
          e.id !== entity.id &&
          e.foreignKeys.some((fk) => fk.targetEntityId === entity.id)
      );

      if (!op.cascade && (relationships.length > 0 || referencedBy.length > 0)) {
        const users = [...relationships, ...referencedBy].map((x) => `"${x.name}"`);
        fail('IN_USE', `"${entity.name}" is still used by ${users.join(', ')}.`);
      }

      dropRelationships(model, relationships.map((r) => r.id));
      dropKeys(model, entity, entity.keys.map((key) => key.id));
      model.entities = model.entities.filter((e) => e.id !== entity.id);
      return;
    }

    case 'markWeak': {
      const entity = getEntity(model, op.entityId);
      if (entity.kind !== 'strong') {
        fail('INVALID_WEAK_ENTITY', `"${entity.name}" is already ${entity.kind}.`);
      }
      const primary = entity.keys.find((key) => key.role === 'primary');
      if (primary && isKeyReferenced(model, primary.id)) {
        fail(
          'IN_USE',
          `The primary key of "${entity.name}" is used by a foreign key. Remove that first.`
        );
      }
      // The same attributes now identify it only together with its owner.
      if (primary) primary.role = 'partial';
      entity.kind = 'weak';
      return;
    }

    case 'unmarkWeak': {
      const entity = getEntity(model, op.entityId);
      if (entity.kind !== 'weak') {
        fail('INVALID_WEAK_ENTITY', `"${entity.name}" is not a weak entity.`);
      }
      // Not promoted to primary: whether it identifies alone is the user's call.
      entity.keys.forEach((key) => {
        if (key.role === 'partial') key.role = 'candidate';
      });
      entity.kind = 'strong';
      entity.owningRelationshipId = null;
      return;
    }

    case 'assignOwner': {
      const entity = getEntity(model, op.entityId);
      const relationship = getRelationship(model, op.relationshipId);
      if (entity.kind !== 'weak') {
        fail('INVALID_WEAK_ENTITY', `Mark "${entity.name}" as weak before giving it an owner.`);
      }
      checkOwnership(model, entity, relationship);
      entity.owningRelationshipId = relationship.id;
      return;
    }

    case 'addAttribute': {
      const entity = getEntity(model, op.entityId);
      if (op.parentId !== undefined) {
        const parent = getAttribute(entity, op.parentId);
        if (parent.kind !== 'composite') {
          fail('INVALID_ATTRIBUTE', `Only a composite attribute can have parts, and "${parent.name}" is ${parent.kind}.`);
        }
      }
      entity.attributes.push({
        id: claimId(model, op.id),
        name: uniqueAttributeName(entity, op.name),
        description: op.description ?? '',
        kind: op.kind ?? 'simple',
        dataType: op.dataType?.trim() ?? '',
        nullable: op.nullable ?? true,
        parentId: op.parentId ?? null,
      });
      return;
    }

    case 'updateAttribute': {
      const entity = getEntity(model, op.entityId);
      const attribute = getAttribute(entity, op.attributeId);

      if (op.name !== undefined) {
        attribute.name = uniqueAttributeName(entity, op.name, attribute.id);
      }
      if (op.kind !== undefined && op.kind !== attribute.kind) {
        const isMember = [...entity.keys, ...entity.foreignKeys].some((key) =>
          key.attributeIds.includes(attribute.id)
        );
        if (isMember && !canBeKeyMember(op.kind)) {
          fail('INVALID_ATTRIBUTE', `"${attribute.name}" is part of a key, so it cannot be ${op.kind}.`);
        }
        if (entity.attributes.some((a) => a.parentId === attribute.id)) {
          fail('INVALID_ATTRIBUTE', `"${attribute.name}" has parts, so it must stay composite.`);
        }
        attribute.kind = op.kind;
      }
      if (op.description !== undefined) attribute.description = op.description;
      if (op.dataType !== undefined) attribute.dataType = op.dataType.trim();
      if (op.nullable !== undefined) attribute.nullable = op.nullable;
      return;
    }

    case 'removeAttribute': {
      const entity = getEntity(model, op.entityId);
      const attribute = getAttribute(entity, op.attributeId);

      // A Set grows while it is being iterated, so this walks nested parts too.
      const removed = new Set([attribute.id]);
      for (const id of removed) {
        entity.attributes
          .filter((a) => a.parentId === id)
          .forEach((a) => removed.add(a.id));
      }

      const uses = (item: { attributeIds: string[] }) =>
        item.attributeIds.some((id) => removed.has(id));
      const keys = entity.keys.filter(uses);

      if (
        !op.cascade &&
        (removed.size > 1 || keys.length > 0 || entity.foreignKeys.some(uses))
      ) {
        fail('IN_USE', `"${attribute.name}" has parts or is used in a key of "${entity.name}".`);
      }

      dropKeys(model, entity, keys.map((key) => key.id));
      entity.foreignKeys = entity.foreignKeys.filter((fk) => !uses(fk));
      entity.attributes = entity.attributes.filter((a) => !removed.has(a.id));
      return;
    }

    case 'defineKey': {
      const entity = getEntity(model, op.entityId);
      checkKeyAttributes(entity, op.attributeIds);

      if (op.role === 'primary' && entity.kind === 'weak') {
        fail('INVALID_KEY', `"${entity.name}" is weak, so it needs a partial key, not a primary key.`);
      }
      if (op.role === 'partial' && entity.kind !== 'weak') {
        fail('INVALID_KEY', `Only weak entities have a partial key, and "${entity.name}" is not weak.`);
      }
      if (
        op.role !== 'candidate' &&
        entity.keys.some((key) => key.role === op.role)
      ) {
        fail('INVALID_KEY', `"${entity.name}" already has a ${op.role} key.`);
      }

      entity.keys.push({
        id: claimId(model, op.id),
        role: op.role,
        attributeIds: [...op.attributeIds],
      });
      return;
    }

    case 'setKeyAttributes': {
      const entity = getEntity(model, op.entityId);
      const key = getKey(entity, op.keyId);
      checkKeyAttributes(entity, op.attributeIds, key.id);
      if (isKeyReferenced(model, key.id)) {
        fail('IN_USE', `A foreign key uses this key of "${entity.name}". Remove that first.`);
      }
      key.attributeIds = [...op.attributeIds];
      return;
    }

    case 'setPrimaryKey': {
      const entity = getEntity(model, op.entityId);
      const key = getKey(entity, op.keyId);
      if (entity.kind === 'weak') {
        fail('INVALID_KEY', `"${entity.name}" is weak, so it cannot have a primary key.`);
      }
      entity.keys.forEach((other) => {
        if (other.role === 'primary') other.role = 'candidate';
      });
      key.role = 'primary';
      return;
    }

    case 'removeKey': {
      const entity = getEntity(model, op.entityId);
      const key = getKey(entity, op.keyId);
      if (!op.cascade && isKeyReferenced(model, key.id)) {
        fail('IN_USE', `A foreign key uses this key of "${entity.name}".`);
      }
      dropKeys(model, entity, [key.id]);
      return;
    }

    case 'defineForeignKey': {
      const entity = getEntity(model, op.entityId);
      const target = getEntity(model, op.targetEntityId);
      const targetKey = getKey(target, op.targetKeyId);
      checkMembers(entity, op.attributeIds, 'A foreign key');

      if (targetKey.role === 'partial') {
        fail('INVALID_REFERENCE', `A partial key does not identify "${target.name}" by itself, so it cannot be referenced.`);
      }
      if (targetKey.attributeIds.length !== op.attributeIds.length) {
        fail(
          'INVALID_REFERENCE',
          `The key of "${target.name}" has ${targetKey.attributeIds.length} attribute(s), but ${op.attributeIds.length} were given.`
        );
      }
      if (
        target.id === entity.id &&
        targetKey.attributeIds.some((id, i) => id === op.attributeIds[i])
      ) {
        fail('INVALID_REFERENCE', 'An attribute cannot reference itself.');
      }

      entity.foreignKeys.push({
        id: claimId(model, op.id),
        attributeIds: [...op.attributeIds],
        targetEntityId: target.id,
        targetKeyId: targetKey.id,
      });
      return;
    }

    case 'removeForeignKey': {
      const entity = getEntity(model, op.entityId);
      if (!entity.foreignKeys.some((fk) => fk.id === op.foreignKeyId)) {
        fail('NOT_FOUND', `That foreign key does not exist in "${entity.name}".`);
      }
      entity.foreignKeys = entity.foreignKeys.filter((fk) => fk.id !== op.foreignKeyId);
      return;
    }

    case 'createRelationship': {
      const participants: [Participant, Participant] = [
        toParticipant(op.participants[0]),
        toParticipant(op.participants[1]),
      ];
      checkParticipants(model, participants);

      model.relationships.push({
        id: claimId(model, op.id),
        name: cleanName(op.name, 'A relationship'),
        description: op.description ?? '',
        participants,
      });
      return;
    }

    case 'updateRelationship': {
      const relationship = getRelationship(model, op.relationshipId);
      if (op.name !== undefined) {
        relationship.name = cleanName(op.name, 'A relationship');
      }
      if (op.description !== undefined) relationship.description = op.description;
      return;
    }

    case 'setConstraint': {
      const relationship = getRelationship(model, op.relationshipId);
      const participant = relationship.participants[op.side];
      if (op.multiplicity !== undefined) participant.multiplicity = op.multiplicity;
      if (op.participation !== undefined) participant.participation = op.participation;

      model.entities
        .filter((e) => e.owningRelationshipId === relationship.id)
        .forEach((weak) => checkOwnership(model, weak, relationship));
      return;
    }

    case 'setParticipant': {
      const relationship = getRelationship(model, op.relationshipId);
      const participant = relationship.participants[op.side];
      if (op.entityId !== undefined && op.entityId !== participant.entityId) {
        const owned = model.entities.find(
          (e) => e.owningRelationshipId === relationship.id
        );
        if (owned) {
          fail('IN_USE', `"${relationship.name}" identifies the weak entity "${owned.name}", so its entities cannot be changed.`);
        }
        participant.entityId = op.entityId;
      }
      if (op.role !== undefined) participant.role = op.role.trim();
      checkParticipants(model, relationship.participants);
      return;
    }

    case 'deleteRelationship': {
      const relationship = getRelationship(model, op.relationshipId);
      const owned = model.entities.find(
        (e) => e.owningRelationshipId === relationship.id
      );
      if (owned && !op.cascade) {
        fail('IN_USE', `"${relationship.name}" identifies the weak entity "${owned.name}".`);
      }
      dropRelationships(model, [relationship.id]);
      return;
    }

    case 'convertToAssociative': {
      const relationship = getRelationship(model, op.relationshipId);
      if (relationship.participants.some((p) => p.multiplicity !== 'N')) {
        fail('INVALID_RELATIONSHIP', `Only a many-to-many relationship can become an entity, and "${relationship.name}" is not one.`);
      }

      const entity = newEntity(
        claimId(model, op.id),
        uniqueEntityName(model, op.name ?? relationship.name),
        'associative',
        relationship.description
      );
      model.entities.push(entity);
      dropRelationships(model, [relationship.id]);

      // Each associative row belongs to exactly one instance on each side.
      relationship.participants.forEach((source) => {
        const label = source.role || getEntity(model, source.entityId).name;
        model.relationships.push({
          id: uuidv4(),
          name: `${relationship.name} (${label})`,
          description: '',
          participants: [
            { ...source, multiplicity: '1' },
            {
              entityId: entity.id,
              role: '',
              multiplicity: 'N',
              participation: 'total',
            },
          ],
        });
      });
      return;
    }

    default: {
      const unknown: never = op;
      throw new Error(`Unknown operation: ${JSON.stringify(unknown)}`);
    }
  }
};

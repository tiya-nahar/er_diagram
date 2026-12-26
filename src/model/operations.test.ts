import { describe, expect, it } from 'vitest';
import {
  applyOperation,
  applyOperations,
  createDesignModel,
  toggleIdentifier,
  type DesignModel,
  type ModelErrorCode,
  type ModelOperation,
} from './index';

const run = (model: DesignModel, ...operations: ModelOperation[]): DesignModel => {
  const result = applyOperations(model, operations);
  if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
  return result.model;
};

const expectError = (
  model: DesignModel,
  operation: ModelOperation,
  code: ModelErrorCode
) => {
  const before = structuredClone(model);
  expect(applyOperation(model, operation)).toMatchObject({ ok: false, code });
  expect(model).toEqual(before);
};

const entity = (model: DesignModel, id: string) => {
  const found = model.entities.find((e) => e.id === id);
  if (!found) throw new Error(`No entity ${id}`);
  return found;
};

/** Student and Course, both with primary keys, joined many-to-many. */
const college = () =>
  run(
    createDesignModel('College', 'm'),
    { type: 'createEntity', id: 'student', name: 'Student' },
    { type: 'addAttribute', id: 'sid', entityId: 'student', name: 'Student ID' },
    { type: 'addAttribute', id: 'email', entityId: 'student', name: 'Email' },
    { type: 'defineKey', id: 'student-pk', entityId: 'student', attributeIds: ['sid'], role: 'primary' },
    { type: 'createEntity', id: 'course', name: 'Course' },
    { type: 'addAttribute', id: 'cid', entityId: 'course', name: 'Course ID' },
    { type: 'defineKey', id: 'course-pk', entityId: 'course', attributeIds: ['cid'], role: 'primary' },
    {
      type: 'createRelationship',
      id: 'enrolls',
      name: 'Enrolls',
      participants: [
        { entityId: 'student', multiplicity: 'N', participation: 'total' },
        { entityId: 'course', multiplicity: 'N' },
      ],
    }
  );

/** Order owns the weak entity Item through "contains". */
const shop = () =>
  run(
    createDesignModel('Shop', 'm'),
    { type: 'createEntity', id: 'order', name: 'Order' },
    { type: 'createEntity', id: 'item', name: 'Item', weak: true },
    { type: 'addAttribute', id: 'line', entityId: 'item', name: 'Line No' },
    { type: 'defineKey', id: 'item-key', entityId: 'item', attributeIds: ['line'], role: 'partial' },
    {
      type: 'createRelationship',
      id: 'contains',
      name: 'Contains',
      participants: [
        { entityId: 'order', multiplicity: '1' },
        { entityId: 'item', multiplicity: 'N', participation: 'total' },
      ],
    },
    { type: 'assignOwner', entityId: 'item', relationshipId: 'contains' }
  );

describe('applying operations', () => {
  it('leaves the original untouched and raises the version', () => {
    const before = createDesignModel('Demo');
    const after = run(before, { type: 'createEntity', name: 'Student' });
    expect(before.entities).toHaveLength(0);
    expect(after.version).toBe(before.version + 1);
  });

  it('applies a batch completely or not at all', () => {
    const model = createDesignModel('Demo');
    const result = applyOperations(model, [
      { type: 'createEntity', name: 'Student' },
      { type: 'createEntity', name: 'student' },
    ]);
    expect(result).toMatchObject({ ok: false, code: 'DUPLICATE_NAME', failedIndex: 1 });
    expect(model.entities).toHaveLength(0);
  });

  it('gives the same result for the same operations', () => {
    expect(college()).toEqual(college());
  });

  it('refuses an id that is already used', () => {
    expectError(college(), { type: 'createEntity', id: 'sid', name: 'X' }, 'DUPLICATE_ID');
  });
});

describe('entities', () => {
  it('requires a unique, non-empty name (BR-001)', () => {
    expectError(college(), { type: 'createEntity', name: ' STUDENT ' }, 'DUPLICATE_NAME');
    expectError(college(), { type: 'createEntity', name: '  ' }, 'INVALID_NAME');
    expectError(college(), { type: 'updateEntity', entityId: 'course', name: 'Student' }, 'DUPLICATE_NAME');
  });

  it('can change the letter case of its own name', () => {
    const model = run(college(), { type: 'updateEntity', entityId: 'student', name: 'STUDENT' });
    expect(entity(model, 'student').name).toBe('STUDENT');
  });

  it('is deleted with its dependents only when confirmed', () => {
    const model = run(
      college(),
      { type: 'addAttribute', id: 'ref', entityId: 'course', name: 'Leader ID' },
      { type: 'defineForeignKey', entityId: 'course', attributeIds: ['ref'], targetEntityId: 'student', targetKeyId: 'student-pk' }
    );
    expectError(model, { type: 'deleteEntity', entityId: 'student' }, 'IN_USE');

    const after = run(model, { type: 'deleteEntity', entityId: 'student', cascade: true });
    expect(after.entities.map((e) => e.id)).toEqual(['course']);
    expect(after.relationships).toHaveLength(0);
    expect(entity(after, 'course').foreignKeys).toHaveLength(0);
  });
});

describe('attributes', () => {
  it('has a unique name within its entity only', () => {
    expectError(college(), { type: 'addAttribute', entityId: 'student', name: 'email' }, 'DUPLICATE_NAME');
    const model = run(college(), { type: 'addAttribute', entityId: 'course', name: 'Email' });
    expect(entity(model, 'course').attributes).toHaveLength(2);
  });

  it('allows parts only under a composite attribute', () => {
    expectError(college(), { type: 'addAttribute', entityId: 'student', name: 'X', parentId: 'email' }, 'INVALID_ATTRIBUTE');
  });

  it('removes nested parts together when confirmed', () => {
    const model = run(
      college(),
      { type: 'addAttribute', id: 'addr', entityId: 'student', name: 'Address', kind: 'composite' },
      { type: 'addAttribute', id: 'street', entityId: 'student', name: 'Street', kind: 'composite', parentId: 'addr' },
      { type: 'addAttribute', id: 'house', entityId: 'student', name: 'House No', parentId: 'street' }
    );
    expectError(model, { type: 'updateAttribute', entityId: 'student', attributeId: 'addr', kind: 'simple' }, 'INVALID_ATTRIBUTE');
    expectError(model, { type: 'removeAttribute', entityId: 'student', attributeId: 'addr' }, 'IN_USE');

    const after = run(model, { type: 'removeAttribute', entityId: 'student', attributeId: 'addr', cascade: true });
    expect(entity(after, 'student').attributes.map((a) => a.id)).toEqual(['sid', 'email']);
  });

  it('protects attributes used in a key', () => {
    expectError(college(), { type: 'removeAttribute', entityId: 'student', attributeId: 'sid' }, 'IN_USE');
    expectError(college(), { type: 'updateAttribute', entityId: 'student', attributeId: 'sid', kind: 'derived' }, 'INVALID_ATTRIBUTE');

    const after = run(college(), { type: 'removeAttribute', entityId: 'student', attributeId: 'sid', cascade: true });
    expect(entity(after, 'student').keys).toHaveLength(0);
  });
});

describe('keys', () => {
  it('keeps one primary key and turns the old one into a candidate', () => {
    const model = run(college(), {
      type: 'defineKey', id: 'email-key', entityId: 'student', attributeIds: ['email'], role: 'candidate',
    });
    const after = run(model, { type: 'setPrimaryKey', entityId: 'student', keyId: 'email-key' });
    expect(entity(after, 'student').keys.map((k) => [k.id, k.role])).toEqual([
      ['student-pk', 'candidate'],
      ['email-key', 'primary'],
    ]);
    expectError(college(), { type: 'defineKey', entityId: 'student', attributeIds: ['email'], role: 'primary' }, 'INVALID_KEY');
  });

  it('supports composite keys and refuses invalid members', () => {
    const composite: ModelOperation = {
      type: 'defineKey', entityId: 'student', attributeIds: ['sid', 'email'], role: 'candidate',
    };
    const model = run(college(), composite);
    expectError(model, { ...composite, attributeIds: ['email', 'sid'] }, 'INVALID_KEY');
    expectError(model, { ...composite, attributeIds: [] }, 'INVALID_KEY');
    expectError(model, { ...composite, attributeIds: ['email', 'email'] }, 'INVALID_KEY');
    expectError(model, { ...composite, attributeIds: ['cid'] }, 'NOT_FOUND');
  });

  it('checks foreign keys against the key they reference', () => {
    const model = run(college(), {
      type: 'addAttribute', id: 'ref', entityId: 'course', name: 'Leader ID',
    });
    const fk: ModelOperation = {
      type: 'defineForeignKey', id: 'fk', entityId: 'course', attributeIds: ['ref'],
      targetEntityId: 'student', targetKeyId: 'student-pk',
    };
    expectError(model, { ...fk, attributeIds: ['ref', 'cid'] }, 'INVALID_REFERENCE');
    expectError(model, { ...fk, targetKeyId: 'course-pk' }, 'NOT_FOUND');

    const linked = run(model, fk);
    expectError(linked, { type: 'removeKey', entityId: 'student', keyId: 'student-pk' }, 'IN_USE');
    expectError(linked, { type: 'setKeyAttributes', entityId: 'student', keyId: 'student-pk', attributeIds: ['email'] }, 'IN_USE');
    expectError(linked, { type: 'markWeak', entityId: 'student' }, 'IN_USE');

    const after = run(linked, { type: 'removeKey', entityId: 'student', keyId: 'student-pk', cascade: true });
    expect(entity(after, 'course').foreignKeys).toHaveLength(0);
  });
});

describe('ticking attributes as the identifier', () => {
  const toggle = (model: DesignModel, id: string, attributeId: string) =>
    run(model, ...toggleIdentifier(entity(model, id), attributeId));

  it('builds up and removes the key', () => {
    let model = toggle(college(), 'student', 'email');
    expect(entity(model, 'student').keys[0].attributeIds).toEqual(['sid', 'email']);
    model = toggle(toggle(model, 'student', 'email'), 'student', 'sid');
    expect(entity(model, 'student').keys).toHaveLength(0);
    model = toggle(model, 'student', 'email');
    expect(entity(model, 'student').keys[0].role).toBe('primary');
  });

  it('reuses a matching candidate key', () => {
    const weak = run(college(), { type: 'markWeak', entityId: 'student' });
    const strong = run(weak, { type: 'unmarkWeak', entityId: 'student' });
    expect(entity(toggle(strong, 'student', 'sid'), 'student').keys.map((k) => k.role)).toEqual(['primary']);

    const weakAgain = run(strong, { type: 'markWeak', entityId: 'student' });
    expect(entity(toggle(weakAgain, 'student', 'sid'), 'student').keys.map((k) => k.role)).toEqual(['partial']);
  });
});

describe('weak entities', () => {
  it('uses a partial key, never a primary key', () => {
    expectError(shop(), { type: 'setPrimaryKey', entityId: 'item', keyId: 'item-key' }, 'INVALID_KEY');
    expectError(college(), { type: 'defineKey', entityId: 'student', attributeIds: ['email'], role: 'partial' }, 'INVALID_KEY');
  });

  it('switches key roles when marked and unmarked', () => {
    const weak = run(college(), { type: 'markWeak', entityId: 'student' });
    expect(entity(weak, 'student').keys[0].role).toBe('partial');
    const strong = run(weak, { type: 'unmarkWeak', entityId: 'student' });
    expect(entity(strong, 'student').keys[0].role).toBe('candidate');
  });

  it('keeps its owning relationship valid', () => {
    expect(entity(shop(), 'item').owningRelationshipId).toBe('contains');
    expectError(shop(), { type: 'setConstraint', relationshipId: 'contains', side: 0, multiplicity: 'N' }, 'INVALID_WEAK_ENTITY');
    expectError(shop(), { type: 'setConstraint', relationshipId: 'contains', side: 1, participation: 'partial' }, 'INVALID_WEAK_ENTITY');
    expectError(shop(), { type: 'deleteRelationship', relationshipId: 'contains' }, 'IN_USE');

    const after = run(shop(), { type: 'deleteEntity', entityId: 'order', cascade: true });
    expect(entity(after, 'item').owningRelationshipId).toBeNull();
  });

  it('cannot own its own owner', () => {
    const model = run(
      shop(),
      { type: 'markWeak', entityId: 'order' },
      {
        type: 'createRelationship', id: 'back', name: 'Back',
        participants: [
          { entityId: 'item', multiplicity: '1' },
          { entityId: 'order', multiplicity: 'N', participation: 'total' },
        ],
      }
    );
    expectError(model, { type: 'assignOwner', entityId: 'order', relationshipId: 'back' }, 'INVALID_WEAK_ENTITY');
  });
});

describe('relationships', () => {
  it('needs different roles when an entity is related to itself', () => {
    const op = (a: string, b: string): ModelOperation => ({
      type: 'createRelationship',
      name: 'Mentors',
      participants: [
        { entityId: 'student', role: a, multiplicity: '1' },
        { entityId: 'student', role: b, multiplicity: 'N' },
      ],
    });
    expectError(college(), op('', ''), 'INVALID_RELATIONSHIP');
    expectError(college(), op('mentor', 'Mentor'), 'INVALID_RELATIONSHIP');
    expect(run(college(), op('mentor', 'junior')).relationships).toHaveLength(2);
  });

  it('can change its entities, unless it identifies a weak entity', () => {
    const base = run(college(), { type: 'createEntity', id: 'club', name: 'Club' });
    const model = run(base, { type: 'setParticipant', relationshipId: 'enrolls', side: 1, entityId: 'club' });
    expect(model.relationships[0].participants[1].entityId).toBe('club');
    expectError(base, { type: 'setParticipant', relationshipId: 'enrolls', side: 1, entityId: 'student' }, 'INVALID_RELATIONSHIP');
    expectError(shop(), { type: 'setParticipant', relationshipId: 'contains', side: 1, entityId: 'order' }, 'IN_USE');
  });

  it('turns many-to-many into an associative entity', () => {
    const model = run(college(), {
      type: 'convertToAssociative', id: 'enrollment', relationshipId: 'enrolls', name: 'Enrollment',
    });
    expect(entity(model, 'enrollment').kind).toBe('associative');
    expect(model.relationships.map((r) => r.participants)).toEqual([
      [
        { entityId: 'student', role: '', multiplicity: '1', participation: 'total' },
        { entityId: 'enrollment', role: '', multiplicity: 'N', participation: 'total' },
      ],
      [
        { entityId: 'course', role: '', multiplicity: '1', participation: 'partial' },
        { entityId: 'enrollment', role: '', multiplicity: 'N', participation: 'total' },
      ],
    ]);
    expectError(shop(), { type: 'convertToAssociative', relationshipId: 'contains' }, 'INVALID_RELATIONSHIP');
  });
});

import { describe, expect, it } from 'vitest';
import {
  applyOperations,
  createDesignModel,
  validateModel,
  type ModelOperation,
  type ParticipationKind,
} from '.';
import { exampleOperations } from './example';

const build = (operations: ModelOperation[]) => {
  const result = applyOperations(createDesignModel('Test', 'm'), operations);
  if (!result.ok) throw new Error(result.message);
  return result.model;
};
const check = (...operations: ModelOperation[]) =>
  validateModel(build(operations)).map((issue) => issue.id);

const table = (id: string, name = id): ModelOperation[] => [
  { type: 'createEntity', id, name },
  { type: 'addAttribute', id: `${id}-id`, entityId: id, name: `${name} ID` },
  { type: 'defineKey', entityId: id, attributeIds: [`${id}-id`], role: 'primary' },
];
/** One `a` has many `b`. */
const oneToMany = (
  id: string,
  a: string,
  b: string,
  everyB: ParticipationKind = 'partial'
): ModelOperation => ({
  type: 'createRelationship',
  id,
  name: id,
  participants: [
    { entityId: a, role: 'parent', multiplicity: '1' },
    { entityId: b, role: 'child', multiplicity: 'N', participation: everyB },
  ],
});

describe('validateModel', () => {
  it('finds nothing wrong with an empty design or the example', () => {
    expect(check()).toEqual([]);
    expect(check(...exampleOperations)).toEqual([]);
  });

  it('reports an entity without attributes or a key, most serious first', () => {
    expect(check({ type: 'createEntity', id: 'a', name: 'Student' })).toEqual([
      'VR-001:a',
      'VR-009:a',
    ]);
  });

  it('asks for a choice when there are several candidate keys', () => {
    const candidates: ModelOperation[] = [
      { type: 'createEntity', id: 'a', name: 'Student' },
      { type: 'addAttribute', id: 'x', entityId: 'a', name: 'Email' },
      { type: 'addAttribute', id: 'y', entityId: 'a', name: 'Roll No' },
      { type: 'defineKey', entityId: 'a', attributeIds: ['x'], role: 'candidate' },
      { type: 'defineKey', id: 'k', entityId: 'a', attributeIds: ['y'], role: 'candidate' },
    ];
    expect(check(...candidates)).toEqual(['VR-001:a', 'VR-010:a']);
    expect(check(...candidates, { type: 'setPrimaryKey', entityId: 'a', keyId: 'k' })).toEqual([]);
  });

  it('reports names that differ only in spacing', () => {
    expect(
      check(...table('a', 'Order Item'), ...table('b', 'order_item'), oneToMany('r', 'a', 'b'))
    ).toEqual(['VR-002:b']);
  });

  it('reports unconnected entities, unless there is only one', () => {
    expect(check(...table('a'))).toEqual([]);
    expect(
      check(...table('a'), ...table('b'), ...table('c'), oneToMany('r', 'a', 'b'))
    ).toEqual(['VR-003:c']);
  });

  it('reports a weak entity until it has a partial key and an owner', () => {
    const weak: ModelOperation[] = [
      ...table('a'),
      { type: 'createEntity', id: 'w', name: 'Room', weak: true },
      { type: 'addAttribute', id: 'no', entityId: 'w', name: 'Room No' },
      oneToMany('r', 'a', 'w', 'total'),
    ];
    expect(check(...weak)).toEqual(['VR-005:w', 'VR-001:w']);
    expect(
      check(
        ...weak,
        { type: 'defineKey', entityId: 'w', attributeIds: ['no'], role: 'partial' },
        { type: 'assignOwner', entityId: 'w', relationshipId: 'r' }
      )
    ).toEqual([]);
  });

  it('reports a hierarchy that could never end', () => {
    expect(check(...table('a'), oneToMany('r', 'a', 'a'))).toEqual([]);
    expect(check(...table('a'), oneToMany('r', 'a', 'a', 'total'))).toEqual(['VR-004:r']);
  });

  it('reports a circle only when every link in it is required', () => {
    const circle = (last: ParticipationKind) =>
      check(
        ...table('a'), ...table('b'), ...table('c'),
        oneToMany('ab', 'a', 'b', 'total'),
        oneToMany('bc', 'b', 'c', 'total'),
        oneToMany('ca', 'c', 'a', last)
      );
    expect(circle('partial')).toEqual([]);
    expect(circle('total')).toEqual(['VR-007:ca']);
  });

  it('accepts an associative entity that its links identify', () => {
    const grade: ModelOperation[] = [
      ...table('a'), ...table('b'),
      { type: 'createEntity', id: 'e', name: 'Enrolment', associative: true },
      { type: 'addAttribute', id: 'g', entityId: 'e', name: 'Grade' },
      oneToMany('ae', 'a', 'e', 'total'),
    ];
    expect(check(...grade, oneToMany('be', 'b', 'e', 'total'))).toEqual([]);
    expect(check(...grade, oneToMany('be', 'b', 'e'))).toEqual(['VR-001:e']);
  });

  it('suggests clearer names and parts for composite attributes', () => {
    expect(
      check(
        ...table('a', 'New entity 2'),
        ...table('b', 'Database'),
        { ...oneToMany('r', 'a', 'b'), name: 'relates to' } as ModelOperation,
        { type: 'addAttribute', id: 'n', entityId: 'b', name: '123' },
        { type: 'addAttribute', id: 'addr', entityId: 'b', name: 'Address', kind: 'composite' }
      )
    ).toEqual(['VR-009:addr', 'VR-008:a', 'VR-008:n', 'VR-008:r']);
  });

  it('never changes the model', () => {
    const model = build([...table('a'), { type: 'createEntity', name: 'Empty' }]);
    const before = structuredClone(model);
    validateModel(model);
    expect(model).toEqual(before);
  });
});

import { describe, expect, it } from 'vitest';
import {
  applyOperations,
  createDesignModel,
  deriveReferences,
  type ModelOperation,
  type Multiplicity,
  type ParticipationKind,
} from '../model';
import { exampleOperations } from '../model/example';
import { buildChenDiagram, moveChenNode } from './chen';
import { buildCrowDiagram, clearPositions, moveCrowNode, type CrowDiagram } from './crowsFoot';

const build = (operations: ModelOperation[]) => {
  const result = applyOperations(createDesignModel('Test', 'm'), operations);
  if (!result.ok) throw new Error(result.message);
  return result.model;
};
const table = (id: string, name: string, key = 'ID'): ModelOperation[] => [
  { type: 'createEntity', id, name },
  { type: 'addAttribute', id: `${id}-id`, entityId: id, name: key, dataType: 'INT' },
  { type: 'defineKey', entityId: id, attributeIds: [`${id}-id`], role: 'primary' },
];
type SideInput = [string, Multiplicity, ParticipationKind?, string?];
const relate = (id: string, a: SideInput, b: SideInput): ModelOperation => {
  const side = ([entityId, multiplicity, participation, role]: SideInput) => ({
    entityId, multiplicity, participation, role,
  });
  return { type: 'createRelationship', id, name: id, participants: [side(a), side(b)] };
};
const rows = (diagram: CrowDiagram, id: string) =>
  diagram.nodes.find((n) => n.id === id)?.rows.map((r) => [r.marker, r.name]);

describe('derived foreign keys', () => {
  it('go on the many side and stay unique', () => {
    const model = build([
      ...table('dept', 'Department'),
      ...table('emp', 'Employee'),
      relate('works in', ['dept', '1'], ['emp', 'N', 'total']),
      relate('advises', ['dept', '1'], ['emp', 'N']),
    ]);
    const references = deriveReferences(model);
    expect(references.get('dept')).toEqual([]);
    expect(references.get('emp')?.map((r) => [r.columns[0].name, r.required])).toEqual([
      ['Department ID', true],
      ['advises ID', false],
    ]);
  });

  it('go on the side that must take part in a one-to-one', () => {
    const tables = [...table('a', 'Person', 'Person ID'), ...table('b', 'Passport', 'No')];
    const holder = (a: ParticipationKind, b: ParticipationKind) => {
      const references = deriveReferences(build([...tables, relate('r', ['a', '1', a], ['b', '1', b])]));
      return ['a', 'b'].filter((id) => references.get(id)?.length);
    };
    expect(holder('total', 'partial')).toEqual(['a']);
    expect(holder('partial', 'total')).toEqual(['b']);
    expect(holder('partial', 'partial')).toEqual(['b']);
  });

  it('use the role when an entity points at itself', () => {
    const model = build([
      ...table('emp', 'Employee'),
      relate('manages', ['emp', '1', 'partial', 'manager'], ['emp', 'N', 'partial', 'worker']),
    ]);
    expect(deriveReferences(model).get('emp')?.[0].columns[0].name).toBe('manager ID');
  });

  it('survive entities that point at each other', () => {
    const model = build([
      ...table('a', 'A', 'A ID'),
      ...table('b', 'B', 'B ID'),
      relate('x', ['a', '1'], ['b', 'N']),
      relate('y', ['b', '1'], ['a', 'N']),
    ]);
    const references = deriveReferences(model);
    expect(references.get('a')?.[0].columns[0].name).toBe('B ID');
    expect(references.get('b')?.[0].columns[0].name).toBe('A ID');
  });

  it('pass an owner key down through nested weak entities', () => {
    const weak = (id: string, name: string, owner: string): ModelOperation[] => [
      { type: 'createEntity', id, name, weak: true },
      { type: 'addAttribute', id: `${id}-no`, entityId: id, name: `${name} No` },
      { type: 'defineKey', entityId: id, attributeIds: [`${id}-no`], role: 'partial' },
      relate(`${owner}-${id}`, [owner, '1'], [id, 'N', 'total']),
      { type: 'assignOwner', entityId: id, relationshipId: `${owner}-${id}` },
    ];
    const model = build([
      ...weak('floor', 'Floor', 'b').slice(0, 3),
      ...table('b', 'Building', 'Building ID'),
      ...weak('floor', 'Floor', 'b').slice(3),
      ...weak('room', 'Room', 'floor'),
    ]);
    expect(rows(buildCrowDiagram(model), 'room')).toEqual([
      ['PK FK', 'Building ID'],
      ['PK FK', 'Floor No'],
      ['PK', 'Room No'],
    ]);
  });
});

describe("Crow's Foot diagram", () => {
  const model = build(exampleOperations);
  const diagram = buildCrowDiagram(model);

  it('is the same every time and has no overlapping tables', () => {
    expect(buildCrowDiagram(model)).toEqual(diagram);
    diagram.nodes.forEach((a, i) =>
      diagram.nodes.slice(i + 1).forEach((b) => {
        const apart =
          Math.abs(a.center.x - b.center.x) >= (a.width + b.width) / 2 ||
          Math.abs(a.center.y - b.center.y) >= (a.height + b.height) / 2;
        expect(apart).toBe(true);
      })
    );
  });

  it('lists keys and the owner key of a weak entity', () => {
    expect(rows(diagram, 'dependent')).toEqual([
      ['PK FK', 'Student ID'],
      ['PK', 'Dependent name'],
    ]);
    expect(rows(diagram, 'course')?.[0]).toEqual(['PK', 'Course ID']);
  });

  it('reads optional and required from the opposite side', () => {
    // Every student needs a course, but a course may have no students.
    const [student, course] = diagram.edges.find((e) => e.id === 'enrolls')!.ends;
    expect([student.min, student.max]).toEqual([0, 'N']);
    expect([course.min, course.max]).toEqual([1, 'N']);
    // A student may have no dependents; a dependent has exactly one student.
    const [owner, dependent] = diagram.edges.find((e) => e.id === 'has')!.ends;
    expect([owner.min, owner.max]).toEqual([1, '1']);
    expect([dependent.min, dependent.max]).toEqual([0, 'N']);
  });

  it('keeps its arrangement separate from Chen', () => {
    const chen = buildChenDiagram(model);
    const saved = moveCrowNode(
      diagram, moveChenNode(chen, {}, 'student', { x: 5, y: 5 }), 'student', { x: 900, y: 900 }
    );
    const at = (d: { nodes: { id: string; center: unknown }[] }) =>
      d.nodes.find((n) => n.id === 'student')?.center;
    expect(at(buildChenDiagram(model, saved))).toEqual({ x: 5, y: 5 });
    expect(at(buildCrowDiagram(model, saved))).toEqual({ x: 900, y: 900 });
    expect(buildCrowDiagram(model, clearPositions(saved, 'crow'))).toEqual(diagram);
    expect(at(buildChenDiagram(model, clearPositions(saved, 'crow')))).toEqual({ x: 5, y: 5 });
  });

  it('gives every line its own points, also on one table', () => {
    const busy = buildCrowDiagram(
      build([
        ...table('a', 'A'),
        ...table('b', 'B'),
        relate('r1', ['a', '1'], ['b', 'N']),
        relate('r2', ['b', '1'], ['a', 'N']),
        relate('r3', ['a', '1', 'partial', 'x'], ['a', 'N', 'partial', 'y']),
      ])
    );
    const points = busy.edges.flatMap((e) => e.ends.map((p) => `${p.x},${p.y}`));
    expect(new Set(points).size).toBe(points.length);
  });
});

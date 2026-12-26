import { describe, expect, it } from 'vitest';
import { applyOperations, createDesignModel, type ModelOperation } from '../model';
import { exampleOperations } from '../model/example';
import { buildChenDiagram, moveChenNode, type ChenDiagram } from './chen';

const build = (operations: ModelOperation[]) => {
  const result = applyOperations(createDesignModel('Test', 'm'), operations);
  if (!result.ok) throw new Error(result.message);
  return result.model;
};

const node = (diagram: ChenDiagram, id: string) => {
  const found = diagram.nodes.find((n) => n.id === id);
  if (!found) throw new Error(`No node ${id}`);
  return found;
};

const overlaps = ({ nodes }: ChenDiagram) =>
  nodes.flatMap((a, i) =>
    nodes
      .slice(i + 1)
      .filter(
        (b) =>
          Math.abs(a.center.x - b.center.x) < (a.width + b.width) / 2 &&
          Math.abs(a.center.y - b.center.y) < (a.height + b.height) / 2
      )
      .map((b) => `${a.label} / ${b.label}`)
  );

describe('Chen diagram', () => {
  const model = build(exampleOperations);
  const diagram = buildChenDiagram(model);

  it('is the same every time and has no overlapping shapes', () => {
    expect(buildChenDiagram(model)).toEqual(diagram);
    expect(overlaps(diagram)).toEqual([]);
  });

  it('shows keys, weak entities, M:N and total participation', () => {
    expect(node(diagram, 'student-id').underline).toBe('solid');
    expect(node(diagram, 'dependent-name').underline).toBe('dashed');
    expect(node(diagram, 'dependent').shape).toBe('weak-entity');
    expect(node(diagram, 'has').shape).toBe('identifying-relationship');
    const lines = diagram.edges.filter((e) => e.target === 'enrolls');
    expect(lines.map((e) => [e.label, e.double])).toEqual([['M', true], ['N', false]]);
  });

  it('moves attributes with their entity and leaves the rest in place', () => {
    const start = node(diagram, 'student').center;
    const saved = moveChenNode(diagram, {}, 'student', { x: start.x + 50, y: start.y + 10 });
    const after = buildChenDiagram(model, saved);
    expect(node(after, 'student-id').center.x).toBeCloseTo(node(diagram, 'student-id').center.x + 50);
    expect(node(after, 'course').center).toEqual(node(diagram, 'course').center);
    expect(node(after, 'enrolls').center).toEqual(node(diagram, 'enrolls').center);
  });

  it('places new items without moving a hand-arranged diagram', () => {
    const saved = moveChenNode(diagram, {}, 'student', { x: 0, y: 0 });
    const grown = applyOperations(model, [
      { type: 'createEntity', id: 'club', name: 'Club' },
      {
        type: 'createRelationship', id: 'joins', name: 'Joins',
        participants: [
          { entityId: 'student', multiplicity: 'N' },
          { entityId: 'club', multiplicity: 'N' },
        ],
      },
    ]);
    if (!grown.ok) throw new Error(grown.message);
    const after = buildChenDiagram(grown.model, saved);
    expect(node(after, 'course').center).toEqual(node(diagram, 'course').center);
    expect(node(after, 'club').center).not.toEqual(node(after, 'student').center);
  });

  it('stacks relationships between the same two entities', () => {
    const relate = (id: string, from: string, to: string): ModelOperation => ({
      type: 'createRelationship', id, name: id,
      participants: [
        { entityId: from, multiplicity: '1' },
        { entityId: to, multiplicity: 'N' },
      ],
    });
    const result = buildChenDiagram(
      build([
        { type: 'createEntity', id: 'a', name: 'Teacher' },
        { type: 'createEntity', id: 'b', name: 'Department' },
        relate('works in', 'a', 'b'),
        relate('headed by', 'b', 'a'),
      ])
    );
    expect(node(result, 'works in').center.x).toBeCloseTo(node(result, 'headed by').center.x);
    expect(overlaps(result)).toEqual([]);
  });

  it('draws a self-relationship as two separate lines', () => {
    const self = buildChenDiagram(
      build([
        { type: 'createEntity', id: 'e', name: 'Employee' },
        {
          type: 'createRelationship', id: 'r', name: 'Manages',
          participants: [
            { entityId: 'e', role: 'manager', multiplicity: '1' },
            { entityId: 'e', role: 'worker', multiplicity: 'N' },
          ],
        },
      ])
    );
    expect(self.edges.map((e) => [e.label, e.bend])).toEqual([['1 (manager)', -70], ['N (worker)', 70]]);
  });
});

import { describe, expect, it } from 'vitest';
import { frameOf } from '../diagram/exportImage';
import { applyOperations, createDesignModel, type DesignModel } from '../model';
import { exampleOperations } from '../model/example';
import { readProjectFile, writeProjectFile } from './projectFile';

const result = applyOperations(createDesignModel('Test', 'm'), exampleOperations);
if (!result.ok) throw new Error(result.message);
const { model } = result;
const positions = { student: { x: 1, y: 2 } };

const written = (change: (model: DesignModel) => void) => {
  const copy = structuredClone(model);
  change(copy);
  return writeProjectFile({ model: copy, positions, updatedAt: 0 });
};

describe('design files', () => {
  it('come back the same, as a separate design', () => {
    const opened = readProjectFile(written(() => {}));
    expect(opened?.positions).toEqual(positions);
    expect(opened?.model.id).not.toBe('m');
    expect({ ...opened?.model, id: 'm' }).toEqual(model);
  });

  it('are refused when they are something else', () => {
    ['', 'hello', '{}', 'null', '[]', '{"app":"er-genie","format":2}'].forEach((text) =>
      expect(readProjectFile(text)).toBeNull()
    );
  });

  it.each<[string, (model: DesignModel) => void]>([
    ['a relationship without its entity', (m) => void m.entities.shift()],
    ['a key without its attribute', (m) => void m.entities[1].attributes.shift()],
    ['an owner that is missing', (m) => (m.entities[2].owningRelationshipId = 'gone')],
    ['an attribute inside itself', (m) => (m.entities[0].attributes[1].parentId = 'student-name')],
    ['two things with one id', (m) => (m.entities[1].id = 'student')],
    ['an unknown kind', (m) => ((m.entities[0] as { kind: string }).kind = 'odd')],
  ])('are refused with %s', (_name, change) => {
    expect(readProjectFile(written(change))).toBeNull();
  });

  it('open without an arrangement that makes no sense', () => {
    const text = writeProjectFile({
      model,
      positions: { student: { x: 'a' } } as never,
      updatedAt: 0,
    });
    expect(readProjectFile(text)?.positions).toEqual({});
  });
});

it('frames every shape of a diagram, on screen or not', () => {
  const shape = (x: number, y: number) => ({ center: { x, y }, width: 100, height: 40 });
  expect(frameOf([shape(-500, 0), shape(900, 300)])).toEqual({
    x: -610, y: -80, width: 1620, height: 460,
  });
});

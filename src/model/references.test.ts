import { expect, it } from 'vitest';
import shared from '../../backend/tests/shared_design.json';
import { deriveReferences, type DesignModel } from '.';

// The Python SQL export is tested with the same file, so the diagram and the
// SQL cannot disagree about foreign keys.
it('derives the same foreign keys as the SQL export', () => {
  const references = deriveReferences(shared.design as unknown as DesignModel);
  const names = Object.fromEntries(
    [...references].map(([entityId, list]) => [
      entityId,
      list.map((r) => r.columns.map((c) => c.name.toLowerCase().replaceAll(' ', '_'))),
    ])
  );
  expect(names).toEqual(shared.references);
});

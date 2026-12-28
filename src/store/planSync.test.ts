import { expect, it } from 'vitest';
import { planSync, type SyncStep, type Versions } from './planSync';

it.each<[string, SyncStep['type'], number?, number?, number?]>([
  ['nothing changed', 'none', 1, 1, 1],
  ['new here', 'upload', 1],
  ['new there', 'download', undefined, 1],
  ['changed here', 'upload', 2, 1, 1],
  // The clocks of two devices differ, so a lower number can still be the newer one.
  ['changed there', 'download', 5, 3, 5],
  ['deleted here', 'removeThere', undefined, 1, 1],
  ['deleted there', 'removeHere', 1, undefined, 1],
  ['changed here, deleted there', 'upload', 2, undefined, 1],
  ['deleted here, changed there', 'download', undefined, 2, 1],
  ['changed on both sides', 'keepBoth', 2, 3, 1],
  ['made on both sides before the first sync', 'keepBoth', 2, 3],
])('%s: %s', (_, type, here, there, agreed) => {
  const versions = (version?: number): Versions => (version === undefined ? {} : { d: version });
  expect(planSync(versions(here), versions(there), versions(agreed))).toEqual([{ type, id: 'd' }]);
});

it('forgets a design that is gone from both sides', () => {
  expect(planSync({}, {}, { d: 1 })).toEqual([]);
});

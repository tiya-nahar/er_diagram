import { expect, it } from 'vitest';
import { examples, lendingModel } from './examples';
import { validateModel } from './index';

it.each([...examples.map(({ model }) => model), lendingModel].map((m) => [m.name, m] as const))(
  'the %s example has nothing left to fix',
  (_name, model) => {
    expect(validateModel(model)).toEqual([]);
  }
);

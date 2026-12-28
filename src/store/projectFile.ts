import type { SavedPositions } from '../diagram/chen';
import { createDesignModel, isDesignModel } from '../model';
import type { Project } from './projects';

const FORMAT = 1;

/** A design as a file, to keep a copy or open it in another browser. */
export const writeProjectFile = ({ model, positions }: Project): string =>
  JSON.stringify({ app: 'er-genie', format: FORMAT, model, positions }, null, 2);

const isPositions = (value: unknown): value is SavedPositions =>
  typeof value === 'object' &&
  value !== null &&
  Object.values(value).every(
    (point) => Number.isFinite(point?.x) && Number.isFinite(point?.y)
  );

/** Null when the text is not a design. */
export const readProjectFile = (
  text: string
): Pick<Project, 'model' | 'positions'> | null => {
  try {
    const { app, format, model, positions } = JSON.parse(text);
    if (app !== 'er-genie' || format !== FORMAT || !isDesignModel(model)) return null;
    return {
      // A new id, so opening an old copy never replaces a newer design.
      model: { ...model, id: createDesignModel('').id },
      // A lost arrangement is no reason to refuse the design.
      positions: isPositions(positions) ? positions : {},
    };
  } catch {
    return null;
  }
};

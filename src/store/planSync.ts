/** Which version of each design there is: its id and when it was last changed. */
export type Versions = Record<string, number>;

export type SyncStep =
  | { type: 'upload' | 'download' | 'removeHere' | 'removeThere' | 'keepBoth'; id: string }
  /** The same on both sides. */
  | { type: 'none'; id: string };

/**
 * What makes this browser and the account the same again. `agreed` is what both had
 * after the last sync, so it tells which side changed since. A change always wins
 * over a deletion, and when both sides changed, both versions are kept.
 */
export const planSync = (here: Versions, there: Versions, agreed: Versions): SyncStep[] =>
  [...new Set([...Object.keys(here), ...Object.keys(there)])].map((id) => {
    const [h, t, a] = [here[id], there[id], agreed[id]];
    const typeOf = (): SyncStep['type'] => {
      if (h === t) return 'none';
      if (h === a) return t === undefined ? 'removeHere' : 'download';
      if (t === a) return h === undefined ? 'removeThere' : 'upload';
      if (h === undefined) return 'download';
      if (t === undefined) return 'upload';
      return 'keepBoth';
    };
    return { type: typeOf(), id };
  });

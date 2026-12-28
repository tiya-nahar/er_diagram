import { create } from 'zustand';
import {
  applyOperations,
  createDesignModel,
  type DesignModel,
  type ModelOperation,
} from '../model';
import type { SavedPositions } from '../diagram/chen';
import { projectKey, projects, type Project } from './projects';

const MAX_HISTORY = 100;

interface Snapshot {
  model: DesignModel;
  positions: SavedPositions;
}

/** Removals that can also take their dependents with them. */
type RemovalOperation = Extract<ModelOperation, { cascade?: boolean }>;

export type Notation = 'chen' | 'crow';

/** The part of an item's options where a problem gets fixed. */
export type SpotPart = 'name' | 'weak' | 'attributes' | 'relationships' | 'mustHave';

export interface Spot {
  targetId: string;
  part: SpotPart;
}

/** As long as the .spot animation in index.css. */
const SPOT_MS = 1500;

export interface DesignState extends Snapshot {
  /** What is lit up right now, to show where a problem is. */
  spot: Spot | null;
  showSpot: (spot: Spot) => void;
  /** How the canvas draws the design. It never changes the design itself. */
  notation: Notation;
  setNotation: (notation: Notation) => void;
  selectedId: string | null;
  error: string | null;
  past: Snapshot[];
  future: Snapshot[];
  /** 'new' until the first change, because an untouched design is not stored. */
  saveStatus: 'new' | 'saved' | 'failed';

  /** Opens a saved project, or a blank unsaved design for null. */
  openProject: (project: Project | null) => void;
  /** Saves a new design straight away and opens it. */
  startNew: (model: DesignModel, positions?: SavedPositions) => void;
  /** Applies all operations or none, and reports whether it worked. */
  run: (...operations: ModelOperation[]) => boolean;
  /** Like run, but asks before removing anything that others depend on. */
  remove: (operation: RemovalOperation) => void;
  /** Removes whichever entity, attribute or relationship is selected. */
  removeSelected: () => void;
  setPositions: (positions: SavedPositions) => void;
  select: (id: string | null) => void;
  dismissError: () => void;
  undo: () => void;
  redo: () => void;
}

const opened = (project: Project | null) => ({
  model: project?.model ?? createDesignModel('Untitled design'),
  positions: project?.positions ?? {},
  selectedId: null,
  error: null,
  past: [],
  future: [],
  saveStatus: project ? ('saved' as const) : ('new' as const),
});

export const useDesignStore = create<DesignState>((set, get) => {
  let spotTimer: ReturnType<typeof setTimeout> | undefined;

  /** Every change to a design goes through here, so every change is saved. */
  const change = (next: Partial<DesignState>) => {
    set({ ...next, error: null });
    const { model, positions } = get();
    try {
      if (!projects) throw new Error('Storage is not available.');
      projects.save({ model, positions, updatedAt: Date.now() });
      projects.setCurrent(model.id);
      set({ saveStatus: 'saved' });
    } catch {
      set({ saveStatus: 'failed' });
    }
  };

  const commit = (next: Partial<Snapshot>) => {
    const { model, positions, past } = get();
    change({
      ...next,
      past: [...past, { model, positions }].slice(-MAX_HISTORY),
      future: [],
    });
  };

  /** Undo and redo are changes too, so a version never means two designs. */
  const restore = (snapshot: Snapshot): Snapshot => ({
    positions: snapshot.positions,
    model: { ...snapshot.model, version: get().model.version + 1 },
  });

  return {
    ...opened(projects?.loadCurrent() ?? null),
    spot: null,
    showSpot: (spot) => {
      clearTimeout(spotTimer);
      set({ spot });
      spotTimer = setTimeout(() => set({ spot: null }), SPOT_MS);
    },
    notation: 'chen',
    setNotation: (notation) => set({ notation }),

    openProject: (project) => {
      set(opened(project));
      try {
        if (project) projects?.setCurrent(project.model.id);
      } catch {
        // Only affects which design opens first next time.
      }
    },
    startNew: (model, positions = {}) => {
      set(opened(null));
      change({ model, positions });
    },

    run: (...operations) => {
      const result = applyOperations(get().model, operations);
      if (!result.ok) {
        set({ error: result.message });
        return false;
      }
      commit({ model: result.model });
      return true;
    },

    remove: (operation) => {
      const { model, run } = get();
      const result = applyOperations(model, [operation]);
      if (result.ok || result.code !== 'IN_USE') {
        run(operation);
        return;
      }
      if (
        window.confirm(
          `${result.message}\n\nDelete it along with everything that depends on it? You can undo this.`
        )
      ) {
        run({ ...operation, cascade: true });
      }
    },

    removeSelected: () => {
      const { model, selectedId, remove } = get();
      if (!selectedId) return;

      if (model.entities.some((e) => e.id === selectedId)) {
        remove({ type: 'deleteEntity', entityId: selectedId });
      } else if (model.relationships.some((r) => r.id === selectedId)) {
        remove({ type: 'deleteRelationship', relationshipId: selectedId });
      } else {
        const owner = model.entities.find((e) =>
          e.attributes.some((a) => a.id === selectedId)
        );
        if (owner) {
          remove({
            type: 'removeAttribute',
            entityId: owner.id,
            attributeId: selectedId,
          });
        }
      }
    },

    setPositions: (positions) => commit({ positions }),
    select: (selectedId) => set({ selectedId }),
    dismissError: () => set({ error: null }),

    undo: () => {
      const { past, future, model, positions } = get();
      const previous = past.at(-1);
      if (!previous) return;
      change({
        ...restore(previous),
        past: past.slice(0, -1),
        future: [{ model, positions }, ...future],
      });
    },

    redo: () => {
      const { past, future, model, positions } = get();
      const next = future[0];
      if (!next) return;
      change({
        ...restore(next),
        past: [...past, { model, positions }],
        future: future.slice(1),
      });
    },
  };
});

// When the same design is changed in another tab, show that change here too.
// Otherwise this tab's next save would overwrite it.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    const { model, openProject } = useDesignStore.getState();
    if (event.key !== projectKey(model.id) || !event.newValue) return;
    const project = projects?.load(model.id);
    if (project) openProject(project);
  });
}

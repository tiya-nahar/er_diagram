import type { SavedPositions } from '../diagram/chen';
import { createDesignModel, type DesignModel } from '../model';

/**
 * Projects are kept in this browser, one storage entry each, so a problem with
 * one can never damage another. A project's id and name are its model's.
 */
export interface Project {
  model: DesignModel;
  positions: SavedPositions;
  /** Milliseconds since 1970. */
  updatedAt: number;
}

const FORMAT = 1;
const PROJECT_PREFIX = 'er-genie:project:';
const CURRENT_KEY = 'er-genie:current';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Null for anything that is not a project this version can read. */
const parseProject = (text: string | null): Project | null => {
  if (!text) return null;
  try {
    const data: unknown = JSON.parse(text);
    if (!isObject(data) || data.format !== FORMAT) return null;
    const { model, positions, updatedAt } = data;
    if (
      !isObject(model) ||
      typeof model.id !== 'string' ||
      typeof model.name !== 'string' ||
      typeof model.version !== 'number' ||
      !Array.isArray(model.entities) ||
      !Array.isArray(model.relationships) ||
      !isObject(positions) ||
      typeof updatedAt !== 'number'
    ) {
      return null;
    }
    return data as unknown as Project;
  } catch {
    return null;
  }
};

export const projectKey = (id: string) => PROJECT_PREFIX + id;

export const createProjectStore = (storage: Storage, onChange = () => {}) => {
  const load = (id: string) => parseProject(storage.getItem(projectKey(id)));

  /** Throws when the browser refuses, for example because storage is full. */
  const save = (project: Project) => {
    storage.setItem(
      projectKey(project.model.id),
      JSON.stringify({ format: FORMAT, ...project })
    );
    onChange();
  };

  return {
    load,
    save,

    /** Most recently changed first. Unreadable entries are left alone. */
    list: (): Project[] =>
      Array.from({ length: storage.length }, (_, i) => storage.key(i))
        .filter((key): key is string => key?.startsWith(PROJECT_PREFIX) ?? false)
        .map((key) => parseProject(storage.getItem(key)))
        .filter((project): project is Project => project !== null)
        .sort((a, b) => b.updatedAt - a.updatedAt),

    duplicate: (project: Project, now: number): Project => {
      const { id } = createDesignModel('');
      const copy = {
        ...project,
        model: { ...project.model, id, name: `${project.model.name} (copy)` },
        updatedAt: now,
      };
      save(copy);
      return copy;
    },

    remove: (id: string) => {
      storage.removeItem(projectKey(id));
      onChange();
    },

    /** The project to reopen on the next visit. */
    loadCurrent: () => {
      const id = storage.getItem(CURRENT_KEY);
      return id ? load(id) : null;
    },
    setCurrent: (id: string) => storage.setItem(CURRENT_KEY, id),
  };
};

const findStorage = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // Blocked by the browser's privacy settings.
  }
};

const storage = findStorage();

/** Null when this browser does not allow storage. */
export const projects =
  storage && createProjectStore(storage, () => listeners.forEach((listener) => listener()));

const listeners = new Set<() => void>();

/** Calls back after any design in this browser was saved or removed. */
export const onProjectsChange = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

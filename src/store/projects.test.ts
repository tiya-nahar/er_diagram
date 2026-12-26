import { describe, expect, it } from 'vitest';
import { createDesignModel } from '../model';
import { createProjectStore, projectKey, type Project } from './projects';

const memoryStorage = (): Storage => {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    key: (i) => [...items.keys()][i] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
  };
};

const project = (id: string, updatedAt: number): Project => ({
  model: createDesignModel(`Design ${id}`, id),
  positions: { a: { x: 1, y: 2 } },
  updatedAt,
});

describe('saved projects', () => {
  it('come back exactly as saved, newest first', () => {
    const store = createProjectStore(memoryStorage());
    store.save(project('a', 1));
    store.save(project('b', 2));
    expect(store.load('a')).toMatchObject(project('a', 1));
    expect(store.list().map((p) => p.model.id)).toEqual(['b', 'a']);
  });

  it('are copied independently', () => {
    const store = createProjectStore(memoryStorage());
    store.save(project('a', 1));
    const copy = store.duplicate(project('a', 1), 5);
    expect(copy.model.name).toBe('Design a (copy)');
    store.remove('a');
    expect(store.list().map((p) => p.model.id)).toEqual([copy.model.id]);
  });

  it('are skipped but kept when unreadable', () => {
    const storage = memoryStorage();
    const store = createProjectStore(storage);
    storage.setItem(projectKey('broken'), '{oops');
    storage.setItem(projectKey('future'), JSON.stringify({ format: 99 }));
    storage.setItem('something-else', '1');
    expect(store.list()).toEqual([]);
    expect(store.load('broken')).toBeNull();
    expect(storage.length).toBe(3);
  });

  it('reopen the current one, unless it was deleted', () => {
    const store = createProjectStore(memoryStorage());
    expect(store.loadCurrent()).toBeNull();
    store.save(project('a', 1));
    store.setCurrent('a');
    expect(store.loadCurrent()?.model.id).toBe('a');
    store.remove('a');
    expect(store.loadCurrent()).toBeNull();
  });
});

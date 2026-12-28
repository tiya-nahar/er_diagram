import type { Example } from '../model/examples';
import { useDesignStore } from './designStore';
import { projects } from './projects';

/**
 * An example keeps one id, so opening it again returns to the copy the user has
 * already changed instead of filling their list with copies.
 */
export const openExample = ({ model }: Example) => {
  const { model: current, openProject, startNew } = useDesignStore.getState();
  if (current.id === model.id) return;
  const saved = projects?.load(model.id);
  if (saved) openProject(saved);
  else startNew(model);
};

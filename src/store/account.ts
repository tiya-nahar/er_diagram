import { create } from 'zustand';
import { request, type ApiResult } from '../api';
import { isDesignModel } from '../model';
import { useDesignStore } from './designStore';
import { planSync, type SyncStep, type Versions } from './planSync';
import { onProjectsChange, projects, type Project } from './projects';

export interface User {
  id: string;
  name: string;
  email: string;
}

/** What this browser remembers between visits. */
interface Remembered {
  user: User;
  /** False once the login has expired. The rest still helps when they log in again. */
  loggedIn: boolean;
  /** The versions that this browser and the account last had in common. */
  agreed: Versions;
}

const KEY = 'er-genie:account';
const WAIT_AFTER_CHANGE = 2000;

const recall = (): Remembered | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};

const knownUser = () => {
  const remembered = recall();
  return remembered?.loggedIn ? remembered.user : null;
};

const remember = (value: Remembered | null) => {
  try {
    if (value) localStorage.setItem(KEY, JSON.stringify(value));
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage there are no designs in this browser to keep in step either.
  }
};

interface AccountState {
  /** Null for a visitor. Nobody needs an account to use the app. */
  user: User | null;
  /** Why the account does not have the latest changes, if it does not. */
  problem: string | null;
  register: (form: { name: string; email: string; password: string }) => Promise<string | null>;
  login: (form: { email: string; password: string }) => Promise<string | null>;
  logout: () => Promise<string | null>;
  deleteAccount: () => Promise<string | null>;
}

export const NO_ANSWER =
  'The server did not answer. It may be waking up, so please try again in a minute.';

/** Null when it worked, otherwise what to tell the user. */
const problemOf = (result: ApiResult<unknown>, otherwise: string) =>
  result.status === 'ok'
    ? null
    : result.status === 'offline'
      ? NO_ANSWER
      : (result.message ?? otherwise);

export const useAccountStore = create<AccountState>((set) => {
  const enter = async (path: '/register' | '/login', form: object) => {
    const result = await request<User>('POST', path, form);
    if (result.status !== 'ok') {
      return problemOf(result, 'Please check the email address and the password.');
    }
    startAs(result.data);
    await sync();
    return null;
  };

  return {
    user: knownUser(),
    problem: null,
    register: (form) => enter('/register', form),
    login: (form) => enter('/login', form),

    logout: async () => {
      await sync();
      const result = await request('POST', '/logout');
      if (result.status !== 'ok') return problemOf(result, NO_ANSWER);
      // Someone else may use this browser next. What the account lacks stays here.
      removeAgreed();
      remember(null);
      set({ user: null, problem: null });
      return null;
    },

    deleteAccount: async () => {
      const result = await request('DELETE', '/me');
      if (result.status !== 'ok') return problemOf(result, NO_ANSWER);
      remember(null);
      set({ user: null, problem: null });
      return null;
    },
  };
});

const startAs = (user: User) => {
  const before = recall();
  if (before && before.user.id !== user.id) removeAgreed();
  remember({ user, loggedIn: true, agreed: before?.user.id === user.id ? before.agreed : {} });
  useAccountStore.setState({ user, problem: null });
};

/** The login expired. The designs stay in this browser. */
const expire = () => {
  const before = recall();
  if (before) remember({ ...before, loggedIn: false });
  useAccountStore.setState({ user: null, problem: null });
};

const removeHere = (id: string) => {
  projects?.remove(id);
  const { model, openProject } = useDesignStore.getState();
  if (model.id === id) openProject(null);
};

/** Removes the designs that are safe in the account from this browser. */
const removeAgreed = () => {
  const agreed = recall()?.agreed ?? {};
  for (const [id, version] of Object.entries(agreed)) {
    if (projects?.load(id)?.updatedAt === version) removeHere(id);
  }
};

const versionsHere = (): Versions =>
  Object.fromEntries((projects?.list() ?? []).map((p) => [p.model.id, p.updatedAt]));

let running: Promise<void> | null = null;
let again = false;

/** Makes this browser and the account the same. Never runs twice at once. */
export const sync = (): Promise<void> => {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await syncOnce();
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
};

const syncOnce = async () => {
  const { user } = useAccountStore.getState();
  if (!user || !projects) return;

  const list = await request<{ id: string; updatedAt: number }[]>('GET', '/designs');
  if (useAccountStore.getState().user?.id !== user.id) return;
  if (list.status === 'refused' && list.code === 401) {
    expire();
    return;
  }
  if (list.status !== 'ok') {
    useAccountStore.setState({ problem: 'Your account cannot be reached right now.' });
    return;
  }

  const here = versionsHere();
  const there: Versions = Object.fromEntries(list.data.map((d) => [d.id, d.updatedAt]));
  let problem: string | null = null;
  for (const step of planSync(here, there, recall()?.agreed ?? {})) {
    try {
      const result = await follow(step, here[step.id], there[step.id]);
      // 412: it was changed somewhere else a moment ago, so look again.
      if (result?.status === 'refused' && result.code === 412) again = true;
      else if (result) problem ??= problemOf(result, 'A design is too large for your account.');
    } catch {
      problem ??= 'This browser has no room for a design from your account.';
    }
    if (useAccountStore.getState().user?.id !== user.id) return;
  }
  useAccountStore.setState({ problem });
};

const agree = (id: string, version: number | undefined) => {
  const remembered = recall();
  if (!remembered) return;
  const agreed = { ...remembered.agreed };
  if (version === undefined) delete agreed[id];
  else agreed[id] = version;
  remember({ ...remembered, agreed });
};

/** Returns the server's answer when that is not what was hoped for. */
const follow = async (
  { type, id }: SyncStep,
  here: number | undefined,
  there: number | undefined
): Promise<ApiResult<unknown> | null> => {
  const path = `/designs/${encodeURIComponent(id)}`;
  /** Whether the user kept working on it while the server was answering. */
  const changedMeanwhile = () => projects?.load(id)?.updatedAt !== here;

  if (type === 'none') {
    if (recall()?.agreed[id] !== here) agree(id, here);
    return null;
  }

  if (type === 'removeHere') {
    if (changedMeanwhile()) return null;
    removeHere(id);
    agree(id, undefined);
    return null;
  }

  if (type === 'removeThere') {
    const result = await request('DELETE', path);
    if (result.status !== 'ok') return result;
    agree(id, undefined);
    return null;
  }

  if (type === 'upload') {
    const project = projects?.load(id);
    if (!project) return null;
    const { model, positions, updatedAt } = project;
    const result = await request('PUT', path, {
      content: { model, positions },
      updatedAt,
      replaces: there ?? null,
    });
    if (result.status !== 'ok') return result;
    agree(id, updatedAt);
    return null;
  }

  const result = await request<{ content: Omit<Project, 'updatedAt'>; updatedAt: number }>(
    'GET',
    path
  );
  if (result.status !== 'ok') return result;
  if (changedMeanwhile()) return null;
  const { content, updatedAt } = result.data;
  if (!isDesignModel(content.model)) return null;
  const mine = projects?.load(id);
  if (type === 'keepBoth' && mine && !isSameDesign(mine, content)) {
    projects?.duplicate(mine, Date.now());
  }
  const project = { ...content, updatedAt };
  projects?.save(project);
  agree(id, updatedAt);
  const { model, openProject } = useDesignStore.getState();
  if (model.id === id) openProject(project);
  return null;
};

const isSameDesign = (a: Omit<Project, 'updatedAt'>, b: Omit<Project, 'updatedAt'>) => {
  const contentOf = ({ model, positions }: typeof a) =>
    JSON.stringify([model.name, model.entities, model.relationships, positions]);
  return contentOf(a) === contentOf(b);
};

/** Finds out who is logged in and keeps their designs in step from then on. */
export const startAccount = async () => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  onProjectsChange(() => {
    if (!useAccountStore.getState().user) return;
    clearTimeout(timer);
    timer = setTimeout(() => void sync(), WAIT_AFTER_CHANGE);
  });
  // Coming back to this tab, perhaps after working on another device.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sync();
  });
  // Another tab logged in or out.
  window.addEventListener('storage', (event) => {
    if (event.key === KEY) useAccountStore.setState({ user: knownUser() });
  });

  const result = await request<{ user: User | null }>('GET', '/me');
  if (result.status !== 'ok') return void sync();
  if (result.data.user) {
    startAs(result.data.user);
    void sync();
  } else {
    expire();
  }
};

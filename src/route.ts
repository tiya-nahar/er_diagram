import { useSyncExternalStore } from 'react';

/** Every page and its browser-tab title. */
export const PAGES = {
  '/': 'ER Genie: free ER diagram maker with SQL',
  '/designs': 'My designs | ER Genie',
  '/examples': 'Examples | ER Genie',
  '/import': 'Import SQL | ER Genie',
  '/design': 'Design | ER Genie',
  '/login': 'Log in | ER Genie',
} as const;

export type Route = keyof typeof PAGES;

const current = (): Route => {
  const path = window.location.pathname.replace(/(.)\/$/, '$1');
  // An address that does not exist shows the landing page.
  return path in PAGES ? (path as Route) : '/';
};

const subscribe = (onChange: () => void) => {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
};

export const useRoute = () => useSyncExternalStore(subscribe, current);

/** The page that led to this one, if it was one of ours. */
export const cameFrom = (): Route | undefined => window.history.state?.from;

export const go = (route: Route) => {
  window.history.pushState({ from: current() }, '', route);
  // The browser announces only Back and Forward by itself.
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo(0, 0);
};

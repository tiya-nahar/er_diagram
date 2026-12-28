import type { ReactNode } from 'react';
import { BookOpen, Code, LayoutGrid } from 'lucide-react';
import { ImportView } from '../components/design/ImportView';
import { Link } from '../components/Link';
import { Logo } from '../components/Logo';
import { go, type Route } from '../route';
import { ExamplesPage } from './ExamplesPage';
import { MyDesigns } from './MyDesigns';

const MENU = [
  { to: '/designs', label: 'My designs', Icon: LayoutGrid },
  { to: '/examples', label: 'Examples', Icon: BookOpen },
  { to: '/import', label: 'Import SQL', Icon: Code },
] as const;

const CONTENT: Partial<Record<Route, ReactNode>> = {
  '/designs': <MyDesigns />,
  '/examples': <ExamplesPage />,
  '/import': <ImportView onCreated={() => go('/design')} />,
};

/** Everything around a design: the user's own, the examples and SQL import. */
export function Dashboard({ route }: { route: Route }) {
  return (
    <div className="min-h-screen bg-white text-ink md:flex">
      <aside className="flex flex-col gap-3 border-slate-200 p-4 max-md:border-b md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0 md:gap-5 md:border-r">
        <Logo />
        <nav className="flex gap-1 max-md:overflow-x-auto md:flex-col">
          {MENU.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              aria-current={route === to ? 'page' : undefined}
              className={`flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3.5 font-semibold transition max-md:text-[15px] ${
                route === to ? 'bg-amber-soft' : 'hover:bg-slate-100'
              }`}
            >
              <Icon size={19} className="max-md:hidden" /> {label}
            </Link>
          ))}
        </nav>
        <p className="mt-auto rounded-xl bg-slate-100 p-4 text-sm max-md:hidden">
          <b>Saved in this browser</b>
          <br />
          Clearing its site data deletes your designs, so download the ones you want to keep.
        </p>
      </aside>
      <main className="min-w-0 flex-1 px-5 pb-12 pt-6 md:px-8">{CONTENT[route]}</main>
    </div>
  );
}

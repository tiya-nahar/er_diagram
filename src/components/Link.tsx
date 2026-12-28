import type { ComponentProps } from 'react';
import { go, type Route } from '../route';

/** A real link, so it can be opened in a new tab, that changes page without a reload. */
export function Link({ to, ...rest }: { to: Route } & Omit<ComponentProps<'a'>, 'href'>) {
  return (
    <a
      {...rest}
      href={to}
      onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        go(to);
      }}
    />
  );
}

import type { ReactNode } from 'react';
import type { SavedPositions } from '../diagram/chen';
import type { DesignModel } from '../model';
import { DiagramPicture } from '../components/DiagramPicture';

/** A picture of a design with its name. The whole card opens it. */
export function DesignCard({
  model,
  positions,
  onOpen,
  actions,
  children,
}: {
  model: DesignModel;
  positions?: SavedPositions;
  onOpen: () => void;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="relative flex flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white transition focus-within:border-ink hover:border-ink">
      <div className="bg-amber-pale p-5">
        <DiagramPicture model={model} positions={positions} className="h-32 w-full" />
      </div>
      <div className="flex flex-1 items-end gap-1 py-3.5 pl-4 pr-2">
        <div className="min-w-0 flex-1 self-start text-sm text-slate-600">
          <button
            type="button"
            onClick={onOpen}
            // The invisible layer makes the rest of the card clickable too.
            className="block max-w-full truncate text-left after:absolute after:inset-0"
          >
            <b className="text-lg text-ink">{model.name}</b>
          </button>
          {children}
        </div>
        {actions && <div className="relative z-10 flex">{actions}</div>}
      </div>
    </li>
  );
}

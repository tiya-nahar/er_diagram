import { useEffect, useRef, type ReactNode } from 'react';
import { useDesignStore, type SpotPart } from '../../store/designStore';

/**
 * A part of an editor that lights up briefly, and scrolls into view, when a
 * problem in the design check leads to it. Without `part`, it lights up for any
 * problem of that item.
 */
export function Spot({
  id,
  part,
  className = '',
  children,
}: {
  id: string;
  part?: SpotPart;
  className?: string;
  children: ReactNode;
}) {
  const isLit = useDesignStore(
    ({ spot }) => spot?.targetId === id && (!part || spot.part === part)
  );
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isLit) ref.current?.scrollIntoView();
  }, [isLit]);

  // The margin keeps what is just above, such as the item's name, in view.
  return (
    <div ref={ref} className={`scroll-mt-52 ${className} ${isLit ? 'spot' : ''}`}>
      {children}
    </div>
  );
}

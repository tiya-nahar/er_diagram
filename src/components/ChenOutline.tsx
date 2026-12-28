import type { ChenShape } from '../diagram/chen';

/** The outline of one Chen shape, drawn from its top-left corner. */
export function ChenOutline({
  shape,
  width: w,
  height: h,
  paint,
}: {
  shape: ChenShape;
  width: number;
  height: number;
  paint: { stroke: string; strokeWidth: number; fill: string };
}) {
  const diamond = (inset: number) =>
    `${w / 2},${inset} ${w - inset * 1.5},${h / 2} ${w / 2},${h - inset} ${inset * 1.5},${h / 2}`;
  const box = (inset: number) => (
    <rect x={inset} y={inset} width={w - 2 * inset} height={h - 2 * inset} {...paint} />
  );
  const oval = (inset: number, dash?: string) => (
    <ellipse
      cx={w / 2}
      cy={h / 2}
      rx={w / 2 - inset}
      ry={h / 2 - inset}
      strokeDasharray={dash}
      {...paint}
    />
  );

  switch (shape) {
    case 'entity':
      return box(1);
    case 'weak-entity':
      return <>{box(1)}{box(6)}</>;
    case 'associative-entity':
      return <>{box(1)}<polygon points={diamond(2)} {...paint} fill="#ffffff" /></>;
    case 'relationship':
      return <polygon points={diamond(1)} {...paint} />;
    case 'identifying-relationship':
      return (
        <>
          <polygon points={diamond(1)} {...paint} />
          <polygon points={diamond(7)} {...paint} />
        </>
      );
    case 'attribute':
      return oval(1);
    case 'multivalued-attribute':
      return <>{oval(1)}{oval(5)}</>;
    case 'derived-attribute':
      return oval(1, '6 4');
  }
}

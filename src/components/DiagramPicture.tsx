import { buildChenDiagram, chenLine, type SavedPositions } from '../diagram/chen';
import { frameOf } from '../diagram/exportImage';
import type { DesignModel } from '../model';
import { ChenOutline } from './ChenOutline';

const INK = '#10131a';

/** A still picture of a design. Small ones leave the words out. */
export function DiagramPicture({
  model,
  positions,
  words = false,
  className,
}: {
  model: DesignModel;
  positions?: SavedPositions;
  words?: boolean;
  className?: string;
}) {
  const { nodes, edges } = buildChenDiagram(model, positions);
  if (nodes.length === 0) return <div className={className} />;

  const centerOf = new Map(nodes.map((node) => [node.id, node.center]));
  const { x, y, width, height } = frameOf(nodes, 8);
  const lines = edges.flatMap((edge) => {
    const from = centerOf.get(edge.source);
    const to = centerOf.get(edge.target);
    return from && to ? [{ ...edge, ...chenLine(from, to, edge.bend) }] : [];
  });

  return (
    <svg
      role="img"
      aria-label={`ER diagram of ${model.name}`}
      viewBox={`${x} ${y} ${width} ${height}`}
      className={`${className} ${words ? 'font-hand' : '[&_*]:[vector-effect:non-scaling-stroke]'}`}
    >
      {lines.map(({ id, path, double }) => (
        <g key={id} fill="none">
          <path d={path} stroke={INK} strokeWidth={words && double ? 6 : words ? 2 : 1.5} />
          {words && double && <path d={path} stroke="#ffffff" strokeWidth={2.5} />}
        </g>
      ))}
      {nodes.map((node) => (
        <g
          key={node.id}
          transform={`translate(${node.center.x - node.width / 2} ${node.center.y - node.height / 2})`}
        >
          <ChenOutline
            shape={node.shape}
            width={node.width}
            height={node.height}
            paint={{
              stroke: INK,
              strokeWidth: words ? 2 : 1.5,
              fill: node.shape.endsWith('entity') ? '#ffd66b' : '#ffffff',
            }}
          />
          {words && (
            <text
              x={node.width / 2}
              y={node.height / 2}
              dy="0.35em"
              textAnchor="middle"
              fill={INK}
              fontSize={node.entityId ? 17 : 20}
              fontWeight={node.entityId ? 400 : 700}
              textDecoration={node.underline === 'none' ? undefined : 'underline'}
            >
              {node.label}
            </text>
          )}
        </g>
      ))}
      {words &&
        lines.map(({ id, label, middle }) => (
          <text
            key={id}
            x={middle.x}
            y={middle.y - 8}
            textAnchor="middle"
            fill="#b3261e"
            fontSize={20}
            fontWeight={700}
          >
            {label}
          </text>
        ))}
    </svg>
  );
}

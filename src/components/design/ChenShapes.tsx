import {
  BaseEdge,
  Handle,
  Position,
  type EdgeProps,
  type NodeProps,
} from 'reactflow';
import type { ChenEdge, ChenNode, ChenShape } from '../../diagram/chen';

const COLORS: Record<'entity' | 'relationship' | 'attribute', [string, string]> = {
  entity: ['#1d4ed8', '#eff6ff'],
  relationship: ['#047857', '#ecfdf5'],
  attribute: ['#475569', '#ffffff'],
};

const colorsOf = (shape: ChenShape) =>
  shape.endsWith('entity')
    ? COLORS.entity
    : shape.endsWith('relationship')
      ? COLORS.relationship
      : COLORS.attribute;

export function ChenNodeView({ data, selected }: NodeProps<ChenNode>) {
  const { shape, label, underline, width, height } = data;
  const isEntity = shape.endsWith('entity');

  return (
    <div className="group relative" style={{ width, height }} title={label}>
      <svg
        width={width}
        height={height}
        className="absolute inset-0 overflow-visible"
        aria-hidden
      >
        <Outline shape={shape} width={width} height={height} selected={selected} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center px-4">
        <span
          className={`truncate text-sm text-slate-900 ${
            shape.endsWith('attribute') ? '' : 'font-semibold'
          } ${
            underline === 'none'
              ? ''
              : `underline underline-offset-4 ${underline === 'dashed' ? 'decoration-dashed' : ''}`
          }`}
        >
          {label}
        </span>
      </div>

      {/* Lines run centre to centre, behind the filled shapes. */}
      <Handle
        id="center"
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        style={{
          left: '50%',
          top: '50%',
          bottom: 'auto',
          width: 1,
          height: 1,
          minWidth: 0,
          minHeight: 0,
          border: 0,
          opacity: 0,
          pointerEvents: 'none',
          transform: 'none',
        }}
      />
      {isEntity &&
        [Position.Left, Position.Right].map((position) => (
          <Handle
            key={position}
            id={position}
            type="source"
            position={position}
            title="Drag to another entity to connect them"
            style={{ width: 14, height: 14, background: '#f59e0b', border: '2px solid white' }}
          />
        ))}
    </div>
  );
}

function Outline({
  shape,
  width: w,
  height: h,
  selected,
}: {
  shape: ChenShape;
  width: number;
  height: number;
  selected: boolean;
}) {
  const [stroke, fill] = colorsOf(shape);
  const style = {
    stroke: selected ? '#f59e0b' : stroke,
    strokeWidth: selected ? 3 : 2,
    fill,
  };
  const diamond = (inset: number) =>
    `${w / 2},${inset} ${w - inset * 1.5},${h / 2} ${w / 2},${h - inset} ${inset * 1.5},${h / 2}`;
  const box = (inset: number) => (
    <rect x={inset} y={inset} width={w - 2 * inset} height={h - 2 * inset} {...style} />
  );
  const oval = (inset: number, dash?: string) => (
    <ellipse
      cx={w / 2}
      cy={h / 2}
      rx={w / 2 - inset}
      ry={h / 2 - inset}
      strokeDasharray={dash}
      {...style}
    />
  );

  switch (shape) {
    case 'entity':
      return box(1);
    case 'weak-entity':
      return <>{box(1)}{box(6)}</>;
    case 'associative-entity':
      return <>{box(1)}<polygon points={diamond(2)} {...style} fill="#ffffff" /></>;
    case 'relationship':
      return <polygon points={diamond(1)} {...style} />;
    case 'identifying-relationship':
      return (
        <>
          <polygon points={diamond(1)} {...style} />
          <polygon points={diamond(7)} {...style} />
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

export function ChenEdgeView({
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}: EdgeProps<ChenEdge>) {
  const bend = data?.bend ?? 0;
  const length = Math.hypot(targetX - sourceX, targetY - sourceY) || 1;
  // A quadratic curve passes halfway to its control point, hence the doubling.
  const controlX = (sourceX + targetX) / 2 - ((targetY - sourceY) / length) * bend * 2;
  const controlY = (sourceY + targetY) / 2 + ((targetX - sourceX) / length) * bend * 2;
  const path = `M ${sourceX},${sourceY} Q ${controlX},${controlY} ${targetX},${targetY}`;

  return (
    <>
      <BaseEdge
        path={path}
        style={{ stroke: '#475569', strokeWidth: data?.double ? 6 : 1.75 }}
      />
      <BaseEdge
        path={path}
        style={{ stroke: '#ffffff', strokeWidth: data?.double ? 2.5 : 0 }}
        label={data?.label || undefined}
        labelX={(sourceX + targetX) / 4 + controlX / 2}
        labelY={(sourceY + targetY) / 4 + controlY / 2}
        labelStyle={{ fontSize: 14, fontWeight: 600, fill: '#0f172a' }}
        labelBgPadding={[6, 3]}
        labelBgBorderRadius={6}
      />
    </>
  );
}

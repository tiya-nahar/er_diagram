import {
  BaseEdge,
  type EdgeProps,
  type NodeProps,
} from 'reactflow';
import { chenLine, type ChenEdge, type ChenNode, type ChenShape } from '../../diagram/chen';
import { ChenOutline } from '../ChenOutline';
import { CenterHandle, ConnectDots } from './handles';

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
  const [stroke, fill] = colorsOf(shape);

  return (
    <div className="group relative" style={{ width, height }} title={label}>
      <svg
        width={width}
        height={height}
        className="absolute inset-0 overflow-visible"
        aria-hidden
      >
        <ChenOutline
          shape={shape}
          width={width}
          height={height}
          paint={{
            stroke: selected ? '#f59e0b' : stroke,
            strokeWidth: selected ? 3 : 2,
            fill,
          }}
        />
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
      <CenterHandle />
      {isEntity && <ConnectDots />}
    </div>
  );
}

export function ChenEdgeView({
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}: EdgeProps<ChenEdge>) {
  const { path, middle } = chenLine(
    { x: sourceX, y: sourceY },
    { x: targetX, y: targetY },
    data?.bend ?? 0
  );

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
        labelX={middle.x}
        labelY={middle.y}
        labelStyle={{ fontSize: 14, fontWeight: 600, fill: '#0f172a' }}
        labelBgPadding={[6, 3]}
        labelBgBorderRadius={6}
      />
    </>
  );
}

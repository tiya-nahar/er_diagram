import { BaseEdge, getSmoothStepPath, Position, type EdgeProps, type NodeProps } from 'reactflow';
import {
  HEADER_HEIGHT,
  ROW_HEIGHT,
  type CrowEdge,
  type CrowEnd,
  type CrowNode,
  type Side,
} from '../../diagram/crowsFoot';
import { useDesignStore } from '../../store/designStore';
import { CenterHandle, ConnectDots } from './handles';

export function CrowNodeView({ data, selected }: NodeProps<CrowNode>) {
  const selectedId = useDesignStore((state) => state.selectedId);
  const litId = useDesignStore((state) => state.spot?.targetId);
  const select = useDesignStore((state) => state.select);
  const { label, kind, rows, width, height } = data;

  return (
    <div style={{ width, height }} className="relative">
      <div
        className={`h-full overflow-hidden rounded-lg border-2 bg-white ${
          selected ? 'border-amber-500' : 'border-blue-700'
        }`}
      >
        <div
          title={label}
          style={{ height: HEADER_HEIGHT - 2 }}
          className="flex items-center gap-2 border-b-2 border-blue-700 bg-blue-50 px-4 text-sm font-semibold text-slate-900"
        >
          <span className="truncate">{label}</span>
          {kind !== 'strong' && (
            <span className="ml-auto shrink-0 text-xs font-medium text-slate-500">{kind}</span>
          )}
        </div>
        {rows.length === 0 && (
          <p className="px-4 text-sm text-slate-400" style={{ lineHeight: `${ROW_HEIGHT}px` }}>
            No attributes yet
          </p>
        )}
        {rows.map((row) => (
          <div
            key={row.id}
            title={row.name}
            style={{ height: ROW_HEIGHT }}
            onClick={(event) => {
              // Opens this row's own options instead of the whole table's.
              event.stopPropagation();
              select(row.selectId);
            }}
            className={`flex items-center gap-2 px-2 text-sm ${
              selectedId === row.selectId ? 'bg-amber-100' : 'hover:bg-slate-50'
            } ${litId === row.id ? 'spot-shape' : ''}`}
          >
            <span className="w-11 shrink-0 text-xs font-semibold text-blue-700">{row.marker}</span>
            <span
              className={`truncate text-slate-900 ${row.marker.startsWith('PK') ? 'font-semibold' : ''}`}
              style={{ paddingLeft: row.indent * 14 }}
            >
              {row.name}
            </span>
            <span className="ml-auto shrink-0 text-xs text-slate-500">{row.detail}</span>
          </div>
        ))}
      </div>
      <CenterHandle />
      <ConnectDots top={HEADER_HEIGHT / 2} />
    </div>
  );
}

const POSITIONS: Record<Side, Position> = {
  left: Position.Left,
  right: Position.Right,
  top: Position.Top,
  bottom: Position.Bottom,
};
const ANGLES: Record<Side, number> = { right: 0, bottom: 90, left: 180, top: 270 };

/** Drawn as if the line leaves the table to the right, then turned to fit. */
function EndMarker({ end, stroke }: { end: CrowEnd; stroke: string }) {
  const many = end.max === 'N';
  return (
    <g
      transform={`translate(${end.x} ${end.y}) rotate(${ANGLES[end.side]})`}
      stroke={stroke}
      strokeWidth={1.75}
      fill="none"
      data-end={`${end.min}${end.max}`}
    >
      {many ? <path d="M 0 -8 L 14 0 L 0 8" /> : <path d="M 9 -7 V 7" />}
      {end.min === 1 ? (
        <path d={`M ${many ? 19 : 15} -7 V 7`} />
      ) : (
        <circle cx={many ? 20 : 16} cy={0} r={5} fill="#ffffff" />
      )}
    </g>
  );
}

export function CrowEdgeView({ data }: EdgeProps<CrowEdge>) {
  const isSelected = useDesignStore((state) => state.selectedId === data?.id);
  if (!data) return null;

  const [from, to] = data.ends;
  const isLoop = from.side === to.side;
  const isAcross = from.side === 'left' || from.side === 'right';
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX: from.x,
    sourceY: from.y,
    sourcePosition: POSITIONS[from.side],
    targetX: to.x,
    targetY: to.y,
    targetPosition: POSITIONS[to.side],
    borderRadius: 8,
    offset: isLoop ? 48 : 30,
    ...(isLoop
      ? {}
      : isAcross
        ? { centerX: (from.x + to.x) / 2 + data.lane }
        : { centerY: (from.y + to.y) / 2 + data.lane }),
  });
  const stroke = isSelected ? '#f59e0b' : '#475569';

  return (
    <>
      <BaseEdge
        path={path}
        style={{
          stroke,
          strokeWidth: isSelected ? 2.5 : 1.75,
          strokeDasharray: data.identifying ? undefined : '6 4',
        }}
        label={data.label}
        labelX={labelX}
        labelY={labelY}
        labelStyle={{ fontSize: 13, fontWeight: 600, fill: '#0f172a' }}
        labelBgPadding={[6, 3]}
        labelBgBorderRadius={6}
      />
      <EndMarker end={from} stroke={stroke} />
      <EndMarker end={to} stroke={stroke} />
    </>
  );
}

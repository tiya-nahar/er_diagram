import { Handle, Position, type NodeProps } from 'reactflow';
import type { CanvasNodeData } from '../../types';

type CrowFootNodeProps = Pick<NodeProps<CanvasNodeData>, 'data' | 'selected'>;

function TableHandles({ color }: { color: string }) {
  const style = { width: 8, height: 8, background: color, border: 0 };

  return (
    <>
      <Handle type="target" position={Position.Top} style={style} />
      <Handle type="source" position={Position.Bottom} style={style} />
      <Handle type="target" position={Position.Left} style={style} />
      <Handle type="source" position={Position.Right} style={style} />
    </>
  );
}

function TableFrame({
  data,
  selected,
  dashed = false,
  doubleBorder = false,
}: CrowFootNodeProps & { dashed?: boolean; doubleBorder?: boolean }) {
  const borderColor = selected ? '#0f172a' : data.strokeColor ?? '#0f172a';
  const accent = data.accentColor ?? '#0f766e';
  const columns = String(data.fields ?? '')
    .split('\n')
    .map((field) => field.trim())
    .filter(Boolean);

  return (
    <div
      className="min-w-[200px] overflow-hidden rounded-2xl bg-white shadow-sm"
      style={{
        borderColor,
        borderWidth: data.strokeWidth ?? 2,
        borderStyle: doubleBorder ? 'double' : dashed ? 'dashed' : data.borderStyle ?? 'solid',
        boxShadow: selected ? '0 0 0 3px rgba(20, 184, 166, 0.18)' : undefined,
      }}
    >
      <div
        className="border-b px-4 py-3"
        style={{
          borderColor,
          backgroundColor: data.headerFill ?? '#ecfeff',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p
              className="text-[11px] font-semibold uppercase tracking-[0.24em]"
              style={{ color: accent }}
            >
              {doubleBorder ? 'Associative' : dashed ? 'Lookup' : 'Table'}
            </p>
            <p
              className="text-sm font-semibold"
              style={{
                color: data.textColor ?? '#0f172a',
                fontSize: data.fontSize ? `${data.fontSize}px` : undefined,
              }}
            >
              {data.label}
            </p>
          </div>
          <div
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: accent }}
          />
        </div>
      </div>

      <div className="space-y-2 px-4 py-3 text-xs" style={{ color: data.textColor ?? '#334155' }}>
        {columns.length === 0 ? (
          <p className="italic text-slate-400">Add columns in the properties panel</p>
        ) : (
          columns.map((column) => (
            <div
              key={`${data.label}-${column}`}
              className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2"
            >
              {column}
            </div>
          ))
        )}
      </div>

      <TableHandles color={borderColor} />
    </div>
  );
}

export const TableNode = (props: CrowFootNodeProps) => <TableFrame {...props} />;

export const AssociativeTableNode = (props: CrowFootNodeProps) => (
  <TableFrame {...props} doubleBorder />
);

export const LookupTableNode = (props: CrowFootNodeProps) => (
  <TableFrame {...props} dashed />
);

import type { CSSProperties } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import type { CanvasNodeData } from '../../types';

type DiagramNodeProps = Pick<NodeProps<CanvasNodeData>, 'data' | 'selected'>;

function getVisualStyles(data: CanvasNodeData, selected?: boolean): CSSProperties {
  const borderColor = selected ? '#0f172a' : data.strokeColor ?? '#0f172a';

  return {
    backgroundColor: data.fillColor ?? '#ffffff',
    color: data.textColor ?? '#0f172a',
    borderColor,
    borderWidth: data.strokeWidth ?? 2,
    borderStyle: data.borderStyle ?? 'solid',
    fontSize: data.fontSize ? `${data.fontSize}px` : undefined,
    boxShadow: selected ? '0 0 0 3px rgba(251, 191, 36, 0.35)' : undefined,
  };
}

function ConnectorHandles({ color }: { color: string }) {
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

function NodeLabel({
  data,
  className,
}: {
  data: CanvasNodeData;
  className?: string;
}) {
  const labelClasses = [
    className ?? '',
    data.underline ? 'underline' : '',
    data.dashedUnderline ? 'underline decoration-dashed' : '',
  ]
    .join(' ')
    .trim();

  return <span className={labelClasses}>{data.label}</span>;
}

export const StrongEntityNode = ({ data, selected }: DiagramNodeProps) => (
  <div
    className="flex min-h-[54px] min-w-[132px] items-center justify-center whitespace-nowrap rounded-none px-6 py-3 font-semibold"
    style={getVisualStyles(data, selected)}
  >
    <NodeLabel data={data} className="tracking-[0.01em]" />
    <ConnectorHandles color={data.strokeColor ?? '#0f172a'} />
  </div>
);

export const WeakEntityNode = ({ data, selected }: DiagramNodeProps) => (
  <div
    className="flex min-h-[54px] min-w-[132px] items-center justify-center whitespace-nowrap rounded-none border-double px-6 py-3 font-semibold"
    style={getVisualStyles({ ...data, borderStyle: 'double' }, selected)}
  >
    <NodeLabel data={data} className="tracking-[0.01em]" />
    <ConnectorHandles color={data.strokeColor ?? '#0f172a'} />
  </div>
);

export const AttributeNode = ({ data, selected }: DiagramNodeProps) => (
  <div
    className="flex min-h-[42px] min-w-[96px] items-center justify-center whitespace-nowrap rounded-full px-4 py-2"
    style={getVisualStyles(data, selected)}
  >
    <NodeLabel data={data} className="text-xs" />
    <ConnectorHandles color={data.strokeColor ?? '#0f172a'} />
  </div>
);

export const PrimaryKeyAttributeNode = ({
  data,
  selected,
}: DiagramNodeProps) => (
  <AttributeNode data={{ ...data, underline: true }} selected={selected} />
);

export const PartialKeyAttributeNode = ({
  data,
  selected,
}: DiagramNodeProps) => (
  <div
    className="flex min-h-[42px] min-w-[96px] items-center justify-center whitespace-nowrap rounded-full px-4 py-2"
    style={getVisualStyles({ ...data, borderStyle: 'dashed' }, selected)}
  >
    <NodeLabel data={{ ...data, dashedUnderline: true }} className="text-xs" />
    <ConnectorHandles color={data.strokeColor ?? '#0f172a'} />
  </div>
);

export const MultivaluedAttributeNode = ({
  data,
  selected,
}: DiagramNodeProps) => (
  <div
    className="flex min-h-[42px] min-w-[96px] items-center justify-center whitespace-nowrap rounded-full border-double px-4 py-2"
    style={getVisualStyles({ ...data, borderStyle: 'double' }, selected)}
  >
    <NodeLabel data={data} className="text-xs" />
    <ConnectorHandles color={data.strokeColor ?? '#0f172a'} />
  </div>
);

export const DerivedAttributeNode = ({ data, selected }: DiagramNodeProps) => (
  <div
    className="flex min-h-[42px] min-w-[96px] items-center justify-center whitespace-nowrap rounded-full px-4 py-2"
    style={getVisualStyles({ ...data, borderStyle: 'dashed' }, selected)}
  >
    <NodeLabel data={data} className="text-xs" />
    <ConnectorHandles color={data.strokeColor ?? '#0f172a'} />
  </div>
);

function DiamondNode({
  data,
  selected,
  identifying = false,
}: DiagramNodeProps & { identifying?: boolean }) {
  const styles = getVisualStyles(
    identifying ? { ...data, borderStyle: 'double' } : data,
    selected
  );

  return (
    <div
      className="relative flex h-[92px] w-[112px] items-center justify-center"
      style={{
        filter: selected ? 'drop-shadow(0 12px 20px rgba(15, 23, 42, 0.12))' : undefined,
      }}
    >
      <div
        className="absolute inset-0 rotate-45"
        style={styles}
      />
      <span className="relative z-10 max-w-[72px] text-center text-sm font-semibold">
        {data.label}
      </span>
      <ConnectorHandles color={data.strokeColor ?? '#0f172a'} />
    </div>
  );
}

export const RelationshipNode = (props: DiagramNodeProps) => (
  <DiamondNode {...props} />
);

export const IdentifyingRelationshipNode = (props: DiagramNodeProps) => (
  <DiamondNode {...props} identifying />
);

export const GenericShapeNode = ({ data, selected }: DiagramNodeProps) => {
  const shape = data.shape ?? 'rectangle';
  const baseStyle = getVisualStyles(data, selected);

  if (shape === 'ellipse') {
    return (
      <div
        className="flex min-h-[50px] min-w-[120px] items-center justify-center rounded-full px-5 py-3"
        style={baseStyle}
      >
        <span>{data.label}</span>
        <ConnectorHandles color={data.strokeColor ?? '#0f172a'} />
      </div>
    );
  }

  if (shape === 'diamond') {
    return <DiamondNode data={data} selected={selected} />;
  }

  if (shape === 'note') {
    return (
      <div
        className="relative flex min-h-[68px] min-w-[138px] items-center justify-center rounded-xl px-5 py-4"
        style={{
          ...baseStyle,
          backgroundColor: data.fillColor ?? '#fffbeb',
        }}
      >
        <div className="absolute right-0 top-0 h-5 w-5 rounded-bl-xl bg-white/70" />
        <span>{data.label}</span>
        <ConnectorHandles color={data.strokeColor ?? '#0f172a'} />
      </div>
    );
  }

  return (
    <div
      className="flex min-h-[50px] min-w-[120px] items-center justify-center rounded-xl px-5 py-3"
      style={baseStyle}
    >
      <span>{data.label}</span>
      <ConnectorHandles color={data.strokeColor ?? '#0f172a'} />
    </div>
  );
};

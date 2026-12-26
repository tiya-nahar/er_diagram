import { Handle, Position } from 'reactflow';

/** Invisible anchor in the middle of a shape that every line is attached to. */
export function CenterHandle() {
  return (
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
  );
}

/** Orange dots to drag from when connecting two entities. */
export function ConnectDots({ top }: { top?: number }) {
  return [Position.Left, Position.Right].map((position) => (
    <Handle
      key={position}
      id={position}
      type="source"
      position={position}
      title="Drag to another entity to connect them"
      style={{ width: 14, height: 14, background: '#f59e0b', border: '2px solid white', top }}
    />
  ));
}

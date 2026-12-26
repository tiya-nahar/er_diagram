import { useCallback, useEffect, useMemo } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  type Connection,
  type Edge,
  type Node,
  useReactFlow,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { pluginRegistry } from '../plugins';
import { useCanvasStore } from '../store/canvasStore';
import { lineStyleToDashArray } from '../store/canvasStore';
import { useCanvasSelection, useCanvasViewport } from '../store/hooks';
import { DRAG_MIME } from './LeftShapePanel';

export function InfiniteCanvas() {
  const nodes = useCanvasStore((state) => state.nodes);
  const edges = useCanvasStore((state) => state.edges);
  const addNode = useCanvasStore((state) => state.addNode);
  const updateNode = useCanvasStore((state) => state.updateNode);
  const addEdge = useCanvasStore((state) => state.addEdge);
  const deleteNode = useCanvasStore((state) => state.deleteNode);
  const deleteEdge = useCanvasStore((state) => state.deleteEdge);

  const { selectedItemId, selectItem, deselectItem } = useCanvasSelection();
  const { zoom, panX, panY, setViewport } = useCanvasViewport();

  const reactFlow = useReactFlow();
  const nodeTypes = useMemo(() => pluginRegistry.getAllNodeTypes(), []);

  const flowNodes = useMemo<Node[]>(
    () =>
      nodes.map((node) => ({
        id: node.id,
        type: node.type,
        position: node.position,
        data: node.data,
        selected: selectedItemId === node.id,
      })),
    [nodes, selectedItemId]
  );

  const flowEdges = useMemo<Edge[]>(
    () =>
      edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: edge.data.label ? String(edge.data.label) : undefined,
        data: edge.data,
        style: {
          stroke: String(edge.data.strokeColor ?? '#0f172a'),
          strokeWidth: Number(edge.data.strokeWidth ?? 2),
          strokeDasharray: lineStyleToDashArray(String(edge.data.lineStyle ?? 'solid')),
        },
        animated: edge.data.identifying === true,
      })),
    [edges]
  );

  useEffect(() => {
    reactFlow.setViewport({ x: panX, y: panY, zoom }, { duration: 120 });
  }, [panX, panY, reactFlow, zoom]);

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (connection.source && connection.target) {
        addEdge(connection.source, connection.target);
      }
    },
    [addEdge]
  );

  const handleNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      updateNode(node.id, { position: node.position });
    },
    [updateNode]
  );

  const handleSelection = useCallback(
    ({
      nodes: selectedNodes,
      edges: selectedEdges,
    }: {
      nodes: Node[];
      edges: Edge[];
    }) => {
      const nextSelection = selectedNodes[0]?.id ?? selectedEdges[0]?.id ?? null;
      selectItem(nextSelection);
    },
    [selectItem]
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();

      const shapePayload =
        event.dataTransfer.getData(DRAG_MIME) ||
        event.dataTransfer.getData('text/plain');

      if (!shapePayload) return;

      const shape = JSON.parse(shapePayload);
      const position = reactFlow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      addNode(shape, position);
    },
    [addNode, reactFlow]
  );

  const handleCanvasKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        const store = useCanvasStore.getState();
        store.deleteSelectedItem();
      }
    },
    []
  );

  useEffect(() => {
    window.addEventListener('keydown', handleCanvasKeyDown);
    return () => window.removeEventListener('keydown', handleCanvasKeyDown);
  }, [handleCanvasKeyDown]);

  return (
    <div className="relative min-h-0 overflow-hidden rounded-[32px] border border-slate-200/80 bg-white shadow-[0_18px_45px_rgba(15,23,42,0.08)]">
      <div className="absolute left-5 top-5 z-10 rounded-2xl bg-white/90 px-4 py-3 shadow-sm backdrop-blur">
        <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-slate-500">
          Infinite Canvas
        </p>
        <p className="mt-1 text-sm font-medium text-slate-700">
          Pan, zoom, snap to grid, and connect notation shapes.
        </p>
      </div>

      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        fitView
        nodesDraggable
        elementsSelectable
        selectionOnDrag
        snapToGrid
        snapGrid={[16, 16]}
        minZoom={0.3}
        maxZoom={3}
        onConnect={handleConnect}
        onNodeClick={(_, node) => selectItem(node.id)}
        onEdgeClick={(_, edge) => selectItem(edge.id)}
        onPaneClick={deselectItem}
        onSelectionChange={handleSelection}
        onNodeDragStop={handleNodeDragStop}
        onNodesDelete={(deleted) => deleted.forEach((node) => deleteNode(node.id))}
        onEdgesDelete={(deleted) => deleted.forEach((edge) => deleteEdge(edge.id))}
        onMoveEnd={(_, viewport) =>
          setViewport(viewport.x, viewport.y, viewport.zoom)
        }
        deleteKeyCode={null}
        onDrop={handleDrop}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }}
        defaultEdgeOptions={{
          style: {
            stroke: '#0f172a',
            strokeWidth: 2,
          },
        }}
      >
        <Background color="#e2e8f0" gap={16} size={1.1} />
        <Controls
          position="top-right"
          className="!rounded-2xl !border !border-slate-200 !bg-white/90 !shadow-sm"
        />
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          nodeColor={(node) =>
            selectedItemId === node.id ? '#f59e0b' : '#94a3b8'
          }
          className="!rounded-2xl !border !border-slate-200 !bg-white/90 !shadow-sm"
        />
      </ReactFlow>
    </div>
  );
}

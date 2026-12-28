import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, LayoutGrid, Plus, Trash2 } from 'lucide-react';
import ReactFlow, {
  Background,
  ConnectionMode,
  Controls,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Node,
  type NodeChange,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { v4 as uuidv4 } from 'uuid';
import {
  buildChenDiagram,
  moveChenNode,
  type Point,
  type SavedPositions,
} from '../../diagram/chen';
import {
  buildCrowDiagram,
  clearPositions,
  moveCrowNode,
} from '../../diagram/crowsFoot';
import { drawDiagram } from '../../diagram/exportImage';
import { downloadFile, fileNameOf } from '../../download';
import type { DesignModel } from '../../model';
import { useAssistantStore } from '../../store/assistant';
import { useDesignStore, type Notation } from '../../store/designStore';
import { ChenEdgeView, ChenNodeView } from './ChenShapes';
import { CrowEdgeView, CrowNodeView } from './CrowShapes';
import { Spot } from './Spot';
import { AttributeRow, EntityEditor } from './EntityEditor';
import { RelationshipEditor } from './RelationshipEditor';
import { TextField } from './fields';
import { isTyping } from './isTyping';

const nodeTypes = { chen: ChenNodeView, crow: CrowNodeView };
const edgeTypes = { chen: ChenEdgeView, crow: CrowEdgeView };

const NOTATIONS: { id: Notation; label: string }[] = [
  { id: 'chen', label: 'Chen' },
  { id: 'crow', label: "Crow's Foot" },
];

/** Both notations in one shape, so the canvas treats them the same. */
const buildDiagram = (
  notation: Notation,
  model: DesignModel,
  positions: SavedPositions
) => {
  if (notation === 'chen') {
    const diagram = buildChenDiagram(model, positions);
    return {
      ...diagram,
      move: (id: string, center: Point) =>
        moveChenNode(diagram, positions, id, center),
    };
  }
  const diagram = buildCrowDiagram(model, positions);
  return {
    ...diagram,
    move: (id: string, center: Point) =>
      moveCrowNode(diagram, positions, id, center),
  };
};

export function CanvasView() {
  // Next to the assistant, the options only take space once there is something in them.
  const showPanel = useAssistantStore((state) => !state.isOpen);
  const hasSelection = useDesignStore((state) => state.selectedId !== null);
  const isPanelOpen = showPanel || hasSelection;
  return (
    <div
      className={`grid h-full gap-4 ${
        isPanelOpen ? 'grid-cols-[minmax(0,1fr)_22rem]' : 'grid-cols-[minmax(0,1fr)]'
      }`}
    >
      <ReactFlowProvider>
        <Diagram />
      </ReactFlowProvider>
      {isPanelOpen && <SidePanel />}
    </div>
  );
}

function Diagram() {
  const model = useDesignStore((state) => state.model);
  const positions = useDesignStore((state) => state.positions);
  const selectedId = useDesignStore((state) => state.selectedId);
  const notation = useDesignStore((state) => state.notation);
  const litId = useDesignStore((state) => state.spot?.targetId);
  const { run, select, setPositions, setNotation, removeSelected } =
    useDesignStore.getState();
  const { fitView } = useReactFlow();

  // Positions while a shape is being dragged; saved once it is dropped.
  const [dragged, setDragged] = useState<SavedPositions | null>(null);
  const diagram = useMemo(
    () => buildDiagram(notation, model, dragged ?? positions),
    [notation, model, positions, dragged]
  );

  const nodes = useMemo<Node[]>(
    () =>
      diagram.nodes.map((node) => ({
        id: node.id,
        type: notation,
        data: node,
        selected: node.id === selectedId,
        className: node.id === litId ? 'spot-shape' : undefined,
        // Known sizes let the view fit new shapes before they are measured.
        width: node.width,
        height: node.height,
        position: {
          x: node.center.x - node.width / 2,
          y: node.center.y - node.height / 2,
        },
      })),
    [diagram, notation, selectedId, litId]
  );
  const edges = useMemo(
    () =>
      diagram.edges.map((edge) => ({
        id: edge.id,
        type: notation,
        source: edge.source,
        target: edge.target,
        sourceHandle: 'center',
        targetHandle: 'center',
        data: edge,
        className: edge.id === litId ? 'spot-shape' : undefined,
      })),
    [diagram, notation, litId]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      if (event.key === 'Delete' || event.key === 'Backspace') removeSelected();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [removeSelected]);

  const onNodesChange = (changes: NodeChange[]) => {
    changes.forEach((change) => {
      if (change.type !== 'position' || !change.position) return;
      const node = diagram.nodes.find((n) => n.id === change.id);
      if (!node) return;
      setDragged(
        diagram.move(node.id, {
          x: change.position.x + node.width / 2,
          y: change.position.y + node.height / 2,
        })
      );
    });
  };

  // An effect, because the view can only fit shapes React Flow already has.
  const [arrangeCount, setArrangeCount] = useState(0);
  const shapeCount = model.entities.length + model.relationships.length;
  const isAssistantOpen = useAssistantStore((state) => state.isOpen);
  useEffect(() => {
    // The assistant changes the width, which React Flow notices a moment later.
    const timer = setTimeout(
      () => fitView({ padding: 0.15, maxZoom: 1.2, duration: 300 }),
      50
    );
    return () => clearTimeout(timer);
  }, [shapeCount, arrangeCount, notation, isAssistantOpen, fitView]);

  const [download, setDownload] = useState<'ready' | 'busy' | 'failed'>('ready');

  const downloadAs = async (format: 'png' | 'pdf') => {
    const viewport = document.querySelector<HTMLElement>('.react-flow__viewport');
    if (!viewport) return;
    setDownload('busy');
    // The selected shape is drawn in orange, which does not belong in the file.
    const selected = selectedId;
    select(null);
    try {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const file = await drawDiagram(viewport, diagram.nodes, format);
      const suffix = notation === 'chen' ? 'chen' : 'crows_foot';
      downloadFile(file, `${fileNameOf(model.name)}_${suffix}.${format}`);
      setDownload('ready');
    } catch {
      setDownload('failed');
    }
    select(selected);
  };

  const addEntity = () => {
    const names = new Set(model.entities.map((e) => e.name.toLowerCase()));
    let name = 'New entity';
    for (let n = 2; names.has(name.toLowerCase()); n += 1) name = `New entity ${n}`;

    const id = uuidv4();
    if (run({ type: 'createEntity', id, name })) select(id);
  };

  // Where a connecting drag began, until it has made a connection.
  const connectingFrom = useRef<string | null>(null);

  const connect = ({ source, target }: Connection) => {
    connectingFrom.current = null;
    if (!source || !target || source === target) return;
    const id = uuidv4();
    if (
      run({
        type: 'createRelationship',
        id,
        name: 'relates to',
        participants: [
          { entityId: source, multiplicity: '1' },
          { entityId: target, multiplicity: 'N' },
        ],
      })
    ) {
      select(id);
    }
  };

  return (
    <div
      className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white"
      onPointerDownCapture={() => {
        // The canvas keeps focus where it was, so finish any edit in the panel.
        if (isTyping(document.activeElement)) {
          (document.activeElement as HTMLElement).blur();
        }
      }}
    >
      <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex flex-wrap items-start justify-between gap-2 *:pointer-events-auto">
        <div className="flex flex-wrap gap-2">
          <CanvasButton onClick={addEntity}>
            <Plus size={16} /> Add entity
          </CanvasButton>
          <CanvasButton
            onClick={() => {
              setPositions(clearPositions(positions, notation));
              setArrangeCount((count) => count + 1);
            }}
          >
            <LayoutGrid size={16} /> Auto arrange
          </CanvasButton>
          {diagram.nodes.length > 0 &&
            (['png', 'pdf'] as const).map((format) => (
              <CanvasButton
                key={format}
                label={`Download as ${format.toUpperCase()}`}
                disabled={download === 'busy'}
                onClick={() => downloadAs(format)}
              >
                <Download size={16} /> {format.toUpperCase()}
              </CanvasButton>
            ))}
          {download === 'failed' && (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              The diagram could not be downloaded.
            </p>
          )}
        </div>
        <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          {NOTATIONS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={notation === id}
              onClick={() => setNotation(id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                notation === id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={() => {
          if (dragged) setPositions(dragged);
          setDragged(null);
        }}
        onNodeClick={(_event, node) => select(node.id)}
        onEdgeClick={(_event, edge) =>
          // A Chen line ends at the relationship or attribute it belongs to; a
          // Crow's Foot line is the relationship.
          select(notation === 'chen' ? edge.target : edge.id)
        }
        onPaneClick={() => select(null)}
        onConnect={connect}
        onConnectStart={(_event, { nodeId }) => {
          connectingFrom.current = nodeId;
        }}
        onConnectEnd={(event) => {
          // Dropping anywhere on an entity counts, not only near its dots.
          const source = connectingFrom.current;
          connectingFrom.current = null;
          const target =
            event.target instanceof Element
              ? event.target.closest('.react-flow__node')?.getAttribute('data-id')
              : null;
          if (source && target && model.entities.some((e) => e.id === target)) {
            connect({ source, target, sourceHandle: null, targetHandle: null });
          }
        }}
        connectionMode={ConnectionMode.Loose}
        connectionRadius={70}
        deleteKeyCode={null}
        edgesFocusable={false}
        minZoom={0.2}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 1.2 }}
      >
        <Background color="#e2e8f0" gap={20} />
        <Controls showInteractive={false} position="bottom-left" />
      </ReactFlow>

      {model.entities.length === 0 && (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-slate-500">
          Your diagram will appear here. Start in the form, or add an entity.
        </p>
      )}
    </div>
  );
}

function CanvasButton({
  label,
  disabled,
  onClick,
  children,
}: {
  /** For buttons whose text alone does not say what they do. */
  label?: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function SidePanel() {
  const model = useDesignStore((state) => state.model);
  const selectedId = useDesignStore((state) => state.selectedId);
  const run = useDesignStore((state) => state.run);
  const remove = useDesignStore((state) => state.remove);
  const select = useDesignStore((state) => state.select);

  const entity = model.entities.find((e) => e.id === selectedId);
  const owner = model.entities.find((e) =>
    e.attributes.some((a) => a.id === selectedId)
  );
  const attribute = owner?.attributes.find((a) => a.id === selectedId);
  const relationship = model.relationships.find((r) => r.id === selectedId);

  return (
    <aside className="overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5">
      {entity && (
        <div key={entity.id} className="space-y-4">
          <PanelHeader
            what="Entity"
            onDelete={() => remove({ type: 'deleteEntity', entityId: entity.id })}
          />
          <Spot id={entity.id} part="name">
            <TextField
              label="Entity name"
              className="w-full font-semibold"
              value={entity.name}
              onSave={(name) =>
                run({ type: 'updateEntity', entityId: entity.id, name })
              }
            />
          </Spot>
          <EntityEditor entity={entity} onOpenRelationship={select} />
        </div>
      )}
      {owner && attribute && (
        <div key={attribute.id} className="space-y-4">
          <PanelHeader what="Attribute" />
          <AttributeRow entity={owner} attribute={attribute} />
          <button
            type="button"
            onClick={() => select(owner.id)}
            className="text-sm font-semibold underline decoration-amber-400 decoration-2 underline-offset-4"
          >
            Open {owner.name}
          </button>
        </div>
      )}
      {relationship && (
        <div key={relationship.id} className="space-y-4">
          <PanelHeader
            what="Relationship"
            onDelete={() =>
              remove({ type: 'deleteRelationship', relationshipId: relationship.id })
            }
          />
          <Spot id={relationship.id} part="name">
            <TextField
              label="Relationship name"
              className="w-full font-semibold"
              value={relationship.name}
              onSave={(name) =>
                run({
                  type: 'updateRelationship',
                  relationshipId: relationship.id,
                  name,
                })
              }
            />
          </Spot>
          <RelationshipEditor relationship={relationship} />
        </div>
      )}
      {!entity && !attribute && !relationship && (
        <div className="space-y-3 text-sm leading-6 text-slate-500">
          <p className="font-semibold text-slate-900">Make small changes here</p>
          <p>Click a shape or line to see its options.</p>
          <p>Drag a shape to move it.</p>
          <p>
            To connect two entities, click one and use Relationships, or drag
            from its orange dot to the other.
          </p>
          <p>Press Delete to remove the selected shape.</p>
        </div>
      )}
    </aside>
  );
}

function PanelHeader({ what, onDelete }: { what: string; onDelete?: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <p className="text-sm font-semibold text-amber-600">{what}</p>
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="flex items-center gap-1.5 rounded-xl px-2 py-1 text-sm text-slate-500 transition hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 size={15} /> Delete
        </button>
      )}
    </div>
  );
}

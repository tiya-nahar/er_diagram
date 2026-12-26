import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import { getLayoutedElements } from '../utils/layout';
import { pluginRegistry } from '../plugins';
import type {
  CanvasEdge,
  CanvasNode,
  DiagramDocument,
  HistoryState,
  Shape,
} from '../types';

const MAX_HISTORY = 50;
const DEFAULT_PLUGIN_ID = 'chen';

const cloneState = <T,>(value: T): T =>
  typeof structuredClone === 'function'
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value));

const createSnapshot = (
  state: Pick<
    CanvasStoreState,
    | 'nodes'
    | 'edges'
    | 'selectedItemId'
    | 'activePlugin'
    | 'zoom'
    | 'panX'
    | 'panY'
  >
): HistoryState => ({
  nodes: cloneState(state.nodes),
  edges: cloneState(state.edges),
  selectedItemId: state.selectedItemId,
  activePlugin: state.activePlugin,
  zoom: state.zoom,
  panX: state.panX,
  panY: state.panY,
});

const INITIAL_HISTORY_STATE: HistoryState = {
  nodes: [],
  edges: [],
  selectedItemId: null,
  activePlugin: DEFAULT_PLUGIN_ID,
  zoom: 1,
  panX: 0,
  panY: 0,
};

const resolveActivePlugin = (pluginId?: string) =>
  pluginRegistry.getPlugin(pluginId ?? DEFAULT_PLUGIN_ID)?.id ?? DEFAULT_PLUGIN_ID;

const lineStyleToDashArray = (lineStyle?: string) => {
  if (lineStyle === 'dashed') return '8 4';
  if (lineStyle === 'dotted') return '2 6';
  return undefined;
};

export interface CanvasStoreState {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  activePlugin: string;
  selectedItemId: string | null;
  history: HistoryState[];
  historyIndex: number;
  zoom: number;
  panX: number;
  panY: number;

  addNode: (shape: Shape, position: { x: number; y: number }) => void;
  deleteNode: (id: string) => void;
  updateNode: (
    id: string,
    patch: Partial<CanvasNode>,
    recordHistory?: boolean
  ) => void;

  addEdge: (source: string, target: string) => void;
  deleteEdge: (id: string) => void;
  updateEdge: (
    id: string,
    patch: Partial<CanvasEdge>,
    recordHistory?: boolean
  ) => void;

  selectItem: (id: string | null) => void;
  deselectItem: () => void;
  deleteSelectedItem: () => void;

  switchPlugin: (pluginId: string) => void;

  undo: () => void;
  redo: () => void;
  recordHistory: () => void;
  clearHistory: () => void;

  setZoom: (zoom: number) => void;
  setViewport: (panX: number, panY: number, zoom: number) => void;

  importJSON: (json: string) => void;
  exportJSON: () => string;
  autoLayout: () => void;
  clear: () => void;
}

export const useCanvasStore = create<CanvasStoreState>((set, get) => ({
  nodes: [],
  edges: [],
  activePlugin: DEFAULT_PLUGIN_ID,
  selectedItemId: null,
  history: [INITIAL_HISTORY_STATE],
  historyIndex: 0,
  zoom: 1,
  panX: 0,
  panY: 0,

  recordHistory: () => {
    const snapshot = createSnapshot(get());

    set((state) => {
      const nextHistory = state.history.slice(0, state.historyIndex + 1);
      const previousSnapshot = nextHistory[nextHistory.length - 1];

      if (
        previousSnapshot &&
        JSON.stringify(previousSnapshot) === JSON.stringify(snapshot)
      ) {
        return state;
      }

      nextHistory.push(snapshot);

      if (nextHistory.length > MAX_HISTORY) {
        nextHistory.shift();
      }

      return {
        history: nextHistory,
        historyIndex: nextHistory.length - 1,
      };
    });
  },

  clearHistory: () => {
    const snapshot = createSnapshot(get());
    set({
      history: [snapshot],
      historyIndex: 0,
    });
  },

  undo: () => {
    const { history, historyIndex } = get();
    if (historyIndex === 0) return;

    const snapshot = history[historyIndex - 1];
    set({
      nodes: cloneState(snapshot.nodes),
      edges: cloneState(snapshot.edges),
      selectedItemId: snapshot.selectedItemId,
      activePlugin: snapshot.activePlugin,
      zoom: snapshot.zoom,
      panX: snapshot.panX,
      panY: snapshot.panY,
      historyIndex: historyIndex - 1,
    });
  },

  redo: () => {
    const { history, historyIndex } = get();
    if (historyIndex >= history.length - 1) return;

    const snapshot = history[historyIndex + 1];
    set({
      nodes: cloneState(snapshot.nodes),
      edges: cloneState(snapshot.edges),
      selectedItemId: snapshot.selectedItemId,
      activePlugin: snapshot.activePlugin,
      zoom: snapshot.zoom,
      panX: snapshot.panX,
      panY: snapshot.panY,
      historyIndex: historyIndex + 1,
    });
  },

  addNode: (shape, position) => {
    const { activePlugin, nodes } = get();
    const plugin = pluginRegistry.getPlugin(activePlugin);

    const nextNode: CanvasNode = {
      id: uuidv4(),
      type: shape.id,
      pluginId: activePlugin,
      position,
      data: {
        ...(plugin?.defaultNodeStyles ?? {}),
        ...shape.defaultData,
      },
    };

    set({
      nodes: [...nodes, nextNode],
      selectedItemId: nextNode.id,
    });

    get().recordHistory();
  },

  deleteNode: (id) => {
    set((state) => ({
      nodes: state.nodes.filter((node) => node.id !== id),
      edges: state.edges.filter(
        (edge) => edge.source !== id && edge.target !== id
      ),
      selectedItemId: state.selectedItemId === id ? null : state.selectedItemId,
    }));

    get().recordHistory();
  },

  updateNode: (id, patch, shouldRecord = true) => {
    set((state) => ({
      nodes: state.nodes.map((node) =>
        node.id === id
          ? {
              ...node,
              ...patch,
              data: patch.data
                ? {
                    ...node.data,
                    ...patch.data,
                  }
                : node.data,
            }
          : node
      ),
    }));

    if (shouldRecord) {
      get().recordHistory();
    }
  },

  addEdge: (source, target) => {
    const { edges, nodes, activePlugin } = get();
    if (source === target) return;
    if (edges.some((edge) => edge.source === source && edge.target === target)) {
      return;
    }

    const plugin = pluginRegistry.getPlugin(activePlugin);
    const sourceNode = nodes.find((node) => node.id === source);
    const targetNode = nodes.find((node) => node.id === target);

    if (plugin?.validators?.canConnect?.(sourceNode, targetNode) === false) {
      return;
    }

    const nextEdge: CanvasEdge = {
      id: uuidv4(),
      source,
      target,
      pluginId: activePlugin,
      data: {
        ...(plugin?.defaultEdgeStyles ?? {}),
      },
    };

    set({
      edges: [...edges, nextEdge],
      selectedItemId: nextEdge.id,
    });

    get().recordHistory();
  },

  deleteEdge: (id) => {
    set((state) => ({
      edges: state.edges.filter((edge) => edge.id !== id),
      selectedItemId: state.selectedItemId === id ? null : state.selectedItemId,
    }));

    get().recordHistory();
  },

  updateEdge: (id, patch, shouldRecord = true) => {
    set((state) => ({
      edges: state.edges.map((edge) =>
        edge.id === id
          ? {
              ...edge,
              ...patch,
              data: patch.data
                ? {
                    ...edge.data,
                    ...patch.data,
                  }
                : edge.data,
            }
          : edge
      ),
    }));

    if (shouldRecord) {
      get().recordHistory();
    }
  },

  selectItem: (id) => {
    set({ selectedItemId: id });
  },

  deselectItem: () => {
    set({ selectedItemId: null });
  },

  deleteSelectedItem: () => {
    const { selectedItemId, nodes, edges } = get();
    if (!selectedItemId) return;

    if (nodes.some((node) => node.id === selectedItemId)) {
      get().deleteNode(selectedItemId);
      return;
    }

    if (edges.some((edge) => edge.id === selectedItemId)) {
      get().deleteEdge(selectedItemId);
    }
  },

  switchPlugin: (pluginId) => {
    const resolvedPluginId = resolveActivePlugin(pluginId);
    if (resolvedPluginId === get().activePlugin) return;

    set({
      activePlugin: resolvedPluginId,
      nodes: [],
      edges: [],
      selectedItemId: null,
      panX: 0,
      panY: 0,
      zoom: 1,
    });

    get().recordHistory();
  },

  setZoom: (zoom) => {
    set((state) => ({
      zoom: Math.min(3, Math.max(0.3, zoom)),
      panX: state.panX,
      panY: state.panY,
    }));
  },

  setViewport: (panX, panY, zoom) => {
    set({
      panX,
      panY,
      zoom: Math.min(3, Math.max(0.3, zoom)),
    });
  },

  importJSON: (json) => {
    try {
      const parsed = JSON.parse(json) as Partial<DiagramDocument>;
      const pluginId = resolveActivePlugin(parsed.activePlugin);

      set({
        nodes: cloneState(parsed.nodes ?? []),
        edges: cloneState(parsed.edges ?? []),
        activePlugin: pluginId,
        selectedItemId: null,
        panX: parsed.viewport?.x ?? 0,
        panY: parsed.viewport?.y ?? 0,
        zoom: parsed.viewport?.zoom ?? 1,
      });

      get().clearHistory();
    } catch (error) {
      console.error('Failed to import diagram JSON', error);
    }
  },

  exportJSON: () => {
    const { nodes, edges, activePlugin, panX, panY, zoom } = get();
    const document: DiagramDocument = {
      version: 1,
      activePlugin,
      nodes,
      edges,
      viewport: {
        x: panX,
        y: panY,
        zoom,
      },
    };

    return JSON.stringify(document, null, 2);
  },

  autoLayout: () => {
    const { nodes, edges } = get();
    if (nodes.length < 2) return;

    const layouted = getLayoutedElements(
      nodes.map((node) => ({
        id: node.id,
        position: node.position,
        data: node.data,
        width:
          typeof node.data.width === 'number'
            ? node.data.width
            : Number(node.data.width) || 160,
        height:
          typeof node.data.height === 'number'
            ? node.data.height
            : Number(node.data.height) || 90,
      })),
      edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
      }))
    );

    const nextNodes = nodes.map((node) => {
      const match = layouted.nodes.find((layoutNode) => layoutNode.id === node.id);
      return match
        ? {
            ...node,
            position: match.position,
          }
        : node;
    });

    set({ nodes: nextNodes });
    get().recordHistory();
  },

  clear: () => {
    set({
      nodes: [],
      edges: [],
      selectedItemId: null,
      panX: 0,
      panY: 0,
      zoom: 1,
    });

    get().clearHistory();
  },
}));

export { lineStyleToDashArray };

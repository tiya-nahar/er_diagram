import { shallow } from 'zustand/shallow';
import { useCanvasStore } from './canvasStore';

export const useCanvasHistory = () =>
  useCanvasStore(
    (state) => ({
      undo: state.undo,
      redo: state.redo,
      historyIndex: state.historyIndex,
      historyLength: state.history.length,
    }),
    shallow
  );

export const useCanvasViewport = () =>
  useCanvasStore(
    (state) => ({
      zoom: state.zoom,
      panX: state.panX,
      panY: state.panY,
      setZoom: state.setZoom,
      setViewport: state.setViewport,
      autoLayout: state.autoLayout,
    }),
    shallow
  );

export const useCanvasSelection = () =>
  useCanvasStore(
    (state) => ({
      selectedItemId: state.selectedItemId,
      selectItem: state.selectItem,
      deselectItem: state.deselectItem,
      deleteSelectedItem: state.deleteSelectedItem,
    }),
    shallow
  );

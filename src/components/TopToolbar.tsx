import type { ReactNode } from 'react';
import { useEffect } from 'react';
import {
  Download,
  LayoutGrid,
  Redo2,
  Sparkles,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { pluginRegistry } from '../plugins';
import { useCanvasStore } from '../store/canvasStore';
import { useCanvasHistory, useCanvasViewport } from '../store/hooks';

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

export function TopToolbar() {
  const activePlugin = useCanvasStore((state) => state.activePlugin);
  const nodeCount = useCanvasStore((state) => state.nodes.length);
  const edgeCount = useCanvasStore((state) => state.edges.length);
  const exportJSON = useCanvasStore((state) => state.exportJSON);
  const importJSON = useCanvasStore((state) => state.importJSON);
  const switchPlugin = useCanvasStore((state) => state.switchPlugin);

  const { undo, redo, historyIndex, historyLength } = useCanvasHistory();
  const { zoom, setZoom, autoLayout } = useCanvasViewport();

  const plugins = pluginRegistry.listPlugins();
  const activePluginMeta = pluginRegistry.getPlugin(activePlugin);
  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < historyLength - 1;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;

      const modifier = event.ctrlKey || event.metaKey;
      if (!modifier) return;

      if (event.key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
        return;
      }

      if (event.key === 'y' || (event.key === 'z' && event.shiftKey)) {
        event.preventDefault();
        redo();
        return;
      }

      if (event.key === '=' || event.key === '+') {
        event.preventDefault();
        setZoom(zoom + 0.1);
        return;
      }

      if (event.key === '-') {
        event.preventDefault();
        setZoom(zoom - 0.1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [redo, setZoom, undo, zoom]);

  const handleExport = () => {
    const payload = exportJSON();
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `diagram_${Date.now()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          importJSON(reader.result);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const handlePluginChange = (pluginId: string) => {
    if (pluginId === activePlugin) return;

    if ((nodeCount > 0 || edgeCount > 0) && !window.confirm('Switch notation and clear the current canvas? You can undo this action.')) {
      return;
    }

    switchPlugin(pluginId);
  };

  return (
    <div className="rounded-[28px] border border-slate-200/80 bg-white/90 px-5 py-4 shadow-[0_18px_45px_rgba(15,23,42,0.08)] backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-slate-900 px-4 py-3 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-amber-300">
              ER Genie
            </p>
            <p className="text-sm font-medium text-slate-200">
              Infinite workspace architecture
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
              Active Notation
            </p>
            <p className="text-sm font-semibold text-slate-900">
              {activePluginMeta?.name ?? activePlugin}
            </p>
            <p className="text-xs text-slate-500">
              {activePluginMeta?.description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToolbarButton
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            icon={<Undo2 size={18} />}
            label="Undo"
          />
          <ToolbarButton
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            icon={<Redo2 size={18} />}
            label="Redo"
          />
          <ToolbarButton
            onClick={() => setZoom(zoom - 0.1)}
            title="Zoom out"
            icon={<ZoomOut size={18} />}
            label="Zoom Out"
          />
          <button
            onClick={() => setZoom(1)}
            className="min-w-16 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            title="Reset zoom"
          >
            {Math.round(zoom * 100)}%
          </button>
          <ToolbarButton
            onClick={() => setZoom(zoom + 0.1)}
            title="Zoom in"
            icon={<ZoomIn size={18} />}
            label="Zoom In"
          />
          <ToolbarButton
            onClick={autoLayout}
            title="Auto layout"
            icon={<LayoutGrid size={18} />}
            label="Auto Layout"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2">
            <span className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
              Plugin
            </span>
            <select
              value={activePlugin}
              onChange={(event) => handlePluginChange(event.target.value)}
              className="bg-transparent text-sm font-semibold text-slate-900 outline-none"
            >
              {plugins.map((plugin) => (
                <option key={plugin.id} value={plugin.id}>
                  {plugin.name}
                </option>
              ))}
            </select>
          </label>

          <ToolbarButton
            onClick={handleExport}
            title="Export JSON"
            icon={<Download size={18} />}
            label="Export"
          />
          <ToolbarButton
            onClick={handleImport}
            title="Import JSON"
            icon={<Upload size={18} />}
            label="Import"
          />
          <button
            className="inline-flex items-center gap-2 rounded-2xl bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-amber-300"
            title="AI generation placeholder"
            type="button"
          >
            <Sparkles size={18} />
            AI Generate
          </button>
        </div>
      </div>
    </div>
  );
}

function ToolbarButton({
  onClick,
  icon,
  label,
  title,
  disabled = false,
}: {
  onClick: () => void;
  icon: ReactNode;
  label: string;
  title: string;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
      type="button"
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { pluginRegistry } from '../plugins';
import { useCanvasStore } from '../store/canvasStore';
import type { Shape, ShapePreview } from '../types';

const DRAG_MIME = 'application/x-er-genie-shape';

export function LeftShapePanel() {
  const activePlugin = useCanvasStore((state) => state.activePlugin);
  const [selectedCategory, setSelectedCategory] = useState('');

  const plugin = pluginRegistry.getPlugin(activePlugin);
  const categories = plugin?.shapeLibrary.categories ?? [];

  useEffect(() => {
    setSelectedCategory(categories[0]?.name ?? '');
  }, [activePlugin, categories]);

  const visibleShapes = useMemo(() => {
    if (!plugin || !selectedCategory) return [];

    const category = plugin.shapeLibrary.categories.find(
      (item) => item.name === selectedCategory
    );

    return (category?.shapes ?? [])
      .map((shapeId) => pluginRegistry.getShape(activePlugin, shapeId))
      .filter(Boolean) as Shape[];
  }, [activePlugin, plugin, selectedCategory]);

  const onDragStart = (event: React.DragEvent, shape: Shape) => {
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData(DRAG_MIME, JSON.stringify(shape));
  };

  return (
    <aside className="flex min-h-0 flex-col overflow-hidden rounded-[28px] border border-slate-200/80 bg-white/90 shadow-[0_16px_40px_rgba(15,23,42,0.06)] backdrop-blur">
      <div className="border-b border-slate-200 px-5 py-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-slate-500">
          Shape Library
        </p>
        <h2 className="mt-2 text-lg font-semibold text-slate-900">
          {plugin?.name ?? activePlugin}
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          {plugin?.description ?? 'Select a plugin to load its notation library.'}
        </p>
      </div>

      <div className="border-b border-slate-200 px-3 py-3">
        <div className="flex flex-wrap gap-2">
          {categories.map((category) => (
            <button
              key={category.name}
              onClick={() => setSelectedCategory(category.name)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                selectedCategory === category.name
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
              type="button"
            >
              {category.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid flex-1 gap-3 overflow-y-auto p-4">
        {visibleShapes.map((shape) => (
          <button
            key={shape.id}
            draggable
            onDragStart={(event) => onDragStart(event, shape)}
            type="button"
            className="group rounded-3xl border border-slate-200 bg-[linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)] p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
          >
            <div className="flex items-start gap-3">
              <ShapePreviewBadge preview={shape.icon} />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  {shape.label}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {shape.description ?? 'Drag onto the canvas'}
                </p>
                <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-amber-600">
                  Drag to place
                </p>
              </div>
            </div>
          </button>
        ))}

        {visibleShapes.length === 0 && (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            No shapes are available in this category yet.
          </div>
        )}
      </div>
    </aside>
  );
}

function ShapePreviewBadge({ preview }: { preview: ShapePreview }) {
  const accent = preview.accent ?? '#0f172a';

  return (
    <div
      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border bg-white"
      style={{ borderColor: `${accent}33` }}
    >
      {renderPreview(preview, accent)}
    </div>
  );
}

function renderPreview(preview: ShapePreview, accent: string) {
  const baseBorder = {
    borderColor: accent,
  };

  switch (preview.variant) {
    case 'entity':
      return <div className="h-8 w-11 rounded-sm border-2" style={baseBorder} />;
    case 'weak-entity':
      return (
        <div className="rounded-sm border-2 p-[3px]" style={baseBorder}>
          <div className="h-6 w-9 rounded-sm border-2" style={baseBorder} />
        </div>
      );
    case 'relationship':
      return <div className="h-8 w-8 rotate-45 border-2" style={baseBorder} />;
    case 'identifying-relationship':
      return (
        <div className="rotate-45 border-2 p-[3px]" style={baseBorder}>
          <div className="h-6 w-6 border-2" style={baseBorder} />
        </div>
      );
    case 'attribute':
      return <div className="h-8 w-12 rounded-full border-2" style={baseBorder} />;
    case 'primary-key':
      return (
        <div className="h-8 w-12 rounded-full border-2" style={baseBorder}>
          <div className="mx-auto mt-5 h-[2px] w-7 rounded-full" style={{ backgroundColor: accent }} />
        </div>
      );
    case 'partial-key':
      return (
        <div className="h-8 w-12 rounded-full border-2 border-dashed" style={baseBorder}>
          <div className="mx-auto mt-5 h-[2px] w-7 rounded-full border-b border-dashed" style={baseBorder} />
        </div>
      );
    case 'multivalued-attribute':
      return (
        <div className="rounded-full border-2 p-[3px]" style={baseBorder}>
          <div className="h-6 w-10 rounded-full border-2" style={baseBorder} />
        </div>
      );
    case 'derived-attribute':
      return <div className="h-8 w-12 rounded-full border-2 border-dashed" style={baseBorder} />;
    case 'table':
    case 'associative-table':
    case 'lookup-table':
      return (
        <div
          className={`w-11 overflow-hidden rounded-lg border-2 ${
            preview.variant === 'lookup-table' ? 'border-dashed' : ''
          } ${preview.variant === 'associative-table' ? 'border-double' : ''}`}
          style={baseBorder}
        >
          <div className="h-2.5" style={{ backgroundColor: accent }} />
          <div className="space-y-1 px-1.5 py-1.5">
            <div className="h-1 rounded-full bg-slate-200" />
            <div className="h-1 rounded-full bg-slate-200" />
            <div className="h-1 rounded-full bg-slate-200" />
          </div>
        </div>
      );
    default:
      return <div className="h-8 w-8 rounded-xl border-2" style={baseBorder} />;
  }
}

export { DRAG_MIME };

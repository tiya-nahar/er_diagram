import type { ReactNode } from 'react';
import { Trash2, X } from 'lucide-react';
import { pluginRegistry } from '../plugins';
import { useCanvasStore } from '../store/canvasStore';
import type {
  CanvasEdge,
  CanvasNode,
  PropertyFieldDefinition,
} from '../types';

const COMMON_NODE_FIELDS: PropertyFieldDefinition[] = [
  { key: 'label', label: 'Label', type: 'text', placeholder: 'Enter label' },
  { key: 'fillColor', label: 'Fill Color', type: 'color' },
  { key: 'strokeColor', label: 'Border Color', type: 'color' },
  { key: 'textColor', label: 'Text Color', type: 'color' },
  {
    key: 'borderStyle',
    label: 'Border Style',
    type: 'select',
    options: [
      { label: 'Solid', value: 'solid' },
      { label: 'Dashed', value: 'dashed' },
      { label: 'Dotted', value: 'dotted' },
      { label: 'Double', value: 'double' },
    ],
  },
  { key: 'strokeWidth', label: 'Border Width', type: 'number', min: 1, max: 8, step: 1 },
  { key: 'fontSize', label: 'Font Size', type: 'number', min: 10, max: 28, step: 1 },
];

const COMMON_EDGE_FIELDS: PropertyFieldDefinition[] = [
  { key: 'label', label: 'Label', type: 'text', placeholder: 'Optional connection label' },
  { key: 'strokeColor', label: 'Line Color', type: 'color' },
  {
    key: 'lineStyle',
    label: 'Line Style',
    type: 'select',
    options: [
      { label: 'Solid', value: 'solid' },
      { label: 'Dashed', value: 'dashed' },
      { label: 'Dotted', value: 'dotted' },
    ],
  },
  { key: 'strokeWidth', label: 'Line Width', type: 'number', min: 1, max: 8, step: 1 },
];

export function RightPropertiesPanel() {
  const selectedItemId = useCanvasStore((state) => state.selectedItemId);
  const nodes = useCanvasStore((state) => state.nodes);
  const edges = useCanvasStore((state) => state.edges);
  const deselectItem = useCanvasStore((state) => state.deselectItem);
  const deleteNode = useCanvasStore((state) => state.deleteNode);
  const deleteEdge = useCanvasStore((state) => state.deleteEdge);
  const updateNode = useCanvasStore((state) => state.updateNode);
  const updateEdge = useCanvasStore((state) => state.updateEdge);

  const node = nodes.find((item) => item.id === selectedItemId);
  const edge = edges.find((item) => item.id === selectedItemId);
  const plugin = pluginRegistry.getPlugin(node?.pluginId ?? edge?.pluginId ?? '');

  return (
    <aside className="flex min-h-0 flex-col overflow-hidden rounded-[28px] border border-slate-200/80 bg-white/90 shadow-[0_16px_40px_rgba(15,23,42,0.06)] backdrop-blur">
      <div className="flex items-start justify-between border-b border-slate-200 px-5 py-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-slate-500">
            Inspector
          </p>
          <h2 className="mt-2 text-lg font-semibold text-slate-900">
            {node ? 'Node Properties' : edge ? 'Edge Properties' : 'Properties'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {plugin?.name ? `${plugin.name} plugin metadata` : 'Select an element to edit it.'}
          </p>
        </div>

        {selectedItemId && (
          <button
            onClick={deselectItem}
            className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
            type="button"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {!node && !edge ? (
        <div className="flex flex-1 items-center justify-center px-6 text-center text-sm leading-6 text-slate-500">
          Select a node or connector on the canvas to edit labels, visual style, and notation-specific details.
        </div>
      ) : (
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {node && (
            <NodeInspector
              node={node}
              onUpdate={updateNode}
              onDelete={deleteNode}
              pluginFields={plugin?.inspectors?.nodeFields ?? []}
            />
          )}

          {edge && (
            <EdgeInspector
              edge={edge}
              onUpdate={updateEdge}
              onDelete={deleteEdge}
              pluginFields={plugin?.inspectors?.edgeFields ?? []}
            />
          )}
        </div>
      )}
    </aside>
  );
}

function NodeInspector({
  node,
  onUpdate,
  onDelete,
  pluginFields,
}: {
  node: CanvasNode;
  onUpdate: (id: string, patch: Partial<CanvasNode>) => void;
  onDelete: (id: string) => void;
  pluginFields: PropertyFieldDefinition[];
}) {
  const plugin = pluginRegistry.getPlugin(node.pluginId);
  const shape = pluginRegistry.getShape(node.pluginId, node.type);

  const updateField = (key: string, value: unknown) => {
    onUpdate(node.id, {
      data: {
        ...node.data,
        [key]: value,
      },
    });
  };

  return (
    <>
      <MetadataCard
        title={shape?.label ?? node.type}
        subtitle={plugin?.name ?? node.pluginId}
      />

      <div className="space-y-4">
        <InspectorSection title="Properties">
          <InspectorFieldList
            fields={COMMON_NODE_FIELDS}
            values={node.data}
            onChange={updateField}
          />
        </InspectorSection>
        {pluginFields.length > 0 && (
          <InspectorSection title="Plugin Fields">
            <InspectorFieldList
              fields={pluginFields}
              values={node.data}
              onChange={updateField}
            />
          </InspectorSection>
        )}
      </div>

      <DeleteButton label="Delete Node" onClick={() => onDelete(node.id)} />
    </>
  );
}

function EdgeInspector({
  edge,
  onUpdate,
  onDelete,
  pluginFields,
}: {
  edge: CanvasEdge;
  onUpdate: (id: string, patch: Partial<CanvasEdge>) => void;
  onDelete: (id: string) => void;
  pluginFields: PropertyFieldDefinition[];
}) {
  const plugin = pluginRegistry.getPlugin(edge.pluginId);

  const updateField = (key: string, value: unknown) => {
    onUpdate(edge.id, {
      data: {
        ...edge.data,
        [key]: value,
      },
    });
  };

  return (
    <>
      <MetadataCard
        title={edge.data.label ? String(edge.data.label) : 'Connector'}
        subtitle={plugin?.name ?? edge.pluginId}
      />

      <div className="space-y-4">
        <InspectorSection title="Properties">
          <InspectorFieldList
            fields={COMMON_EDGE_FIELDS}
            values={edge.data}
            onChange={updateField}
          />
        </InspectorSection>
        {pluginFields.length > 0 && (
          <InspectorSection title="Plugin Fields">
            <InspectorFieldList
              fields={pluginFields}
              values={edge.data}
              onChange={updateField}
            />
          </InspectorSection>
        )}
      </div>

      <DeleteButton label="Delete Edge" onClick={() => onDelete(edge.id)} />
    </>
  );
}

function MetadataCard({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-[linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)] p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-amber-600">
        Selected Element
      </p>
      <h3 className="mt-2 text-lg font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
    </div>
  );
}

function InspectorSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
        {title}
      </p>
      <div className="mt-4 space-y-4">{children}</div>
    </div>
  );
}

function InspectorFieldList({
  fields,
  values,
  onChange,
}: {
  fields: PropertyFieldDefinition[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
}) {
  return (
    <>
      {fields.map((field) => (
        <PropertyInput
          key={field.key}
          field={field}
          value={values[field.key]}
          onChange={(value) => onChange(field.key, value)}
        />
      ))}
    </>
  );
}

function PropertyInput({
  field,
  value,
  onChange,
}: {
  field: PropertyFieldDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  if (field.type === 'select') {
    return (
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-slate-700">{field.label}</span>
        <select
          value={String(value ?? field.options?.[0]?.value ?? '')}
          onChange={(event) => onChange(event.target.value)}
          className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-amber-400"
        >
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    );
  }

  if (field.type === 'toggle') {
    return (
      <label className="flex items-center justify-between rounded-2xl border border-slate-200 px-3 py-3">
        <span className="text-sm font-medium text-slate-700">{field.label}</span>
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(event) => onChange(event.target.checked)}
          className="h-4 w-4 rounded"
        />
      </label>
    );
  }

  if (field.type === 'textarea') {
    return (
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-slate-700">{field.label}</span>
        <textarea
          value={String(value ?? '')}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
          rows={4}
          className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-amber-400"
        />
      </label>
    );
  }

  if (field.type === 'color') {
    return (
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-slate-700">{field.label}</span>
        <input
          type="color"
          value={String(value ?? '#0f172a')}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-full rounded-2xl border border-slate-300 bg-white p-1"
        />
      </label>
    );
  }

  if (field.type === 'number') {
    return (
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-slate-700">{field.label}</span>
        <input
          type="number"
          min={field.min}
          max={field.max}
          step={field.step}
          value={Number(value ?? field.min ?? 0)}
          onChange={(event) => onChange(Number(event.target.value))}
          className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-amber-400"
        />
      </label>
    );
  }

  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-slate-700">{field.label}</span>
      <input
        type="text"
        value={String(value ?? '')}
        placeholder={field.placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-amber-400"
      />
    </label>
  );
}

function DeleteButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-100"
      type="button"
    >
      <Trash2 size={16} />
      {label}
    </button>
  );
}

import type { ComponentType } from 'react';
import type { NodeProps } from 'reactflow';

export type EntityType = 'strong' | 'weak';
export type AttributeType =
  | 'regular'
  | 'primary-key'
  | 'partial-key'
  | 'multivalued'
  | 'derived'
  | 'composite';
export type RelationshipType = 'identifying' | 'non-identifying';
export type Cardinality = '1' | 'N' | 'M';
export type Participation = 'total' | 'partial';

export interface Attribute {
  id: string;
  name: string;
  type: AttributeType;
}

export interface Entity {
  id: string;
  name: string;
  type: EntityType;
  attributes: Attribute[];
}

export interface Relationship {
  id: string;
  name: string;
  type: RelationshipType;
  entity1: {
    id: string;
    cardinality: Cardinality;
    participation: Participation;
  };
  entity2: {
    id: string;
    cardinality: Cardinality;
    participation: Participation;
  };
}

export interface ERDiagramData {
  entities: Entity[];
  relationships: Relationship[];
}

export interface NodeData {
  label: string;
  type?: string;
  entityType?: EntityType;
  attributeType?: AttributeType;
  relationshipType?: RelationshipType;
  shape?: 'rectangle' | 'ellipse' | 'diamond' | 'note';
  fillColor?: string;
  strokeColor?: string;
  textColor?: string;
  width?: string | number;
  height?: string | number;
  strokeWidth?: number;
  borderStyle?: BorderStyle;
  fontSize?: number;
  underline?: boolean;
  dashedUnderline?: boolean;
  fields?: string;
  accentColor?: string;
  headerFill?: string;
}

export interface EdgeData {
  label?: string;
  cardinality1?: Cardinality;
  cardinality2?: Cardinality;
  participation1?: Participation;
  participation2?: Participation;
  strokeColor?: string;
  strokeWidth?: number;
  dashed?: boolean;
}

export type BorderStyle = 'solid' | 'dashed' | 'dotted' | 'double';
export type LineStyle = 'solid' | 'dashed' | 'dotted';

export type ShapePreviewVariant =
  | 'entity'
  | 'weak-entity'
  | 'relationship'
  | 'identifying-relationship'
  | 'attribute'
  | 'primary-key'
  | 'partial-key'
  | 'multivalued-attribute'
  | 'derived-attribute'
  | 'table'
  | 'associative-table'
  | 'lookup-table'
  | 'note';

export interface ShapePreview {
  variant: ShapePreviewVariant;
  accent?: string;
}

export interface CanvasNodeData extends Record<string, unknown> {
  label: string;
  fillColor?: string;
  strokeColor?: string;
  textColor?: string;
  strokeWidth?: number;
  borderStyle?: BorderStyle;
  fontSize?: number;
  width?: string | number;
  height?: string | number;
  shape?: string;
  fields?: string;
  accentColor?: string;
  headerFill?: string;
}

export interface CanvasEdgeData extends Record<string, unknown> {
  label?: string;
  strokeColor?: string;
  strokeWidth?: number;
  lineStyle?: LineStyle;
  sourceCardinality?: string;
  targetCardinality?: string;
  sourceParticipation?: Participation | '';
  targetParticipation?: Participation | '';
  identifying?: boolean;
}

export interface CanvasNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: CanvasNodeData;
  pluginId: string;
}

export interface CanvasEdge {
  id: string;
  source: string;
  target: string;
  pluginId: string;
  data: CanvasEdgeData;
}

export interface Shape {
  id: string;
  label: string;
  description?: string;
  icon: ShapePreview;
  nodeType: ComponentType<NodeProps>;
  defaultData: CanvasNodeData;
  category: string;
}

export interface ShapeCategory {
  name: string;
  shapes: string[];
}

export interface ShapeLibrary {
  shapes: Shape[];
  categories: ShapeCategory[];
}

export type PropertyFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'color'
  | 'select'
  | 'toggle';

export interface PropertyFieldOption {
  label: string;
  value: string;
}

export interface PropertyFieldDefinition {
  key: string;
  label: string;
  type: PropertyFieldType;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: PropertyFieldOption[];
}

export interface PluginInspectorConfig {
  nodeFields?: PropertyFieldDefinition[];
  edgeFields?: PropertyFieldDefinition[];
}

export interface Plugin {
  id: string;
  name: string;
  description: string;
  shapeLibrary: ShapeLibrary;
  defaultNodeStyles?: Partial<CanvasNodeData>;
  defaultEdgeStyles?: Partial<CanvasEdgeData>;
  inspectors?: PluginInspectorConfig;
  validators?: {
    canConnect?: (
      from: CanvasNode | undefined,
      to: CanvasNode | undefined
    ) => boolean;
  };
}

export interface HistoryState {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  selectedItemId: string | null;
  activePlugin: string;
  zoom: number;
  panX: number;
  panY: number;
}

export interface DiagramDocument {
  version: number;
  activePlugin: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport: {
    x: number;
    y: number;
    zoom: number;
  };
}

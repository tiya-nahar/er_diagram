import type { Plugin } from '../types';
import {
  AssociativeTableNode,
  LookupTableNode,
  TableNode,
} from '../components/nodes/CrowFootNodes';

export const crowFootPlugin: Plugin = {
  id: 'crow-foot',
  name: "Crow's Foot",
  description: 'Table-driven relational modeling with cardinality metadata.',
  shapeLibrary: {
    shapes: [
      {
        id: 'table',
        label: 'Table',
        description: 'Standard relational table.',
        icon: { variant: 'table', accent: '#0f766e' },
        nodeType: TableNode,
        defaultData: {
          label: 'Table',
          fields: 'id PK\nname\ncreated_at',
          accentColor: '#0f766e',
          headerFill: '#ecfeff',
        },
        category: 'tables',
      },
      {
        id: 'associative-table',
        label: 'Associative Table',
        description: 'Bridge table for many-to-many relationships.',
        icon: { variant: 'associative-table', accent: '#b45309' },
        nodeType: AssociativeTableNode,
        defaultData: {
          label: 'Bridge Table',
          fields: 'left_id FK\nright_id FK\nmetadata',
          accentColor: '#b45309',
          headerFill: '#fff7ed',
          borderStyle: 'double',
        },
        category: 'tables',
      },
      {
        id: 'lookup-table',
        label: 'Lookup Table',
        description: 'Reference table with controlled values.',
        icon: { variant: 'lookup-table', accent: '#4f46e5' },
        nodeType: LookupTableNode,
        defaultData: {
          label: 'Lookup',
          fields: 'code PK\nlabel\nsort_order',
          accentColor: '#4f46e5',
          headerFill: '#eef2ff',
          borderStyle: 'dashed',
        },
        category: 'tables',
      },
    ],
    categories: [{ name: 'Tables', shapes: ['table', 'associative-table', 'lookup-table'] }],
  },
  defaultNodeStyles: {
    fillColor: '#ffffff',
    strokeColor: '#0f172a',
    textColor: '#0f172a',
    strokeWidth: 2,
    borderStyle: 'solid',
    fontSize: 14,
  },
  defaultEdgeStyles: {
    strokeColor: '#0f172a',
    strokeWidth: 2,
    lineStyle: 'solid',
    sourceCardinality: '1',
    targetCardinality: '0..*',
    identifying: false,
  },
  inspectors: {
    nodeFields: [
      {
        key: 'fields',
        label: 'Columns',
        type: 'textarea',
        placeholder: 'id PK\nname\ncreated_at',
      },
      {
        key: 'accentColor',
        label: 'Accent Color',
        type: 'color',
      },
      {
        key: 'headerFill',
        label: 'Header Fill',
        type: 'color',
      },
    ],
    edgeFields: [
      {
        key: 'sourceCardinality',
        label: 'Source Cardinality',
        type: 'select',
        options: [
          { label: '1', value: '1' },
          { label: '0..1', value: '0..1' },
          { label: '0..*', value: '0..*' },
          { label: '1..*', value: '1..*' },
        ],
      },
      {
        key: 'targetCardinality',
        label: 'Target Cardinality',
        type: 'select',
        options: [
          { label: '1', value: '1' },
          { label: '0..1', value: '0..1' },
          { label: '0..*', value: '0..*' },
          { label: '1..*', value: '1..*' },
        ],
      },
      {
        key: 'identifying',
        label: 'Identifying',
        type: 'toggle',
      },
    ],
  },
  validators: {
    canConnect: (from, to) =>
      Boolean(from && to && from.id !== to.id && from.pluginId === to.pluginId),
  },
};

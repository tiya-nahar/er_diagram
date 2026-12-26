import type { Plugin } from '../types';
import {
  AttributeNode,
  DerivedAttributeNode,
  IdentifyingRelationshipNode,
  MultivaluedAttributeNode,
  PartialKeyAttributeNode,
  PrimaryKeyAttributeNode,
  RelationshipNode,
  StrongEntityNode,
  WeakEntityNode,
} from '../components/nodes/ChenNodes';

export const chenPlugin: Plugin = {
  id: 'chen',
  name: 'Chen ER Notation',
  description: 'Classic entity, relationship, and attribute modeling.',
  shapeLibrary: {
    shapes: [
      {
        id: 'entity',
        label: 'Entity',
        description: 'A strong entity with its own primary identity.',
        icon: { variant: 'entity', accent: '#1d4ed8' },
        nodeType: StrongEntityNode,
        defaultData: {
          label: 'Entity',
        },
        category: 'entities',
      },
      {
        id: 'weak-entity',
        label: 'Weak Entity',
        description: 'Depends on another entity for identification.',
        icon: { variant: 'weak-entity', accent: '#0f766e' },
        nodeType: WeakEntityNode,
        defaultData: {
          label: 'Weak Entity',
        },
        category: 'entities',
      },
      {
        id: 'relationship',
        label: 'Relationship',
        description: 'Connects two or more entities.',
        icon: { variant: 'relationship', accent: '#b45309' },
        nodeType: RelationshipNode,
        defaultData: {
          label: 'Relationship',
        },
        category: 'relationships',
      },
      {
        id: 'identifying-relationship',
        label: 'Identifying Relationship',
        description: 'Binds a weak entity to its owner.',
        icon: { variant: 'identifying-relationship', accent: '#9333ea' },
        nodeType: IdentifyingRelationshipNode,
        defaultData: {
          label: 'Identifying',
        },
        category: 'relationships',
      },
      {
        id: 'attribute',
        label: 'Attribute',
        description: 'A simple descriptive attribute.',
        icon: { variant: 'attribute', accent: '#475569' },
        nodeType: AttributeNode,
        defaultData: {
          label: 'Attribute',
        },
        category: 'attributes',
      },
      {
        id: 'primary-key',
        label: 'Primary Key',
        description: 'Key attribute rendered with underline.',
        icon: { variant: 'primary-key', accent: '#be123c' },
        nodeType: PrimaryKeyAttributeNode,
        defaultData: {
          label: 'Primary Key',
          underline: true,
        },
        category: 'attributes',
      },
      {
        id: 'partial-key',
        label: 'Partial Key',
        description: 'Weak-entity key rendered with dashed emphasis.',
        icon: { variant: 'partial-key', accent: '#7c3aed' },
        nodeType: PartialKeyAttributeNode,
        defaultData: {
          label: 'Partial Key',
          dashedUnderline: true,
        },
        category: 'attributes',
      },
      {
        id: 'multivalued-attribute',
        label: 'Multivalued Attribute',
        description: 'Represents a repeating attribute.',
        icon: { variant: 'multivalued-attribute', accent: '#0f766e' },
        nodeType: MultivaluedAttributeNode,
        defaultData: {
          label: 'Multivalued',
        },
        category: 'attributes',
      },
      {
        id: 'derived-attribute',
        label: 'Derived Attribute',
        description: 'A value computed from other data.',
        icon: { variant: 'derived-attribute', accent: '#c2410c' },
        nodeType: DerivedAttributeNode,
        defaultData: {
          label: 'Derived',
          borderStyle: 'dashed',
        },
        category: 'attributes',
      },
    ],
    categories: [
      { name: 'Entities', shapes: ['entity', 'weak-entity'] },
      {
        name: 'Relationships',
        shapes: ['relationship', 'identifying-relationship'],
      },
      {
        name: 'Attributes',
        shapes: [
          'attribute',
          'primary-key',
          'partial-key',
          'multivalued-attribute',
          'derived-attribute',
        ],
      },
    ],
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
    sourceCardinality: '',
    targetCardinality: '',
    sourceParticipation: '',
    targetParticipation: '',
  },
  inspectors: {
    edgeFields: [
      {
        key: 'sourceCardinality',
        label: 'Source Cardinality',
        type: 'select',
        options: [
          { label: 'None', value: '' },
          { label: '1', value: '1' },
          { label: 'N', value: 'N' },
          { label: 'M', value: 'M' },
        ],
      },
      {
        key: 'targetCardinality',
        label: 'Target Cardinality',
        type: 'select',
        options: [
          { label: 'None', value: '' },
          { label: '1', value: '1' },
          { label: 'N', value: 'N' },
          { label: 'M', value: 'M' },
        ],
      },
      {
        key: 'sourceParticipation',
        label: 'Source Participation',
        type: 'select',
        options: [
          { label: 'None', value: '' },
          { label: 'Partial', value: 'partial' },
          { label: 'Total', value: 'total' },
        ],
      },
      {
        key: 'targetParticipation',
        label: 'Target Participation',
        type: 'select',
        options: [
          { label: 'None', value: '' },
          { label: 'Partial', value: 'partial' },
          { label: 'Total', value: 'total' },
        ],
      },
    ],
  },
  validators: {
    canConnect: (from, to) => Boolean(from && to && from.id !== to.id),
  },
};

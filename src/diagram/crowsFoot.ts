import dagre from 'dagre';
import {
  deriveReferences,
  identifierOf,
  type DesignModel,
  type ModelEntity,
  type ModelRelationship,
  type Multiplicity,
} from '../model';
import { placeMissing, type Point, type SavedPositions } from './chen';

export type Side = 'left' | 'right' | 'top' | 'bottom';

export interface CrowRow {
  id: string;
  marker: '' | 'PK' | 'FK' | 'PK FK';
  name: string;
  detail: string;
  /** How deep inside composite attributes this row is. */
  indent: number;
  /** What clicking the row opens: an attribute, or a foreign key's relationship. */
  selectId: string;
}

export interface CrowNode {
  id: string;
  label: string;
  kind: ModelEntity['kind'];
  rows: CrowRow[];
  center: Point;
  width: number;
  height: number;
}

export interface CrowEnd extends Point {
  side: Side;
  /** The fewest and most of this entity for one instance of the other. */
  min: 0 | 1;
  max: Multiplicity;
}

export interface CrowEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  ends: [CrowEnd, CrowEnd];
  /** Solid when it identifies a weak entity, otherwise dashed. */
  identifying: boolean;
  /** Keeps lines that run side by side from sharing a bend. */
  lane: number;
}

export interface CrowDiagram {
  nodes: CrowNode[];
  edges: CrowEdge[];
}

export const HEADER_HEIGHT = 40;
export const ROW_HEIGHT = 28;
const PORT_GAP = 28;
const LANE_GAP = 18;

// Saved next to Chen positions, so each notation keeps its own arrangement.
const PREFIX = 'crow:';

const rowsOf = (
  entity: ModelEntity,
  references: ReturnType<typeof deriveReferences>
): CrowRow[] => {
  const keyIds = identifierOf(entity)?.attributeIds ?? [];
  const foreignIds = entity.foreignKeys.flatMap((fk) => fk.attributeIds);

  const own = (parentId: string | null, indent: number, inKey: boolean): CrowRow[] =>
    entity.attributes
      .filter((a) => a.parentId === parentId)
      .flatMap((a) => {
        const isKey = inKey || keyIds.includes(a.id);
        const isForeign = foreignIds.includes(a.id);
        const note =
          a.kind === 'multivalued' ? 'many values' : a.kind === 'derived' ? 'derived' : '';
        return [
          {
            id: a.id,
            marker: isKey && isForeign ? 'PK FK' : isKey ? 'PK' : isForeign ? 'FK' : '',
            name: a.name,
            detail: [a.dataType, note].filter(Boolean).join(', '),
            indent,
            selectId: a.id,
          } satisfies CrowRow,
          ...own(a.id, indent + 1, isKey),
        ];
      });

  const foreign = (references.get(entity.id) ?? []).flatMap((reference) =>
    reference.columns.map(
      (column): CrowRow & { identifying: boolean } => ({
        id: `${reference.relationshipId}-${column.attributeId}`,
        marker: reference.identifying ? 'PK FK' : 'FK',
        name: column.name,
        detail: column.dataType,
        indent: 0,
        selectId: reference.relationshipId,
        identifying: reference.identifying,
      })
    )
  );
  const strip = ({ identifying, ...row }: (typeof foreign)[number]): CrowRow => {
    void identifying;
    return row;
  };

  return [
    ...foreign.filter((row) => row.identifying).map(strip),
    ...own(null, 0, false),
    ...foreign.filter((row) => !row.identifying).map(strip),
  ];
};

const widthOf = (label: string, rows: CrowRow[]) =>
  Math.min(
    360,
    Math.max(
      180,
      label.length * 9 + 48,
      ...rows.map(
        (row) => 84 + row.indent * 14 + row.name.length * 8 + row.detail.length * 7
      )
    )
  );

const labelOf = ({ name, participants: [first, second] }: ModelRelationship) => {
  const roles = [first.role, second.role].filter(Boolean);
  return roles.length > 0 ? `${name} (${roles.join(' / ')})` : name;
};

const autoLayout = (model: DesignModel, sizes: Map<string, { width: number; height: number }>) => {
  const graph = new dagre.graphlib.Graph({ multigraph: true });
  graph.setGraph({ rankdir: 'LR', ranksep: 60, nodesep: 60 });
  sizes.forEach((size, id) => graph.setNode(id, { ...size }));
  model.relationships.forEach((relationship) => {
    const [first, second] = relationship.participants;
    graph.setEdge(
      first.entityId,
      second.entityId,
      { width: labelOf(relationship).length * 8 + 40, height: 28, labelpos: 'c' },
      relationship.id
    );
  });
  dagre.layout(graph);
  return Object.fromEntries(
    [...sizes.keys()].map((id) => {
      const { x, y } = graph.node(id);
      return [id, { x, y }];
    })
  );
};

/** Which sides of two tables face each other. */
const facingSides = (a: CrowNode, b: CrowNode): [Side, Side] => {
  if (a.id === b.id) return ['right', 'right'];
  const gapX = Math.abs(a.center.x - b.center.x) - (a.width + b.width) / 2;
  const gapY = Math.abs(a.center.y - b.center.y) - (a.height + b.height) / 2;
  if (gapX >= gapY) {
    return a.center.x <= b.center.x ? ['right', 'left'] : ['left', 'right'];
  }
  return a.center.y <= b.center.y ? ['bottom', 'top'] : ['top', 'bottom'];
};

/** Derives a Crow's Foot diagram. Same model and positions, same result. */
export const buildCrowDiagram = (
  model: DesignModel,
  saved: SavedPositions = {}
): CrowDiagram => {
  const references = deriveReferences(model);

  const boxes = model.entities.map((entity) => {
    const rows = rowsOf(entity, references);
    const ends = model.relationships
      .flatMap((r) => r.participants)
      .filter((p) => p.entityId === entity.id).length;
    return {
      id: entity.id,
      label: entity.name,
      kind: entity.kind,
      rows,
      width: widthOf(entity.name, rows),
      height: Math.max(
        HEADER_HEIGHT + Math.max(1, rows.length) * ROW_HEIGHT + 4,
        (ends + 1) * PORT_GAP
      ),
    };
  });
  const sizes = new Map(boxes.map(({ id, width, height }) => [id, { width, height }]));

  const own = Object.fromEntries(
    boxes.flatMap(({ id }) => {
      const point = saved[PREFIX + id];
      return point ? [[id, point]] : [];
    })
  );
  const centers =
    Object.keys(own).length > 0
      ? placeMissing({ ...model, relationships: [] }, sizes, own)
      : autoLayout(model, sizes);

  const nodes: CrowNode[] = boxes.map((box) => ({ ...box, center: centers[box.id] }));
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  // Give every line its own point on the side of the table it touches.
  const ports = new Map<string, { edge: number; end: 0 | 1; toward: Point }[]>();
  const sides = model.relationships.map((relationship, edge) => {
    const [a, b] = relationship.participants.map((p) => nodeById.get(p.entityId)!);
    const pair = facingSides(a, b);
    ([0, 1] as const).forEach((end) => {
      const key = `${end === 0 ? a.id : b.id} ${pair[end]}`;
      const toward = end === 0 ? b.center : a.center;
      ports.set(key, [...(ports.get(key) ?? []), { edge, end, toward }]);
    });
    return pair;
  });

  const portOf = (nodeId: string, side: Side, edge: number, end: 0 | 1) => {
    const node = nodeById.get(nodeId)!;
    const isSide = side === 'left' || side === 'right';
    const all = [...(ports.get(`${nodeId} ${side}`) ?? [])].sort(
      (a, b) =>
        (isSide ? a.toward.y - b.toward.y : a.toward.x - b.toward.x) ||
        a.edge - b.edge ||
        a.end - b.end
    );
    const index = all.findIndex((port) => port.edge === edge && port.end === end);
    const share = (index + 1) / (all.length + 1) - 0.5;
    const { x, y } = node.center;
    const point: Point = isSide
      ? { x: x + ((side === 'right' ? 1 : -1) * node.width) / 2, y: y + share * node.height }
      : { x: x + share * node.width, y: y + ((side === 'bottom' ? 1 : -1) * node.height) / 2 };
    return { point, lane: (index - (all.length - 1) / 2) * LANE_GAP };
  };

  const owning = new Set(model.entities.map((e) => e.owningRelationshipId));

  const edges = model.relationships.map((relationship, i): CrowEdge => {
    const { participants } = relationship;
    const placed = ([0, 1] as const).map((end) =>
      portOf(participants[end].entityId, sides[i][end], i, end)
    );
    const makeEnd = (end: 0 | 1): CrowEnd => ({
      ...placed[end].point,
      side: sides[i][end],
      // Whether one of the others can have none of these is decided by the
      // other side's participation, not by this side's.
      min: participants[end === 0 ? 1 : 0].participation === 'total' ? 1 : 0,
      max: participants[end].multiplicity,
    });
    return {
      id: relationship.id,
      source: participants[0].entityId,
      target: participants[1].entityId,
      label: labelOf(relationship),
      ends: [makeEnd(0), makeEnd(1)],
      identifying: owning.has(relationship.id),
      lane: placed[0].lane,
    };
  });

  return { nodes, edges };
};

/** Records a drag and pins every other table where it is. */
export const moveCrowNode = (
  diagram: CrowDiagram,
  saved: SavedPositions,
  id: string,
  center: Point
): SavedPositions => {
  const next = { ...saved };
  diagram.nodes.forEach((node) => {
    next[PREFIX + node.id] = node.id === id ? center : node.center;
  });
  return next;
};

/** Forgets one notation's arrangement and keeps the other's. */
export const clearPositions = (
  saved: SavedPositions,
  notation: 'chen' | 'crow'
): SavedPositions =>
  Object.fromEntries(
    Object.entries(saved).filter(
      ([key]) => key.startsWith(PREFIX) !== (notation === 'crow')
    )
  );

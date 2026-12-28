import dagre from 'dagre';
import {
  identifierOf,
  type DesignModel,
  type ModelAttribute,
  type ModelEntity,
} from '../model';

export interface Point {
  x: number;
  y: number;
}

/**
 * Where the user has dragged things. Entities and relationships are stored by
 * centre; attributes as an offset from their entity, so they move with it.
 */
export type SavedPositions = Record<string, Point>;

export type ChenShape =
  | 'entity'
  | 'weak-entity'
  | 'associative-entity'
  | 'relationship'
  | 'identifying-relationship'
  | 'attribute'
  | 'multivalued-attribute'
  | 'derived-attribute';

export interface ChenNode {
  id: string;
  shape: ChenShape;
  label: string;
  underline: 'none' | 'solid' | 'dashed';
  center: Point;
  width: number;
  height: number;
  /** Set on attributes only. */
  entityId?: string;
}

export interface ChenEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  /** Total participation is drawn as a double line. */
  double: boolean;
  /** Sideways curve that keeps the two lines of a self-relationship apart. */
  bend: number;
}

export interface ChenDiagram {
  nodes: ChenNode[];
  edges: ChenEdge[];
}

const ENTITY_HEIGHT = 56;
const RELATIONSHIP_HEIGHT = 84;
const ATTRIBUTE_HEIGHT = 40;
const FIRST_ROW = 100;
const ROW_GAP = 72;
const COLUMN_GAP = 16;

const textWidth = (label: string, min: number, padding: number) =>
  Math.min(260, Math.max(min, label.length * 8.6 + padding));

const attributeWidth = (attribute: ModelAttribute) =>
  textWidth(attribute.name, 88, 36);

/** Attribute rows above and below an entity, with composite parts further out. */
const arrangeAttributes = (entity: ModelEntity) => {
  const offsets: Record<string, Point> = {};
  let depth = 0;

  const childrenOf = (id: string | null) =>
    entity.attributes.filter((attribute) => attribute.parentId === id);

  const span = (attribute: ModelAttribute): number => {
    const parts = childrenOf(attribute.id);
    const partsWidth =
      parts.reduce((sum, part) => sum + span(part), 0) +
      COLUMN_GAP * Math.max(0, parts.length - 1);
    return Math.max(attributeWidth(attribute), partsWidth);
  };

  const rowWidth = (row: ModelAttribute[]) =>
    row.reduce((sum, attribute) => sum + span(attribute), 0) +
    COLUMN_GAP * Math.max(0, row.length - 1);

  const placeRow = (
    row: ModelAttribute[],
    centerX: number,
    side: 1 | -1,
    level: number
  ) => {
    if (row.length === 0) return;
    depth = Math.max(depth, level + 1);
    let left = centerX - rowWidth(row) / 2;
    row.forEach((attribute) => {
      const width = span(attribute);
      const x = left + width / 2;
      offsets[attribute.id] = { x, y: side * (FIRST_ROW + level * ROW_GAP) };
      placeRow(childrenOf(attribute.id), x, side, level + 1);
      left += width + COLUMN_GAP;
    });
  };

  const top: ModelAttribute[] = [];
  const bottom: ModelAttribute[] = [];
  childrenOf(null).forEach((attribute) =>
    (rowWidth(bottom) < rowWidth(top) ? bottom : top).push(attribute)
  );
  placeRow(top, 0, -1, 0);
  placeRow(bottom, 0, 1, 0);

  return {
    offsets,
    width: Math.max(entityWidth(entity), rowWidth(top), rowWidth(bottom)),
    height:
      depth === 0
        ? ENTITY_HEIGHT
        : 2 * (FIRST_ROW + (depth - 1) * ROW_GAP) + ATTRIBUTE_HEIGHT,
  };
};

const entityWidth = (entity: ModelEntity) => textWidth(entity.name, 140, 48);

const autoLayout = (
  model: DesignModel,
  sizes: Map<string, { width: number; height: number }>
): Record<string, Point> => {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: 'LR', ranksep: 70, nodesep: 50 });

  sizes.forEach((size, id) => graph.setNode(id, { ...size }));
  // Every relationship between the same two entities runs the same way, so they
  // stack between the pair instead of landing on opposite sides of it.
  const startOf = new Map<string, string>();
  model.relationships.forEach(({ id, participants: [first, second] }) => {
    const pair = [first.entityId, second.entityId].sort().join(' ');
    const start = startOf.get(pair) ?? first.entityId;
    startOf.set(pair, start);
    const end = start === first.entityId ? second.entityId : first.entityId;
    graph.setEdge(start, id);
    if (end !== start) graph.setEdge(id, end);
  });
  dagre.layout(graph);

  return Object.fromEntries(
    [...sizes.keys()].map((id) => {
      const { x, y } = graph.node(id);
      return [id, { x, y }];
    })
  );
};

/** Fits new items around a diagram the user has already arranged by hand. */
export const placeMissing = (
  model: DesignModel,
  sizes: Map<string, { width: number; height: number }>,
  saved: SavedPositions
): Record<string, Point> => {
  const centers: Record<string, Point> = {};
  sizes.forEach((_size, id) => {
    if (saved[id]) centers[id] = saved[id];
  });

  const settle = (id: string, point: Point) => {
    const next = { ...point };
    const isTaken = () =>
      Object.values(centers).some(
        (c) => Math.abs(c.x - next.x) < 120 && Math.abs(c.y - next.y) < 80
      );
    while (isTaken()) next.y += 100;
    centers[id] = next;
  };

  model.entities.forEach(({ id }) => {
    if (centers[id]) return;
    const rights = Object.entries(centers).map(
      ([otherId, c]) => c.x + (sizes.get(otherId)?.width ?? 0) / 2
    );
    const right = rights.length > 0 ? Math.max(...rights) : 0;
    const y = Object.values(centers)[0]?.y ?? 0;
    settle(id, { x: right + 80 + (sizes.get(id)?.width ?? 0) / 2, y });
  });

  model.relationships.forEach(({ id, participants: [first, second] }) => {
    if (centers[id]) return;
    const a = centers[first.entityId];
    const b = centers[second.entityId];
    settle(
      id,
      first.entityId === second.entityId
        ? { x: a.x + (sizes.get(first.entityId)?.width ?? 0) / 2 + 140, y: a.y }
        : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    );
  });

  return centers;
};

/** Derives a Chen diagram. The same model and positions give the same result. */
export const buildChenDiagram = (
  model: DesignModel,
  saved: SavedPositions = {}
): ChenDiagram => {
  const arranged = new Map(
    model.entities.map((entity) => [entity.id, arrangeAttributes(entity)])
  );
  const sizes = new Map<string, { width: number; height: number }>();
  arranged.forEach(({ width, height }, id) => sizes.set(id, { width, height }));
  model.relationships.forEach((relationship) =>
    sizes.set(relationship.id, {
      width: textWidth(relationship.name, 130, 72),
      height: RELATIONSHIP_HEIGHT,
    })
  );

  const isArrangedByHand = [...sizes.keys()].some((id) => saved[id]);
  const centers = isArrangedByHand
    ? placeMissing(model, sizes, saved)
    : autoLayout(model, sizes);

  const nodes: ChenNode[] = [];
  const edges: ChenEdge[] = [];
  const identifying = new Set(
    model.entities.map((entity) => entity.owningRelationshipId)
  );

  model.entities.forEach((entity) => {
    const center = centers[entity.id];
    const key = identifierOf(entity);

    nodes.push({
      id: entity.id,
      shape:
        entity.kind === 'weak'
          ? 'weak-entity'
          : entity.kind === 'associative'
            ? 'associative-entity'
            : 'entity',
      label: entity.name,
      underline: 'none',
      center,
      width: entityWidth(entity),
      height: ENTITY_HEIGHT,
    });

    entity.attributes.forEach((attribute) => {
      const offset =
        saved[attribute.id] ??
        arranged.get(entity.id)?.offsets[attribute.id] ?? { x: 0, y: 0 };
      const isKey = key?.attributeIds.includes(attribute.id);

      nodes.push({
        id: attribute.id,
        entityId: entity.id,
        shape:
          attribute.kind === 'multivalued'
            ? 'multivalued-attribute'
            : attribute.kind === 'derived'
              ? 'derived-attribute'
              : 'attribute',
        label: attribute.name,
        underline: !isKey ? 'none' : key?.role === 'partial' ? 'dashed' : 'solid',
        center: { x: center.x + offset.x, y: center.y + offset.y },
        width: attributeWidth(attribute),
        height: ATTRIBUTE_HEIGHT,
      });
      edges.push({
        id: `line-${attribute.id}`,
        source: attribute.parentId ?? entity.id,
        target: attribute.id,
        label: '',
        double: false,
        bend: 0,
      });
    });
  });

  model.relationships.forEach((relationship) => {
    const { participants } = relationship;
    const isSelf = participants[0].entityId === participants[1].entityId;
    const isManyToMany = participants.every((p) => p.multiplicity === 'N');

    nodes.push({
      id: relationship.id,
      shape: identifying.has(relationship.id)
        ? 'identifying-relationship'
        : 'relationship',
      label: relationship.name,
      underline: 'none',
      center: centers[relationship.id],
      width: textWidth(relationship.name, 130, 72),
      height: RELATIONSHIP_HEIGHT,
    });

    participants.forEach((participant, side) => {
      // Chen writes many-to-many as M : N.
      const multiplicity =
        isManyToMany && side === 0 ? 'M' : participant.multiplicity;
      edges.push({
        id: `line-${relationship.id}-${side}`,
        source: participant.entityId,
        target: relationship.id,
        label: participant.role
          ? `${multiplicity} (${participant.role})`
          : multiplicity,
        double: participant.participation === 'total',
        bend: isSelf ? (side === 0 ? -70 : 70) : 0,
      });
    });
  });

  return { nodes, edges };
};

/** The curve between two centres, and the point halfway along it. */
export const chenLine = (from: Point, to: Point, bend: number) => {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  // A quadratic curve passes halfway to its control point, hence the doubling.
  const control = {
    x: (from.x + to.x) / 2 - ((to.y - from.y) / length) * bend * 2,
    y: (from.y + to.y) / 2 + ((to.x - from.x) / length) * bend * 2,
  };
  return {
    path: `M ${from.x},${from.y} Q ${control.x},${control.y} ${to.x},${to.y}`,
    middle: {
      x: (from.x + to.x) / 4 + control.x / 2,
      y: (from.y + to.y) / 4 + control.y / 2,
    },
  };
};

/**
 * Records a drag. Everything else is pinned where it currently is, so moving
 * one shape never rearranges the others.
 */
export const moveChenNode = (
  diagram: ChenDiagram,
  saved: SavedPositions,
  id: string,
  center: Point
): SavedPositions => {
  const next = { ...saved };
  diagram.nodes.forEach((node) => {
    if (!node.entityId) next[node.id] = node.center;
  });

  const moved = diagram.nodes.find((node) => node.id === id);
  const owner = diagram.nodes.find((node) => node.id === moved?.entityId);
  next[id] = owner
    ? { x: center.x - owner.center.x, y: center.y - owner.center.y }
    : center;
  return next;
};

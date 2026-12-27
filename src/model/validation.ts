import { isIdentifying } from './identifier';
import { deriveReferences } from './references';
import type { DesignModel, ModelEntity } from './types';

/** Rule ids and severities follow the Validation Rule Catalog. */
export type ValidationRule =
  | 'VR-001'
  | 'VR-002'
  | 'VR-003'
  | 'VR-004'
  | 'VR-005'
  | 'VR-007'
  | 'VR-008'
  | 'VR-009'
  | 'VR-010';

export type Severity = 'high' | 'medium' | 'low';

export interface ValidationIssue {
  /** The same problem keeps the same id from one check to the next. */
  id: string;
  rule: ValidationRule;
  severity: Severity;
  /** The entity, attribute or relationship to open to fix it. */
  targetId: string;
  message: string;
  fix: string;
}

const SEVERITIES: Record<ValidationRule, Severity> = {
  'VR-001': 'high',
  'VR-002': 'high',
  'VR-003': 'medium',
  'VR-004': 'high',
  'VR-005': 'high',
  'VR-007': 'medium',
  'VR-008': 'low',
  'VR-009': 'medium',
  'VR-010': 'medium',
};
const ORDER: Severity[] = ['high', 'medium', 'low'];

const VAGUE =
  /^(new entity|entity|table|attribute|column|field|relationship|relation|relates to|data|info|thing|stuff|test|temp|untitled)[\s_-]*\d*$/i;

/** "Order Item", "order_item" and "OrderItem" would be the same table. */
const plainName = (name: string) => name.toLowerCase().replace(/[\s_-]+/g, '');

/**
 * Finds what is missing or contradictory in a design. It only reports, and never
 * changes the model.
 *
 * There is no separate finding for VR-006 (missing foreign key): foreign keys
 * are derived from relationships, so one is only missing when the entity it
 * points at has no usable key, which VR-001 or VR-005 already reports.
 */
export const validateModel = (model: DesignModel): ValidationIssue[] => {
  const issues: ValidationIssue[] = [];
  const report = (
    rule: ValidationRule,
    targetId: string,
    message: string,
    fix: string
  ) =>
    issues.push({
      id: `${rule}:${targetId}`,
      rule,
      severity: SEVERITIES[rule],
      targetId,
      message,
      fix,
    });

  model.entities.forEach((entity, index) => {
    const { id, name } = entity;

    if (entity.attributes.length === 0) {
      report(
        'VR-009', id,
        `"${name}" has no attributes.`,
        'Add the details you want to store about it.'
      );
    }
    entity.attributes
      .filter(
        (a) =>
          a.kind === 'composite' && !entity.attributes.some((b) => b.parentId === a.id)
      )
      .forEach((a) =>
        report(
          'VR-009', a.id,
          `"${a.name}" in "${name}" is composite but has no parts.`,
          'Add its parts, or change its kind to Simple.'
        )
      );

    if (entity.kind === 'weak') {
      if (!entity.owningRelationshipId) {
        report(
          'VR-005', id,
          `"${name}" is a weak entity without an owner.`,
          'Connect it to the entity it depends on and choose that as its owner, or untick "Weak entity".'
        );
      }
      if (!entity.keys.some((key) => key.role === 'partial')) {
        report(
          'VR-001', id,
          `"${name}" has no partial key.`,
          'Tick "Partial key" on the attribute that tells apart the ones with the same owner.'
        );
      }
    } else if (
      !entity.keys.some((key) => key.role === 'primary') &&
      // An associative entity is identified by the entities it connects.
      model.relationships.filter((r) => isIdentifying(r, entity)).length < 2
    ) {
      report(
        'VR-001', id,
        `"${name}" has no primary key.`,
        `Tick "Primary key" on an attribute that is different for every ${name}, such as an ID.`
      );
      if (entity.keys.length > 1) {
        report(
          'VR-010', id,
          `"${name}" has ${entity.keys.length} possible keys, but none is chosen as the primary key.`,
          'Choose one of them as the primary key.'
        );
      }
    }

    const twin = model.entities
      .slice(0, index)
      .find((other) => plainName(other.name) === plainName(name));
    if (twin) {
      report(
        'VR-002', id,
        `"${name}" and "${twin.name}" are the same name written differently.`,
        'Rename one of them, or delete it if both mean the same thing.'
      );
    }

    const isConnected =
      entity.foreignKeys.length > 0 ||
      model.relationships.some((r) => r.participants.some((p) => p.entityId === id)) ||
      model.entities.some((e) => e.foreignKeys.some((fk) => fk.targetEntityId === id));
    // An unconnected weak entity is already reported for having no owner.
    if (!isConnected && model.entities.length > 1 && entity.kind !== 'weak') {
      report(
        'VR-003', id,
        `"${name}" is not connected to anything.`,
        'Add a relationship, or delete it if you do not need it.'
      );
    }
  });

  model.relationships.forEach(({ id, name, participants: [first, second] }) => {
    // Each row would need another one before or after it, without end.
    if (
      first.entityId === second.entityId &&
      first.multiplicity !== second.multiplicity &&
      (first.participation === 'total' || second.participation === 'total')
    ) {
      const [every, other] =
        first.participation === 'total' ? [first, second] : [second, first];
      report(
        'VR-004', id,
        `"${name}" says every ${every.role} must have a ${other.role}, so the chain could never end.`,
        `Untick "Every ${every.role} must have a ${other.role}".`
      );
    }
  });

  findRequiredCircles(model).forEach(({ relationshipId, entities }) => {
    const names = entities.map((e) => `"${e.name}"`).join(', ');
    report(
      'VR-007', relationshipId,
      `${names} each need another one to exist first, so none can be added first.`,
      'Untick one of the "must have" boxes in the relationships between them.'
    );
  });

  [
    ...model.entities.flatMap((e) => [e, ...e.attributes]),
    ...model.relationships,
  ].forEach(({ id, name }) => {
    if (VAGUE.test(name.trim()) || !/\p{L}/u.test(name)) {
      report(
        'VR-008', id,
        `"${name}" does not say what it means.`,
        'Give it a clearer name.'
      );
    }
  });

  return issues.sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
};

/**
 * Circles in which every entity must point at the next one. Ordinary loops in a
 * diagram are fine, because an optional link can be filled in later.
 */
const findRequiredCircles = (model: DesignModel) => {
  const references = deriveReferences(model);
  const linksOf = (id: string) =>
    (references.get(id) ?? []).filter((r) => r.required && r.targetEntityId !== id);

  const reported = new Set<string>();
  const circles: { relationshipId: string; entities: ModelEntity[] }[] = [];

  model.entities.forEach(({ id: start }) => {
    if (reported.has(start)) return;

    // Breadth first, so the circle found is the shortest one through `start`.
    const paths = linksOf(start).map((link) => [link]);
    const visited = new Set<string>();
    for (const path of paths) {
      const end = path[path.length - 1].targetEntityId;
      if (end === start) {
        const ids = new Set(path.map((link) => link.targetEntityId));
        ids.forEach((id) => reported.add(id));
        circles.push({
          // A weak entity cannot give up its owner, so open another link.
          relationshipId: (path.find((link) => !link.identifying) ?? path[0]).relationshipId,
          entities: model.entities.filter((e) => ids.has(e.id)),
        });
        return;
      }
      if (visited.has(end)) continue;
      visited.add(end);
      linksOf(end).forEach((link) => paths.push([...path, link]));
    }
  });

  return circles;
};

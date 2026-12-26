/**
 * The canonical Design Model: the single source of truth for a database design.
 * It holds meaning only. Positions, colours and notation belong to diagrams,
 * which are derived from this model.
 */

export type EntityKind = 'strong' | 'weak' | 'associative';
export type AttributeKind = 'simple' | 'composite' | 'multivalued' | 'derived';

/** A weak entity has a partial key instead of a primary key. */
export type KeyRole = 'primary' | 'candidate' | 'partial';

export type Multiplicity = '1' | 'N';
export type ParticipationKind = 'partial' | 'total';

export interface ModelAttribute {
  id: string;
  name: string;
  description: string;
  kind: AttributeKind;
  /** Free text such as "VARCHAR(100)"; empty until the user decides. */
  dataType: string;
  nullable: boolean;
  /** The composite attribute this one is a component of, if any. */
  parentId: string | null;
}

export interface ModelKey {
  id: string;
  role: KeyRole;
  /** Two or more attributes make this a composite key. */
  attributeIds: string[];
}

export interface ForeignKey {
  id: string;
  /** Matched by position with the attributes of the target key. */
  attributeIds: string[];
  targetEntityId: string;
  targetKeyId: string;
}

export interface ModelEntity {
  id: string;
  name: string;
  description: string;
  kind: EntityKind;
  attributes: ModelAttribute[];
  keys: ModelKey[];
  foreignKeys: ForeignKey[];
  /**
   * For weak entities, the relationship that identifies them. A relationship is
   * "identifying" exactly when a weak entity points at it from here.
   */
  owningRelationshipId: string | null;
}

export interface Participant {
  entityId: string;
  /** Required on both sides when an entity is related to itself. */
  role: string;
  /**
   * How many of THIS entity can relate to one instance of the other side
   * (Chen placement). Department '1' and Employee 'N' reads "one department has
   * many employees".
   */
  multiplicity: Multiplicity;
  /** 'total' means every instance of this entity must take part. */
  participation: ParticipationKind;
}

export interface ModelRelationship {
  id: string;
  name: string;
  description: string;
  participants: [Participant, Participant];
}

export interface DesignModel {
  id: string;
  name: string;
  /** Goes up on every change, so diagrams and exports can tell they are stale. */
  version: number;
  entities: ModelEntity[];
  relationships: ModelRelationship[];
}

import type { ModelOperation } from './operations';

/** A small college design that shows most of what the editor can do. */
export const exampleOperations: ModelOperation[] = [
  { type: 'renameModel', name: 'College' },
  { type: 'createEntity', id: 'student', name: 'Student' },
  { type: 'addAttribute', id: 'student-id', entityId: 'student', name: 'Student ID', dataType: 'INT' },
  { type: 'addAttribute', id: 'student-name', entityId: 'student', name: 'Name', kind: 'composite' },
  { type: 'addAttribute', id: 'first-name', entityId: 'student', name: 'First name', dataType: 'VARCHAR(50)', parentId: 'student-name' },
  { type: 'addAttribute', id: 'last-name', entityId: 'student', name: 'Last name', dataType: 'VARCHAR(50)', parentId: 'student-name' },
  { type: 'addAttribute', id: 'phone', entityId: 'student', name: 'Phone', kind: 'multivalued', dataType: 'VARCHAR(15)' },
  { type: 'defineKey', id: 'student-key', entityId: 'student', attributeIds: ['student-id'], role: 'primary' },
  { type: 'createEntity', id: 'course', name: 'Course' },
  { type: 'addAttribute', id: 'course-id', entityId: 'course', name: 'Course ID', dataType: 'INT' },
  { type: 'addAttribute', id: 'title', entityId: 'course', name: 'Title', dataType: 'VARCHAR(100)' },
  { type: 'defineKey', id: 'course-key', entityId: 'course', attributeIds: ['course-id'], role: 'primary' },
  { type: 'createEntity', id: 'dependent', name: 'Dependent', weak: true },
  { type: 'addAttribute', id: 'dependent-name', entityId: 'dependent', name: 'Dependent name', dataType: 'VARCHAR(100)' },
  { type: 'defineKey', id: 'dependent-key', entityId: 'dependent', attributeIds: ['dependent-name'], role: 'partial' },
  {
    type: 'createRelationship',
    id: 'enrolls',
    name: 'Enrolls',
    participants: [
      { entityId: 'student', multiplicity: 'N', participation: 'total' },
      { entityId: 'course', multiplicity: 'N' },
    ],
  },
  {
    type: 'createRelationship',
    id: 'has',
    name: 'Has',
    participants: [
      { entityId: 'student', multiplicity: '1' },
      { entityId: 'dependent', multiplicity: 'N', participation: 'total' },
    ],
  },
  { type: 'assignOwner', entityId: 'dependent', relationshipId: 'has' },
];

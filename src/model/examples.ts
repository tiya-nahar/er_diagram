import { applyOperations, type ModelOperation, type ParticipantInput } from './operations';
import { createDesignModel } from './index';
import type { AttributeKind } from './types';
import { exampleOperations } from './example';

type Column = [name: string, dataType: string, kind?: AttributeKind];

/** An entity whose first attribute identifies it. */
const entity = (id: string, name: string, columns: Column[]): ModelOperation[] => [
  { type: 'createEntity', id, name },
  ...columns.map(([label, dataType, kind], index): ModelOperation => ({
    type: 'addAttribute',
    id: `${id}-${index}`,
    entityId: id,
    name: label,
    dataType,
    kind,
  })),
  { type: 'defineKey', id: `${id}-key`, entityId: id, attributeIds: [`${id}-0`], role: 'primary' },
];

const one = (entityId: string): ParticipantInput => ({ entityId, multiplicity: '1' });
const many = (entityId: string, participation?: 'total'): ParticipantInput => ({
  entityId,
  multiplicity: 'N',
  participation,
});
const link = (
  name: string,
  ...participants: [ParticipantInput, ParticipantInput]
): ModelOperation => ({ type: 'createRelationship', id: name.toLowerCase(), name, participants });

const lending = [
  ...entity('member', 'Member', [
    ['Card no', 'INT'],
    ['Name', 'VARCHAR(100)'],
    ['Phone', 'VARCHAR(15)'],
  ]),
  ...entity('book', 'Book', [
    ['ISBN', 'VARCHAR(13)'],
    ['Title', 'VARCHAR(200)'],
    ['Author', 'VARCHAR(100)', 'multivalued'],
  ]),
  link('Borrows', one('member'), many('book')),
];

const make = (id: string, name: string, about: string, operations: ModelOperation[]) => {
  const result = applyOperations(createDesignModel(name, `example-${id}`), operations);
  if (!result.ok) throw new Error(`Example ${name}: ${result.message}`);
  return { model: { ...result.model, name }, about };
};

/** Part of the library example, small enough to read at a glance. */
export const lendingModel = make('lending', 'Lending', '', lending).model;

/** Common practice questions, ready to open and change. */
export const examples = [
  make(
    'library',
    'Library',
    'A member can borrow many books. A book can have several authors and comes from one publisher.',
    [
      ...lending,
      ...entity('publisher', 'Publisher', [
        ['Publisher ID', 'INT'],
        ['Company', 'VARCHAR(100)'],
      ]),
      link('Publishes', one('publisher'), many('book', 'total')),
    ]
  ),
  make(
    'hospital',
    'Hospital',
    'Patients visit doctors. Every visit has a date and a diagnosis.',
    [
      ...entity('patient', 'Patient', [
        ['Patient no', 'INT'],
        ['Name', 'VARCHAR(100)'],
        ['Birth date', 'DATE'],
      ]),
      ...entity('visit', 'Visit', [
        ['Visit no', 'INT'],
        ['Date', 'DATE'],
        ['Diagnosis', 'TEXT'],
      ]),
      ...entity('doctor', 'Doctor', [
        ['Doctor ID', 'INT'],
        ['Name', 'VARCHAR(100)'],
        ['Speciality', 'VARCHAR(100)'],
      ]),
      link('Makes', one('patient'), many('visit', 'total')),
      link('Attends', one('doctor'), many('visit', 'total')),
    ]
  ),
  make(
    'college',
    'College',
    'Students enrol in many courses, and can register the people who depend on them.',
    exampleOperations
  ),
  make(
    'bank',
    'Bank',
    'A customer can hold many accounts, each opened at one branch.',
    [
      ...entity('customer', 'Customer', [
        ['Customer ID', 'INT'],
        ['Name', 'VARCHAR(100)'],
        ['Phone', 'VARCHAR(15)', 'multivalued'],
      ]),
      ...entity('account', 'Account', [
        ['Account no', 'VARCHAR(20)'],
        ['Type', 'VARCHAR(20)'],
        ['Balance', 'NUMERIC(12,2)'],
      ]),
      ...entity('branch', 'Branch', [
        ['Branch code', 'VARCHAR(10)'],
        ['City', 'VARCHAR(100)'],
      ]),
      link('Holds', one('customer'), many('account', 'total')),
      link('Opens', one('branch'), many('account', 'total')),
    ]
  ),
  make(
    'shopping',
    'Shopping',
    'A customer places orders. An order can contain many products.',
    [
      ...entity('customer', 'Customer', [
        ['Customer ID', 'INT'],
        ['Name', 'VARCHAR(100)'],
        ['Email', 'VARCHAR(100)'],
      ]),
      ...entity('order', 'Order', [
        ['Order no', 'INT'],
        ['Order date', 'DATE'],
        ['Status', 'VARCHAR(20)'],
      ]),
      ...entity('product', 'Product', [
        ['Product ID', 'INT'],
        ['Product name', 'VARCHAR(100)'],
        ['Price', 'NUMERIC(10,2)'],
      ]),
      link('Places', one('customer'), many('order', 'total')),
      link('Contains', many('order', 'total'), many('product')),
    ]
  ),
];

export type Example = (typeof examples)[number];

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTree } from '../public/js/family-tree.js';

const person = (id, born_year, relation_label) => ({ id, born_year, relation_label });
const edge = (a, b, kind = 'parent') => ({ a, b, kind });

test('couples share children, married-in partners appear once, children sort by birth year', () => {
  const people = [person('ma', 1945), person('kong', 1942), person('younger', 1974), person('older', 1970),
    person('partner', 1968), person('grandchild', 2002), person('cousin', 1994, 'Cousin')];
  const relations = [edge('ma', 'kong', 'spouse'), edge('kong', 'younger'), edge('ma', 'older'),
    edge('older', 'partner', 'spouse'), edge('partner', 'grandchild')];
  const { roots, loose } = buildTree(people, relations);
  assert.deepEqual(roots.map(n => [n.person.id, n.partner.id]), [['ma', 'kong']]);
  assert.deepEqual(roots[0].children.map(n => n.person.id), ['older', 'younger']);
  assert.equal(roots[0].children[0].children[0].person.id, 'grandchild');
  assert.deepEqual(loose.map(p => p.id), ['cousin']);
});

test('spouses on two branches stay on those branches and ancestral cycles terminate', () => {
  const people = ['a', 'b', 'childA', 'childB', 'loop1', 'loop2'].map(p => person(p));
  const relations = [edge('a', 'childA'), edge('b', 'childB'), edge('childA', 'childB', 'spouse'),
    edge('loop1', 'loop2'), edge('loop2', 'loop1')];
  const { roots, loose } = buildTree(people, relations);
  assert.equal(roots.length, 2);
  assert.deepEqual(roots.map(n => n.children[0].marriedTo.id), ['childB','childA']);
  assert.deepEqual(loose.map(p => p.id), ['loop1','loop2']);
});

// A couple is one branch unless both people have parents of their own in the book.
import { graph } from './kin.js';

export function buildTree(people, relations) {
  const g = graph(people, relations);
  const drawn = new Set();
  const partnerOf = p => g.people.get([...g.spouses.get(p.id)][0]);
  const hasParent = p => g.parents.get(p.id).size > 0;
  const founders = people.filter(p => {
    if (hasParent(p)) return false;
    const partner = partnerOf(p);
    if (partner && hasParent(partner)) return false;
    return g.children.get(p.id).size || (partner && g.children.get(partner.id).size);
  });
  const generation = p => {
    const rel = (p.relation_label || '').toLowerCase();
    if (/great.grand(parent|mother|father)/.test(rel)) return -3;
    if (/grand(parent|mother|father)/.test(rel)) return -2;
    if (/^(parent|father|mother|uncle|aunt)$/.test(rel)) return -1;
    return 0;
  };
  const oldest = Math.min(...people.map(generation));
  const roots = [];
  function draw(p) {
    drawn.add(p.id);
    const spouse = partnerOf(p);
    const partner = spouse && !drawn.has(spouse.id) && !hasParent(spouse) ? spouse : null;
    if (partner) drawn.add(partner.id);
    const childIds = new Set([...g.children.get(p.id), ...(partner ? g.children.get(partner.id) : [])]);
    const children = [];
    const ordered = people.filter(c => childIds.has(c.id)).sort((a,b) => (a.born_year ?? Infinity) - (b.born_year ?? Infinity));
    for (const child of ordered) if (!drawn.has(child.id)) children.push(draw(child));
    return {person:p, partner, marriedTo:partner ? null : spouse, children};
  }
  for (const p of people) {
    if (drawn.has(p.id) || hasParent(p) || (partnerOf(p) && hasParent(partnerOf(p)))) continue;
    if (founders.includes(p) || (oldest < 0 && generation(p) === oldest) || people.length === 1 ||
        (!founders.length && (p.relation_label === 'You' || (!hasParent(p) && partnerOf(p))))) roots.push(draw(p));
  }
  return {roots, loose:people.filter(p => !drawn.has(p.id))};
}


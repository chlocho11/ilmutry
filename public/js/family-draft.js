export const RELATIONS = {
  'Great-grandmother':-3, 'Great-grandfather':-3, Grandmother:-2, Grandfather:-2, Mother:-1, Father:-1,
  Aunt:-1, Uncle:-1, Sibling:0, Cousin:0, Spouse:0, Child:1, 'Niece or nephew':1, Grandchild:2, Relative:0
};
export const GENERATIONS = {'-3':'Great-grandparents','-2':'Grandparents','-1':'Parents, aunts and uncles',0:'Your generation',1:'Children',2:'Grandchildren'};
const terms = [
  ['Grandmother',/\bAh Ma\b|阿嬷|阿嫲|\bNenek\b|\bPaati\b/gi], ['Grandmother',/\bPor Por\b|婆婆|外婆/gi,"mother's side"],
  ['Grandfather',/\bAh Kong\b|阿公|\bAtuk\b|\bThatha\b/gi], ['Grandfather',/\bGong Gong\b|外公/gi,"mother's side"],
  ['Father',/\bPapa\b|\bDad(?:dy)?\b|\bFather\b|\bAyah\b|爸爸/gi],['Mother',/\bMama\b|\bMum\b|\bMom\b|\bMother\b|\bIbu\b|妈妈/gi],
  ['Aunt',/\bAunt(?:ie|y)?(?:\s+(?!and\b|or\b|on\b|is\b|was\b)[A-Z]\w*)?\b/g], ['Uncle',/\bUncle(?:\s+(?!and\b|or\b|on\b|is\b|was\b)[A-Z]\w*)?\b/g],
  ['Sibling',/\b(?:sister|brother|jie jie|kor kor|adik|abang|kakak)\b|哥哥|姐姐|妹妹|弟弟/gi],
  ['Spouse',/\b(?:husband|wife|spouse|isteri|suami)\b/gi],['Child',/\b(?:son|daughter)\b/gi],['Cousin',/\bcousin\b/gi]
];
const tidy = s => (s || '').trim().replace(/[.,!?。]+$/g,'').trim();

export function guessFamily(messages) {
  const answers = messages.filter(m => m.role === 'user' && !m.languageChoice).map(m => tidy(m.content));
  const nameMatch = (answers[0] || '').match(/^(?:my name is |i(?:'m| am) |nama saya |我叫)?(.+?)(?:[,;]\s*|\s+(?:but |and )?)(?:(?:my |the )?family calls me |(?:they )?call me |you can call me )(.+)$/i);
  const name = tidy(nameMatch?.[1] || (answers[0] || '').replace(/^(?:my name is |i(?:'m| am) |nama saya |我叫)/i,'')).slice(0,100);
  const surname = tidy((answers[1] || '').replace(/^(?:(?:our|my|the) (?:family name|surname)(?: is|'s)?|it(?:'s| is))\s*/i,''));
  const family = !surname ? '' : /\bfamily\b|家$|keluarga/i.test(surname) ? surname : 'The ' + surname + ' family';
  const people = [], seen = new Set();
  for (const text of answers.slice(2)) {
    const found = terms.flatMap(([rel, re, side]) => [...text.matchAll(re)].filter(m=>!/(?:\bno|\bnot|\bwithout|\bnever had)\s+(?:an?\s+|my\s+)?$/i.test(text.slice(0,m.index))).map(m => ({rel, call:m[0], index:m.index, side:side || ''})));
    for (const item of found.sort((a,b)=>a.index-b.index)) {
      if (seen.has(item.call.toLowerCase())) continue;
      seen.add(item.call.toLowerCase());
      people.push({call:item.call, name:'', rel:item.rel, side:item.side, born:null, zh:''});
    }
  }
  return {family,me:{name,call:tidy(nameMatch?.[2]) || name},people};
}

export function materializeDraft(draft, requestId, validate = false) {
  const self = {...draft.me,rel:'You'};
  const relatives = draft.people.filter(p=>(p.name || p.call || '').trim());
  const all = [self, ...relatives];
  const first = (rel, side) => relatives.find(p => p.rel === rel && (!side || p.side === side));
  const primaryParent = first('Father') || first('Mother');
  const sideParent = side => /mother|maternal/i.test(side) ? first('Mother') : /father|paternal/i.test(side) ? first('Father') : null;
  const grandparent = side => first('Grandmother',side) || first('Grandfather',side);
  const relations = [];
  const add = (a,b,kind) => { if (a && b && a !== b && !relations.some(r=>r.kind===kind && (r.a===a&&r.b===b || kind!=='parent'&&r.b===a&&r.a===b))) relations.push({a,b,kind}); };
  for (const p of all) {
    let parent;
    if (p === self || p.rel === 'Sibling') parent = primaryParent;
    if (p.rel === 'Child') parent = self;
    if (p.rel === 'Father' || p.rel === 'Mother') parent = grandparent(p.rel === 'Mother' ? "mother's side" : "father's side");
    if (p.rel === 'Uncle' || p.rel === 'Aunt') {
      parent = p.side ? grandparent(p.side) : null;
      if (p.side) add(sideParent(p.side)?.id,p.id,'sibling');
    }
    if (p.rel === 'Sibling') add(self.id,p.id,'sibling');
    if (p.rel === 'Spouse' && p.spouseId === undefined && (self.spouseId === undefined || self.spouseId===p.id)) add(self.id,p.id,'spouse');
    add(p.parentId === undefined ? parent?.id : p.parentId,p.id,'parent');
    if (p.spouseId) add(p.id,p.spouseId,'spouse');
  }
  if (validate) {
    const ids=new Set(all.map(p=>p.id));
    const parents=new Map(), partners=new Map();
    for (const r of relations) {
      if (!ids.has(r.a) || !ids.has(r.b)) throw new Error('Choose a person in this book for every connection.');
      if(r.kind==='parent') parents.set(r.b,r.a);
      if(r.kind==='spouse') {
        if(partners.has(r.a) || partners.has(r.b)) throw new Error('Each person can have one spouse in the tree. Please check the married-to fields.');
        partners.set(r.a,r.b);partners.set(r.b,r.a);
      }
    }
    for(const p of all) {
      const seen=new Set([p.id]);
      for(let id=parents.get(p.id);id;id=parents.get(id)) {
        if(seen.has(id)) throw new Error('A parent cannot be their own descendant. Please check the child-of fields.');
        if(partners.get(p.id)===id) throw new Error('A person cannot be both a spouse and an ancestor. Please check their links.');
        seen.add(id);
      }
    }
  }
  return {requestId, name:draft.family.trim() || 'Our family', zh:draft.zh?.trim() || null, selfId:self.id, relations, people:all.map(p=>({
    id:p.id, name:(p.name || p.call || 'You').trim(), call_name:(p.call || p.name || 'You').trim(),
    other_name:p.zh?.trim() || null, born_year:Number(p.born) || null, relation_label:p.rel,
    gender:/^(great-)?(grand)?(father|uncle)$/i.test(p.rel) ? 'm' : /^(great-)?(grand)?(mother|aunt)$/i.test(p.rel) ? 'f' : 'u',
    is_storyteller:true
  }))};
}

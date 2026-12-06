import test from 'node:test';
import assert from 'node:assert/strict';
import { guessFamily, materializeDraft } from '../public/js/family-draft.js';
const user = content => ({role:'user', content});
test('offline family draft uses the answers and recognises relatives named in them', () => {
 const draft = guessFamily([user("My name is June, call me Jun."), user("Lim"), user("My Ah Ma and Por Por"), user("Papa and Mama"), user("My brother")]);
 assert.equal(draft.family, 'The Lim family');
 assert.deepEqual(draft.me, {name:'June',call:'Jun'});
 assert.deepEqual(draft.people.map(p=>p.rel), ['Grandmother','Grandmother','Father','Mother','Sibling']);
});
test('only one parent link per child and only confirmed marriages are saved', () => {
 const draft = {family:'Home',me:{id:'me',name:'Jun',call:'June'},people:[
 {id:'g',call:'Por Por',rel:'Grandmother',side:"mother's side"},{id:'m',call:'Mama',rel:'Mother'},
 {id:'f',call:'Papa',rel:'Father'},{id:'s',call:'Ming',rel:'Sibling'}]};
 const result=materializeDraft(draft,'once');
 assert.equal(result.selfId,'me');
 assert.equal(result.relations.filter(r=>r.b==='me' && r.kind==='parent').length,1);
 assert.ok(result.relations.some(r=>r.a==='g'&&r.b==='m'&&r.kind==='parent'));
 assert.equal(result.relations.filter(r=>r.kind==='spouse').length,0);
 assert.ok(result.people.every(p=>p.is_storyteller));
});


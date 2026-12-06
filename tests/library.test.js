import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { localStore } from '../public/js/store.js';

const pack = JSON.parse(fs.readFileSync(new URL('../public/sample-family.json', import.meta.url)));
function device() {
  const entries = new Map();
  global.localStorage = { getItem: k => entries.get(k) ?? null, setItem: (k,v) => entries.set(k,v), removeItem: k => entries.delete(k) };
  global.fetch = async () => Response.json(pack);
}
test('Jia Hui opens the supplied Lim book, while a new personal library starts empty', async () => {
  device();
  const store = localStore();
  const [book] = await store.myFamilies();
  const snap = await store.load(book.id);
  assert.equal(book.person_id, 'me');
  assert.equal(book.display_name, 'Jia Hui');
  assert.equal(snap.people.length,15);
  assert.equal(snap.stories.length,23);
  assert.equal(snap.stories.filter(s => s.voice_file).length,9);
  assert.equal(snap.conversations[0].chapter_id,'am7');
  assert.equal(snap.conversations[0].turns.at(-1).role,'user');
  await assert.rejects(store.updateMembership(book.id,{person_id:'sample'}),/already linked/);
  await assert.rejects(store.merge('me','sample'),/different accounts/);
  assert.deepEqual(await localStore({sample:false}).myFamilies(),[]);
});

test('family setup is atomic and repeatable, and relationship changes survive a reload', async () => {
  device();
  const store=localStore({sample:false});
  const draft={requestId:'family1',name:'Our family',selfId:'me',people:[{id:'me',name:'Ali'},{id:'ma',name:'Mama'},{id:'pa',name:'Papa'}],relations:[{a:'ma',b:'me',kind:'parent'}]};
  const book=await store.createFamilyTree(draft);
  assert.equal((await store.createFamilyTree(draft)).id,book.id);
  assert.equal((await store.myFamilies()).length,1);
  await store.saveTreePerson(book.id,{id:'pa',name:'Pa'},{spouseId:'ma',parentId:null});
  await assert.rejects(store.saveTreePerson(book.id,{id:'ma',name:'Mama'},{parentId:'me',spouseId:'pa'}));
  await assert.rejects(store.updateMembership(book.id,{person_id:'missing'}));
  const snap=await localStore({sample:false}).load(book.id);
  assert.equal(snap.relations.length,2);
  assert.equal(snap.members[0].person_id,'me');
});

test('a resumed conversation saves its chapter once and invalid siblings roll back together',async()=>{
  device();
  const store=localStore(), [book]=await store.myFamilies(), snap=await store.load(book.id);
  const c=snap.conversations[0], s=snap.stories.find(s=>s.id===c.chapter_id);
  const chapter={...s,original:s.original+' More.',recording_paths:['old','new']};
  await assert.rejects(store.saveConversationChapters({conversation:c,chapters:[chapter,{id:'bad',title:''}]}));
  assert.equal((await store.load(book.id)).stories.find(x=>x.id===s.id).original,s.original);
  await store.saveConversationChapters({conversation:c,chapters:[chapter]});
  await store.saveConversationChapters({conversation:c,chapters:[chapter]});
  const restored=await localStore().load(book.id);
  assert.equal(restored.stories.length,23);
  assert.equal(restored.conversations[0].status,'saved');
  assert.deepEqual(restored.stories.find(x=>x.id===s.id).recording_paths,['old','new']);
});

test('a later clock cannot replace another device’s new turn or recording',async()=>{
  device();
  const a=localStore(), [book]=await a.myFamilies(), b=localStore();
  const base=(await a.load(book.id)).conversations[0];
  const fork=(text,stamp)=>({...structuredClone(base),turns:[...base.turns,{role:'user',text}],recording_paths:[text],updated_at:stamp});
  await a.saveConversation(fork('First device','2027-01-01T01:01:00Z'));
  const later=fork('Second device','2027-01-02T01:01:00Z');
  await assert.rejects(b.saveConversation(later),/another device/);
  await assert.rejects(b.saveConversationChapters({conversation:later,chapters:[{id:'am7',title:'Changed'}]}),/another device/);
  assert.equal((await localStore().load(book.id)).conversations[0].turns.at(-1).text,'First device');
  await b.update('stories','am1',{photo_path:'family/photo.jpg'});
  const refreshed=await a.load(book.id);
  assert.equal(refreshed.conversations[0].turns.at(-1).text,'First device');
  assert.equal(refreshed.stories.find(s=>s.id==='am1').photo_path,'family/photo.jpg');
});

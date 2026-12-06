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
  assert.deepEqual(await localStore({sample:false}).myFamilies(),[]);
});

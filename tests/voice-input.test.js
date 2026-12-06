import test from 'node:test';
import assert from 'node:assert/strict';
import { silenceDetector, echoes } from '../public/js/orb.js';
test('silence ends a turn only after someone actually speaks',()=>{
  const update=silenceDetector();
  assert.equal(update(0,2000),false);
  assert.equal(update(.15,3000),false);
  assert.equal(update(.02,4380),false);
  assert.equal(update(.02,4401),true);
  assert.equal(update(.02,7000),false);
});
test('recognizer echo is ignored across punctuation changes',()=>{
  assert.equal(echoes('后来怎样了？','Ah Ma，后来怎样了？'),true);
  assert.equal(echoes('后来隔壁的老板来帮我','Ah Ma，后来怎样了？'),false);
});

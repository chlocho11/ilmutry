import test from 'node:test';
import assert from 'node:assert/strict';
import { companionMessages, cleanCompanion, cleanWrap } from '../lib/prompts.js';

test('the companion prompt carries last time and this call separately', () => {
  const [system] = companionMessages({context:{
    session_mode:'continue', storyteller:{call:'Ah Ma'}, speaking_with_elder_mode:true,
    continue_conversation:{title:'Back to the market',turns:[{role:'user',text:'rainy day'}]},
    conversation_so_far:[{role:'user',text:'We covered the kuih.'}]
  }});
  assert.match(system.content, /\(earlier\).*rainy day/);
  assert.match(system.content, /conversation_so_far: .*covered the kuih/);
  assert.match(system.content, /speaking_with_elder_mode: true/);
  assert.doesNotMatch(system.content, /\{\{\w+\}\}/);
});

test('invalid model flags cannot authorize saving and wrap titles are short', () => {
  assert.equal(cleanCompanion({reply:'OK',save_choice:'yes',wants_to_stop:'false'}).save_choice,null);
  assert.equal(cleanCompanion({reply:'OK',wants_to_stop:'false'}).wants_to_stop,false);
  assert.equal(cleanWrap({title:'one two three four five six seven'}).title,'one two three four five six');
});

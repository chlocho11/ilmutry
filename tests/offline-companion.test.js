import test from 'node:test';
import assert from 'node:assert/strict';
import { companionFallback, answerToConsent, arrangeFallback } from '../public/js/ai.js';
test('offline continuation recalls the last unfinished detail in its language',()=>{
  const ctx={session_mode:'continue',storyteller:{call:'Ah Ma'},continue_conversation:{turns:[{role:'user',text:'卖 kuih lapis。有一天下大雨，我……'}]},conversation_so_far:[]};
  assert.match(companionFallback(ctx).reply,/有一天下大雨/);
});
test('affirmation requires an explicit consent question and the complete answer',()=>{
  assert.equal(answerToConsent('yes',false),null);
  assert.equal(answerToConsent('Yes, my mother was there.',true),null);
  assert.equal(answerToConsent('好',true),'save');
  assert.equal(answerToConsent('Not yet.',true),'later');
});
test('offline arrangement preserves existing facts and splits distinct dated events',()=>{
  const previous={year:1997,original:'I sold kuih.',title:'Market days',en:'I sold kuih.',ms:'Saya menjual kuih.',scene:'stall'};
  const r=arrangeFallback('Ah Ma: It rained at my stall.\nAh Ma: In 2020 I learned to video call.',{},null,previous);
  assert.equal(r.chapters.length,2);
  assert.equal(r.chapters[0].title,'Market days');
  assert.equal(r.chapters[0].year,1997);
  assert.match(r.chapters[0].original,/I sold kuih.*rained/s);
  assert.equal(r.chapters[1].year,2020);
});

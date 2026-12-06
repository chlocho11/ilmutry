import test from 'node:test';
import assert from 'node:assert/strict';
import { callContext, conversationOptions, makeSession, chapterRecordings } from '../public/js/conversation.js';

const person={id:'a',name:'Tan',call_name:'Ah Ma',born_year:1945,language:'Mandarin'};
const chapter={id:'am7',person_id:'a',year:1997,title:'Back to the market',original:'卖 kuih',summary:'Market',created_at:'2020-01-01'};
const conv={id:'c',family_id:'lim',person_id:'a',chapter_id:'am7',status:'open',title:chapter.title,updated_at:'2020-01-02',turns:[{role:'me',text:'下大雨'}],recording_paths:['old']};
test('a continuation reuses the chapter and keeps earlier turns apart',()=>{
  const opts=conversationOptions('a',[conv,{...conv,id:'other',person_id:'b'}],[chapter]);
  assert.equal(opts.primary.conversation.id,'c');
  const session=makeSession({familyId:'lim',person,choice:opts.primary});
  const ctx=callContext({session,person,conversations:[conv],stories:[chapter],familyPeople:[],elder:true});
  assert.equal(session.record.chapter_id,'am7');
  assert.equal(ctx.continue_conversation.turns[0].role,'user');
  assert.equal(ctx.conversation_so_far.length,0);
  assert.equal(ctx.saved_memories[0].year,1997);
});
test('when all calls are saved the latest saved chapter is offered',()=>{
  const latest={...chapter,id:'am8',created_at:'2022-01-01'};
  assert.equal(conversationOptions('a',[{...conv,status:'saved'}],[chapter,latest]).primary.story.id,'am8');
});
test('a continuation preserves earlier clips and maps new voice to distinct chapters',()=>{
  const paths=chapterRecordings([{original:'covered the kuih'},{original:'celebrated the wedding'}],
    ['earliest','old'],['old','new1','new2'],[{path:'new1',transcript:'covered the kuih'},{path:'new2',transcript:'celebrated the wedding'}]);
  assert.deepEqual(paths,[['earliest','old','new1'],['new2']]);
});

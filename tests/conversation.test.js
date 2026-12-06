import test from 'node:test';
import assert from 'node:assert/strict';
import { callContext, conversationOptions, makeSession, chapterRecordings, conversationJournal, arrangeTurn } from '../public/js/conversation.js';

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

test('late user transcription occupies its audio turn before the assistant response',()=>{
  const turns=[],orders=new Map();
  orders.set('u',1);orders.set('a',2);
  arrangeTurn(turns,{role:'assistant',text:'That was kind.',item_id:'a'},orders);
  arrangeTurn(turns,{role:'user',text:'My sister came.',item_id:'u'},orders);
  arrangeTurn(turns,{role:'user',text:'My sister came!',item_id:'u'},orders);
  assert.deepEqual(turns.map(t=>t.text),['My sister came!','That was kind.']);
});
test('a delayed wrap from an interrupted call cannot overwrite its resumed conversation',async()=>{
  const records=[],store={async saveConversation(){}};
  const journal=conversationJournal(store,'test','race',()=>records);
  const first=journal.begin('call'),second=journal.begin('call');
  await journal.write({id:'call',title:'new',updated_at:'2'},second);
  await journal.write({id:'call',title:'old',updated_at:'3'},first);
  assert.equal(records[0].title,'new');
});
test('a newer remote clock and an offline checkpoint preserve both branches',async()=>{
  const common={id:'same',person_id:'a',family_id:'lim',status:'open',recording_paths:[],chapter_id:'am7'};
  const remote={...common,updated_at:'2030',title:'Remote',turns:[{role:'user',text:'remote telling'}]};
  const journal=conversationJournal({async saveConversation(){throw Error('offline');}},'test','offline',()=>[remote]);
  await assert.rejects(journal.write({...common,title:'Local',updated_at:'2020',turns:[{role:'user',text:'local telling'}]}));
  await journal.flush();
  const rows=journal.rows();
  assert.equal(rows.length,2);
  const fork=rows.find(c=>c.id!=='same');
  assert.equal(fork.chapter_id,null);assert.equal(fork.turns[0].text,'local telling');
  assert.equal(rows.find(c=>c.id==='same').turns[0].text,'remote telling');
});

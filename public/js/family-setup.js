import { $, $$, esc, open, close, onPanelClose, uid, toast, langOf, chatThread } from './util.js';
import { S, emit } from './state.js';
import { say, stopSpeaking } from './ai.js';
import { startRealtimeCall } from './realtime.js';
import { openVoiceInput, echoes } from './orb.js';
import { guessFamily, materializeDraft, GENERATIONS, RELATIONS } from './family-draft.js';

const languages=['English','Bahasa Melayu','华语','广东话','福建话','客家话','தமிழ்','Mix lah'];
const locale = lang => ({'Bahasa Melayu':'ms','华语':'zh','广东话':'yue','福建话':'zh','客家话':'zh','தமிழ்':'ta'})[lang] || 'en';
const scripts={
 en:['Hello! Jom build your family tree together. What is your name, and what does the family call you?','Nice to meet you! What is the family name ah?','What do you call your grandparents on both sides? Their names, if you know them.','Then your parents? And any aunties or uncles?','Got brothers or sisters? Anyone else you want in the tree?','Thank you. I’ll draw your family tree now so you can check it.'],
 zh:['你好！家里人怎么叫你？你的名字是什么？','认识你真好！这本家谱要叫什么名字？','爸爸和妈妈那边的爷爷奶奶，你都怎么叫他们？','那爸爸妈妈，还有叔叔阿姨呢？','有没有兄弟姐妹，或其他想加进来的人？','谢谢你。我现在画家谱给你看看。'],
 ms:['Jom buat salasilah keluarga. Siapa nama awak, dan keluarga panggil apa?','Apa nama keluarga awak?','Apa panggilan datuk nenek sebelah mak dan ayah?','Ibu bapa, mak cik dan pak cik pula macam mana?','Ada adik-beradik atau orang lain yang awak nak tambah?','Terima kasih. Saya akan lukis salasilah keluarga untuk awak semak.'],
 ta:['வணக்கம்! உங்கள் பெயர் என்ன? வீட்டில் எப்படி அழைப்பார்கள்?','உங்கள் குடும்பத்தின் பெயர் என்ன?','இரு பக்கத்திலும் தாத்தா பாட்டியை எப்படி அழைப்பீர்கள்?','உங்கள் பெற்றோர், அத்தை, மாமா பற்றி சொல்ல முடியுமா?','உடன்பிறந்தவர்கள் அல்லது வேறு யாரைச் சேர்க்க விரும்புகிறீர்கள்?','நன்றி. உங்கள் குடும்ப மரத்தை வரைகிறேன். நீங்கள் சரிபார்க்கலாம்.']
};
const greeting='Hello! 你好, apa khabar! Which language are you most comfortable with? Just talk, or tap one below.';
const labels={connecting:'Connecting microphone…',listening:'Listening to you',speaking:'Rooted is speaking',thinking:'Rooted is thinking…',analysing:'Preparing your family tree…',typing:'Keyboard mode'};
let active=null;
onPanelClose(()=>{if(active)void active.leave();});
async function ask(task,body,signal) {
  if(!S.cfg.ai?.chat)return null;
  const token=await S.store.token();
  const r=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},signal,body:JSON.stringify({task,...body})});
  if(!r.ok)throw new Error('Could not reach the historian.');
  return r.json();
}
export function startFamilySetup(seed={}) {
  if(active)void active.leave();
  const messages=[...(seed.messages||[])];
  let language=seed.language||'',state='connecting',typed=seed.typed===true,choosing=!language;
  let rt=null, voice=null, alive=true, process=0, busy=false, finishing=false, ready=false, muteUntil=0, leaveConfirm=false;
  let canUseRealtime=!!S.cfg.ai?.realtime, earphones=localStorage.getItem('rooted_headphones')==='1';
  const controller=new AbortController();
  let rtcController=null, inputOpening=false, queuedLanguage=null;
  const pane=open(`<section class="voice-room" aria-labelledby="familyChatTitle">
    <header class="room-bar"><div class="voice-stamp" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <div><h2 id="familyChatTitle">Family chat</h2><p>Building your family tree with Rooted</p></div></header>
    <div class="room-thread" id="familyMessages" tabindex="0" aria-label="Chat history"></div>
    <div class="room-dock"><div class="language-choices" id="familyLanguages"><span>Choose a language, or tell Rooted</span>
    <div>${languages.map(l=>`<button type="button" data-lang="${l}">${l}</button>`).join('')}</div></div>
    <div id="leaveFamily" class="room-notice" hidden><p>Leave this chat? Your family tree hasn’t been saved.</p><button id="stayFamily">Keep talking</button><button id="leaveNow">Leave chat</button></div>
    <p class="room-issue" id="familyIssue" role="status"></p>
    <div class="room-presence"><span class="status-dot" aria-hidden="true"></span><span id="callState" role="status"></span><button id="familyOrb" hidden>Interrupt</button></div>
    <form class="room-composer" id="familyTyped" hidden><textarea id="familyText" rows="1" aria-label="Your reply" placeholder="Write a message…"></textarea><button id="familySend">Send</button></form>
    <div class="room-actions"><button class="mode-switch" id="familyMode">Use keyboard</button><button id="familyLang" aria-controls="familyLanguages">Language</button>
    <details class="room-more"><summary>More</summary><div><button id="familyPhones">Earphones</button></div></details>
    <button class="finish-chat" id="familyWrap">Review tree</button></div>
    <p class="room-privacy">Please leave out IC numbers, bank and health details.</p></div></section>`);
  const get=s=>$(s,pane);
  const thread=chatThread(get('#familyMessages'));
  thread.render(messages);
  const originalClose=$('#x').onclick;
  const update=()=>{
    if(!alive)return;
    const shown=typed && state==='listening'?'typing':state;
    get('#callState').textContent=labels[shown] || shown;
    pane.querySelector('.room-presence').dataset.state=shown;get('#familyOrb').hidden=typed || state!=='speaking';
    get('#familyTyped').hidden=!typed;get('#familyMode').textContent=typed?'Use microphone':'Use keyboard';
    get('#familyPhones').setAttribute('aria-pressed',String(earphones));
    get('#familyLang').textContent=language || 'Language';get('#familyLanguages').hidden=!choosing;
    get('#familyLang').setAttribute('aria-expanded',String(choosing));
    get('#familyWrap').disabled=finishing;get('#familySend').disabled=busy || finishing;
    get('#leaveFamily').hidden=!leaveConfirm;
  };
  const note=s=>{if(alive)get('#familyIssue').textContent=s;};
  const aliveNow=()=>alive && active===session;
  const session={async leave(){
    if(!alive)return;alive=false;if(active===session)active=null;
    controller.abort();rtcController?.abort();stopSpeaking();
    $('#x').onclick=originalClose;
    await Promise.allSettled([rt?.stop(),voice?.stop()]);
  }};
  active=session;
  $('#x').onclick=()=>{leaveConfirm=true;update();get('#leaveFamily').scrollIntoView({block:'nearest'});};
  get('#stayFamily').onclick=()=>{leaveConfirm=false;update();};
  get('#leaveNow').onclick=()=>{close();};
  const languageLine=()=>scripts[locale(language)==='yue'?'zh':locale(language)]||scripts.en;
  function append(role,content,languageChoice=false) {
    if(!content?.trim())return;
    messages.push({role,content:content.trim(),...(languageChoice?{languageChoice:true}:{})});
    thread.render(messages,role);update();
  }
  async function speak(text) {
    const turn=++process;state=typed?'listening':'speaking';update();
    if(!typed)await say(text,locale(language));
    if(!alive || turn!==process)return;
    muteUntil=Date.now()+450;state='listening';update();
  }
  async function finish(){
    if(!alive || finishing)return;
    finishing=true;state='analysing';update();stopSpeaking();rtcController?.abort();
    await Promise.allSettled([rt?.stop(),voice?.stop()]);rt=voice=null;
    if(!alive)return;
    const transcript=messages.map(m=>(m.role==='user'?'Family: ':'Rooted: ')+m.content).join('\n');
    let draft;
    try{draft=await ask('build-family',{transcript},controller.signal);}catch{}
    if(!aliveNow())return;
    const guessed=guessFamily(messages);
    draft=draft?.people ? draft : guessed;
    const context={messages,language};
    await session.leave();review(draft,context,seed.draft);
  }
  async function answer(text, explicit=false) {
    if(!alive || !text?.trim() || busy || finishing)return;
    text=text.trim();
    const named=languages.find(l=>l.toLowerCase()===text.toLowerCase());
    const picked=explicit || choosing && named;
    if(picked){language=named || text;choosing=false;}
    else if(choosing){language=langOf(text)==='zh'?'华语':langOf(text)==='ms'?'Bahasa Melayu':'Mix lah';choosing=false;}
    if(rt){
      if(picked){rt.setLanguage(language);append('user',language,true);}
      else rt.sendText(text);
      update();return;
    }
    if(!typed && echoes(text,messages.filter(m=>m.role==='assistant').at(-1)?.content))return;
    ++process;stopSpeaking();busy=true;state='thinking';append('user',text,!!picked);
    let response;
    try{response=await ask('family-turn',{messages,talkLang:language},controller.signal);}catch{}
    if(!aliveNow() || finishing)return;
    const script=languageLine(), n=messages.filter(m=>m.role==='user'&&!m.languageChoice).length;
    const done=response?.done || (!response && (n>=5 || /^(that'?s all|that is all|done|itu sahaja|就这样|讲完了)[.! ]*$/i.test(text)));
    const reply=response?.reply || (done?script.at(-1):script[Math.min(n,4)]);
    busy=false;append('assistant',reply);await speak(reply);if(alive && done)await finish();
  }
  async function openInput() {
    if(typed || voice || inputOpening || finishing)return;
    inputOpening=true;
    try{
      const stream=await openVoiceInput({language:locale(language),canListen:()=>alive && !typed && !busy && !finishing && (state==='listening' && Date.now()>=muteUntil || earphones && state==='speaking'),
        onText:t=>answer(t),onCaption:t=>thread.caption('user',t),onError:e=>{if(alive && !finishing){typed=true;note(e.message);update();const prior=voice;voice=null;void prior?.stop();}}});
      if(!alive || typed || finishing)await stream.stop();else voice=stream;
    }catch(e){if(alive && !finishing){typed=true;note(e.message || 'The microphone is unavailable. You can type instead.');update();}}
    finally{inputOpening=false;}
  }
  async function legacy(){
    if(!alive || finishing)return;
    const line=messages.length ? messages.filter(m=>m.role==='assistant').at(-1)?.content || languageLine()[0] : greeting;
    if(!messages.length)append('assistant',line);
    void openInput();if(queuedLanguage){const chosen=queuedLanguage;queuedLanguage=null;await answer(chosen,true);}else await speak(line);
  }
  async function live(){
    rtcController=new AbortController();const signal=rtcController.signal;
    try{
      const call=await startRealtimeCall({sessionType:'family',context:{conversation_so_far:messages.map(m=>({role:m.role,text:m.content})),preferred_language:language},getLanguage:()=>language,signal,
        onTurn:({role,text})=>{if(alive && !finishing){const languageChoice=role==='user'&&languages.some(l=>l.toLowerCase()===text.toLowerCase());if(role==='user')choosing=false;append(role,text,languageChoice);}},
        onCaption:({role,text})=>{if(alive)thread.caption(role,text);},
        onDecision:d=>{if(d.done){ready=true;if(state!=='speaking')void finish();}},
        onStatus:s=>{if(alive && !finishing){state=s;update();if(ready && s==='listening')void finish();}},
        onError:e=>{if(!alive || signal.aborted || finishing)return;note(e.message);if(rt){rt=null;canUseRealtime=false;void legacy();}}});
      if(!alive || signal.aborted || finishing)await call.stop();else{rt=call;call.setMuted(typed);if(queuedLanguage){append('user',queuedLanguage,true);queuedLanguage=null;}}
    }catch(e){if(alive && !signal.aborted && !finishing){canUseRealtime=false;note('Live voice is unavailable. You can continue here.');void legacy();}}
  }
  get('#familyOrb').onclick=()=>{if(finishing)return;++process;rt?.interrupt();stopSpeaking();state='listening';muteUntil=Date.now()+450;update();};
  get('#familyLang').onclick=()=>{choosing=!choosing;update();};
  $$('[data-lang]',pane).forEach(b=>b.onclick=()=>{if(canUseRealtime&&!rt&&!typed){queuedLanguage=b.dataset.lang;language=queuedLanguage;choosing=false;update();return;}void answer(b.dataset.lang,true);});
  get('#familyPhones').onclick=()=>{earphones=!earphones;localStorage.setItem('rooted_headphones',earphones?'1':'0');update();};
  get('#familyWrap').onclick=finish;
  get('#familyMode').onclick=async()=>{
    if(finishing)return;
    typed=!typed;++process;stopSpeaking();
    if(rt)rt.setMuted(typed);
    else if(typed){rtcController?.abort();state='listening';const prior=voice;voice=null;void prior?.stop();}
    else if(canUseRealtime)void live();else void openInput();
    state='listening';update();if(typed)get('#familyText').focus();
  };
  get('#familyTyped').onsubmit=e=>{e.preventDefault();const box=get('#familyText');if(!box.value.trim()||busy)return;const msg=box.value;box.value='';void answer(msg);};
  get('#familyText').onkeydown=e=>{
    if(e.key==='Enter' && !e.shiftKey && !e.isComposing){e.preventDefault();get('#familyTyped').requestSubmit();}
  };
  update();if(typed){void legacy();get('#familyText').focus();}else if(canUseRealtime)void live();else void legacy();
}

function review(source,ctx,prior) {
  const draft={family:source.family || '',zh:source.zh || '',me:{id:uid(),name:source.me?.name || '',call:source.me?.call || ''},
    people:source.people.map(p=>({...p,id:uid(),rel:RELATIONS[p.rel]!=null?p.rel:'Relative'}))};
  if(prior){
    draft.family=prior.family || draft.family;draft.zh=prior.zh;
    draft.me={...draft.me,...prior.me};
    const known=new Set(prior.people.map(p=>(p.call || p.name).toLowerCase()));
    draft.people=[...prior.people,...draft.people.filter(p=>!known.has((p.call || p.name).toLowerCase()))];
  }
  const requestId=uid();
  function draw() {
    const result=materializeDraft(draft,requestId);
    const opts=(p,selected)=>[draft.me,...draft.people].filter(o=>o.id!==p.id && (o.name || o.call)).map(o=>`<option value="${esc(o.id)}" ${selected===o.id?'selected':''}>${esc(o.call || o.name)}</option>`).join('');
    const field=(label,key,value,type='text')=>`<label class="review-field"><span>${label}</span><input aria-label="${label}" data-f="${key}" type="${type}" ${type==='number'?'min="1000" max="'+new Date().getFullYear()+'"':''} value="${esc(value)}"></label>`;
    const links=(p)=>{
      const parent=result.relations.find(r=>r.kind==='parent'&&r.b===p.id)?.a;
      const spouse=result.relations.find(r=>r.kind==='spouse'&&(r.a===p.id||r.b===p.id));
      return `<div class="kin-fields g2"><label class="review-field"><span>Child of</span><select data-f="parentId" aria-label="Child of"><option value="">No parent chosen</option>${opts(p,parent)}</select></label>
        <label class="review-field"><span>Married to</span><select data-f="spouseId" aria-label="Married to"><option value="">No spouse chosen</option>${opts(p,spouse && (spouse.a===p.id?spouse.b:spouse.a))}</select></label></div>`;
    };
    const pane=open(`<div class="kick">Here's your family tree</div><h2>Got anything wrong?</h2><p class="lead">Fix names, change who's who, remove or add people. You can still change all this later.</p>
      <form id="familyReview"><div class="g2 kin-fields"><label class="review-field"><span>Family name</span><input id="ff" type="text" value="${esc(draft.family)}" placeholder="The Lim family"></label><label class="review-field"><span>Chinese book title (optional)</span><input id="fzh" type="text" value="${esc(draft.zh)}"></label></div>
      ${[-3,-2,-1,0,1,2].filter(g=>g===0||draft.people.some(p=>RELATIONS[p.rel]===g)).map(g=>`<h3>${GENERATIONS[g]}</h3>
        ${g===0?`<div class="review-kin" data-kin="${draft.me.id}"><div class="kick">This is you · your own page</div><div class="g2 kin-fields">${field('Your name','name',draft.me.name)}${field('What the family calls you','call',draft.me.call)}</div>${links(draft.me)}</div>`:''}
        ${draft.people.filter(p=>RELATIONS[p.rel]===g).map(p=>`<div class="review-kin" data-kin="${p.id}"><div class="g2 kin-fields">${field('What you call them','call',p.call)}${field('Real name','name',p.name)}
         <label class="review-field"><span>Relation</span><select data-f="rel" aria-label="Relation">${Object.keys(RELATIONS).map(r=>`<option ${r===p.rel?'selected':''}>${r}</option>`).join('')}</select></label>
         ${field('Other-script name','zh',p.zh)}${field('Born (optional)','born',p.born,'number')}
         <label class="review-field"><span>Side of the family</span><select data-f="side" aria-label="Side of the family"><option value="">Unknown</option>${["father's side","mother's side"].map(s=>`<option ${p.side===s?'selected':''}>${s}</option>`).join('')}</select></label></div>
         ${links(p)}<div class="row"><button class="btn ghost sm" type="button" data-remove="${p.id}">Remove</button></div></div>`).join('')}`).join('')}
         <button class="btn ghost" id="anotherKin" type="button">+ Add someone</button><div class="row"><button class="btn amb" id="createFamily">OK, create our family</button><button class="btn ghost" type="button" id="moreFamily">Talk more</button></div><p role="alert" id="familySaveError"></p></form>`);
    $('#ff',pane).oninput=e=>draft.family=e.target.value;$('#fzh',pane).oninput=e=>draft.zh=e.target.value;
    $$('[data-kin]',pane).forEach(card=>{const p=[draft.me,...draft.people].find(p=>p.id===card.dataset.kin);
      $$('[data-f]',card).forEach(input=>{
        const field=input.dataset.f;
        if(!input.matches('select')){input.oninput=()=>{p[field]=input.value;};return;}
        input.onchange=()=>{
          if(field==='spouseId'){
            const partnerLink=result.relations.find(r=>r.kind==='spouse' && (r.a===p.id || r.b===p.id));
            const oldId=partnerLink && (partnerLink.a===p.id ? partnerLink.b : partnerLink.a);
            const previous=[draft.me,...draft.people].find(q=>q.id===oldId);
            if(previous)previous.spouseId='';
            const next=[draft.me,...draft.people].find(q=>q.id===input.value);
            if(next)next.spouseId=p.id;
          }
          p[field]=input.value;draw();
        };
      });

    });
    $$('[data-remove]',pane).forEach(b=>b.onclick=()=>{
      draft.people=draft.people.filter(p=>p.id!==b.dataset.remove);
      for(const p of [draft.me,...draft.people]){if(p.parentId===b.dataset.remove)p.parentId='';if(p.spouseId===b.dataset.remove)p.spouseId='';}draw();
    });
    $('#anotherKin',pane).onclick=()=>{const p={id:uid(),rel:'Relative',call:'',name:''};draft.people.push(p);draw();$('[data-kin="'+p.id+'"] input')?.focus();};
    $('#moreFamily',pane).onclick=()=>startFamilySetup({...ctx,draft});
    $('#familyReview',pane).onsubmit=async e=>{
      e.preventDefault();const button=$('#createFamily',pane);button.disabled=true;
      try{await S.store.createFamilyTree(materializeDraft(draft,requestId,true));close();emit('created-family');}
      catch(err){$('#familySaveError',pane).textContent=err.message;button.disabled=false;}
    };
  }
  draw();
}


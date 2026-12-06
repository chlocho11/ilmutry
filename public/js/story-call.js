import { $, esc, open, close, onPanelClose, toast, asrLang, langOf, uid, chatThread } from './util.js';
import { S, teller, displayName, storiesOf, emit } from './state.js';
import { relationTo } from './kin.js';
import { conversationOptions, makeSession, callContext, conversationJournal, arrangeTurn, voiceDrafts } from './conversation.js';
import { companionTurn, wrapConversation, say, stopSpeaking, changesSubject, answerToConsent } from './ai.js';
import { openVoiceInput, echoes } from './orb.js';
import { startRealtimeCall } from './realtime.js';

let active=null;
onPanelClose(()=>{ if (active) void active.leave(); });
window.addEventListener('pagehide',()=>{ if (active) void active.leave(); });
const languages=['English','Bahasa Melayu','华语','广东话','福建话','客家话','தமிழ்','Mix lah'];
const isZh=s=>/[一-鿿]/.test(s);
const isMalay=s=>asrLang(s || '')==='ms';
function when(at) {
  const days=Math.max(0,Math.floor((Date.now()-Date.parse(at))/86400000));
  return !days ? 'last talked today' : days===1 ? 'last talked yesterday' : 'last talked '+days+' days ago';
}
function consentLine(p,elder,lang) {
  if (elder) return 'Shall I save this for the family?';
  const l=lang || asrLang(p.language || '');
  return l==='zh' ? '要现在存起来，还是下次再讲？' : l==='ms' ? 'Nak simpan sekarang atau sambung lain kali?' : 'Shall we save this now, or keep it for another day?';
}
export function openStoryCall(opts,onReview) {
  const p=teller(); if (!p) return;
  const fid=S.family.id, store=S.store, elder=!!opts.elder;
  const journal=conversationJournal(store,S.user?.id || 'demo',fid,()=>S.family?.id===fid ? S.snap?.conversations : null);
  const choices=conversationOptions(p.id,journal.rows(),storiesOf(p.id));
  const name=displayName(p);
  function start(choice,existing) {
    const session=existing || makeSession({familyId:fid,person:p,choice,
      mode:choices.primary || journal.rows().some(c=>c.person_id===p.id) ? 'new':'first',
      focus:opts.gap ? {gap:opts.gap} : opts.today ? {today:true} : opts.question ? {question:opts.question}:null});
    run(session);
  }
  if (opts.story) return start({story:opts.story,conversation:journal.rows().filter(c=>c.chapter_id===opts.story.id).sort((a,b)=>b.updated_at.localeCompare(a.updated_at))[0]});
  if (opts.gap || opts.today || opts.question || !choices.primary) return start();
  const optHtml=(choice,i)=>{const c=choice.conversation,s=choice.story;
    return `<button class="call-choice ${i===0?'primary':''}" data-continue="${i}"><span><strong>${esc(c?.title || s?.title || 'Our conversation')}</strong><small>${s?.year?esc(s.year)+' · ':''}${c?esc(when(c.updated_at)):'From the family book'}</small></span><span>Continue ›</span></button>`;};
  const all=[choices.primary,...choices.others];
  const pane=open(`<section class="voice-room" aria-labelledby="pickStoryTitle"><header class="room-bar">
    <div class="voice-stamp" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <div><h2 id="pickStoryTitle">Choose a story</h2><p>${esc(name)}’s family book</p></div></header>
    <div class="room-thread picker-choices">${optHtml(all[0],0)}
    <button class="call-choice" id="newStory"><span><strong>Start a new story</strong><small>Talk about another memory</small></span><span aria-hidden="true">＋</span></button>
    ${!elder && all.length>1 ? '<h3>Other stories</h3>'+all.slice(1).map((c,i)=>optHtml(c,i+1)).join(''):''}
    ${S.cfg.sampleVoiceSignIn && !elder?'<button class="mode-switch" id="voiceLogin">Sign in for live voice</button>':''}</div></section>`);
  pane.querySelectorAll('[data-continue]').forEach(b=>b.onclick=()=>start(all[+b.dataset.continue]));
  $('#newStory',pane).onclick=()=>start();
  const signIn=$('#voiceLogin',pane);if(signIn)signIn.onclick=()=>{close();emit('sample-voice-sign-in');};

  function run(session) {
    let closed=false, ending=false, saving=false, typed=opts.typed===true, phase='talk', status='connecting', lastSpoken='', lastLang='', quietUntil=0;
    let live=null,input=null, connecting=null, activeLive=false, hasHeadphones=localStorage.getItem('rooted_earphones')==='1';
    let lastWrap='', pendingUploads=Promise.resolve(), speechId=0, replyId=0, interim=null, errorText='',consentAt=0;
    const orders=new Map();
    const abort=new AbortController();
    const rec=session.record;
    const token=journal.begin(rec.id);
    const drafts=voiceDrafts(S.user?.id || 'demo',rec,store);
    const pane=open(`<section class="voice-room" aria-labelledby="storyChatTitle"><header class="room-bar">
      <div class="voice-stamp" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><div>
      <h2 id="storyChatTitle">${session.mode==='continue'?esc(rec.title || 'Continue your story'):'Story chat'}</h2><p>${esc(name)}’s family book</p></div></header>
      <div class="room-thread" id="chat" tabindex="0" aria-label="Chat history"></div>
      <div class="room-dock"><div class="room-notice" id="callConsent" hidden></div><p class="room-issue" id="callNote" role="status"></p>
      ${S.cfg.sampleVoiceSignIn?'<button id="voiceLogin">Sign in for live voice</button>':''}
      <div class="room-presence"><span class="status-dot" aria-hidden="true"></span><span id="callStatus" role="status"></span><button id="callOrb" hidden>Interrupt</button></div>
      <div class="room-composer" id="callComposer" hidden><textarea id="txt" placeholder="Write a message…" aria-label="Your reply" rows="1"></textarea><button id="send" aria-label="Send reply">Send</button></div>
      <div class="room-actions"><button class="mode-switch" id="typeMode">Use keyboard</button><select id="callLang" aria-label="Call language"><option value="">Language</option>${languages.map(l=>'<option>'+esc(l)+'</option>').join('')}</select>
      <details class="room-more"><summary>More</summary><div><button id="keepLater">Keep for later</button><button id="headphones" aria-pressed="${hasHeadphones}">Earphones</button></div></details>
      <button class="finish-chat" id="finish">Finish story</button></div>
      <p class="room-privacy">Please leave out IC numbers, bank and health details.</p></div></section>`);
    const q=id=>$('#'+id,pane), thread=chatThread(q('chat'),session.earlier);
    thread.render(session.turns);
    if(languages.includes(p.language))q('callLang').value=p.language;
    const work={leave}; active=work;
    const context=()=>callContext({session,person:p,conversations:journal.rows(),stories:storiesOf(p.id),
      familyPeople:S.snap.people.map(o=>({name:o.name,call:o.call_name,relation:o.id===p.id?'self':relationTo(S.g,p.id,o.id)})),elder});
    const hasStory=()=>rec.turns.some(t=>t.role==='user');
    function draw() {
      if (closed || active!==work) return;
      const messages={connecting:'Connecting microphone…',listening:'Listening to you',thinking:'Rooted is thinking…',speaking:'Rooted is speaking',analysing:'Preparing your story…'};
      q('callStatus').textContent=typed && status==='listening'?'Keyboard mode':messages[status] || status;
      pane.querySelector('.room-presence').dataset.state=typed?'typing':status;
      q('callOrb').hidden=typed || status!=='speaking';
      q('callNote').textContent=errorText;
      q('callComposer').hidden=!typed;
      q('typeMode').textContent=typed?'Use microphone':'Use keyboard';
      q('finish').disabled=!hasStory() || ending;
      q('send').disabled=ending || (!activeLive && status==='thinking');
      const consent=q('callConsent');
      if(consent.dataset.phase===phase)return;
      consent.dataset.phase=phase;consent.hidden=phase==='talk';
      if (phase==='correction') q('callConsent').innerHTML='<button class="btn amb" id="noChanges">No changes, carry on</button>';
      if (phase==='consent') q('callConsent').innerHTML='<div class="row"><button class="btn amb" id="saveChoice">'+(elder?'Yes, save it':'Review and save')+'</button><button class="btn ghost" id="laterChoice">Not yet</button></div>';
      if (q('noChanges')) q('noChanges').onclick=askConsent;
      if (q('saveChoice')) q('saveChoice').onclick=()=>end('save');
      if (q('laterChoice')) q('laterChoice').onclick=()=>end('later');
    }
    function checkpoint() {
      rec.turns=[...session.earlier,...session.turns]; rec.updated_at=new Date().toISOString();
      if (!rec.title) rec.title=shortTitle(session.turns.find(t=>t.role==='user')?.text);
      return journal.write(rec,token).catch(()=>{errorText='Family sync paused. Your conversation is kept on this device.'; draw();});
    }
    function append(role,text,meta={}) {
      if (!text?.trim()) return;
      const itemId=meta.itemId || (meta.order!=null ? uid():null);
      if (itemId && meta.order!=null) orders.set(itemId,meta.order);
      arrangeTurn(session.turns,{role,text:text.trim(),at:new Date().toISOString(),...(itemId?{item_id:itemId}:{})},orders);
      if (role==='user' && itemId) {
        const clip=session.clips.find(c=>c.itemId===itemId); if (clip) clip.transcript=text.trim();
      }
      if (role==='assistant') lastSpoken=text;
      else lastLang=langOf(text);
      thread.render(session.turns,role);void checkpoint();draw();
    }
    async function wrap() {
      const stamp=rec.turns.length+':'+rec.recording_paths.length;
      if (stamp===lastWrap) return;
      const wrapped=await wrapConversation(structuredClone(rec));
      if (rec.turns.length+':'+rec.recording_paths.length!==stamp) return;
      lastWrap=stamp; Object.assign(rec,wrapped); await checkpoint();
    }
    async function uploadClip(clip) {
      const complete=await drafts.upload(clip);
      Object.assign(clip,complete);
      if (!rec.recording_paths.includes(clip.path)) rec.recording_paths.push(clip.path);
      if (clip.itemId) clip.transcript=rec.turns.find(t=>t.item_id===clip.itemId)?.text || clip.transcript;
      await checkpoint();
    }
    async function keepClip(clip) {
      if (!clip.blob?.size) return;
      const saved={...clip,id:uid(),scope:drafts.scope,at:Date.now(),ext:clip.ext || (/mp4/.test(clip.blob.type)?'m4a':/ogg/.test(clip.blob.type)?'ogg':'webm')};
      session.clips.push(saved);
      pendingUploads=pendingUploads.catch(()=>{}).then(()=>uploadClip(saved));
      try { await pendingUploads; } catch { errorText='A voice clip is waiting to upload. It can be retried when you return.'; draw(); }
    }
    pendingUploads=drafts.list().then(async clips=>{
      for (const clip of clips) {
        if (session.clips.some(c=>c.id===clip.id)) continue;
        session.clips.push(clip);await uploadClip(clip);
      }
    }).catch(()=>{});
    async function stopMedia() {
      speechId++; stopSpeaking(); abort.abort();
      const call=live,voice=input; live=null;input=null;activeLive=false;
      await Promise.allSettled([call?.stop(),voice?.stop(),connecting]); await pendingUploads.catch(()=>{});
    }
    async function leave() {
      if (closed || ending) return;
      closed=true; if(active===work) active=null;
      // Save a partial spoken turn if the transport died before its final caption.
      if (interim?.role==='user' && interim.text?.trim()) append('user',interim.text,interim);
      void checkpoint(); await stopMedia(); await wrap();
    }
    async function end(choice) {
      if (ending || closed || (choice==='save' && !hasStory())) return;
      ending=true; status='analysing'; draw();
      if (interim?.role==='user' && interim.text?.trim()) append('user',interim.text,interim);
      await stopMedia(); await wrap();
      if (choice==='later') { closed=true; active=null; close(); return toast('Ready to continue another day.'); }
      if (!q('callOrb') || !document.getElementById('ov')?.classList.contains('on')) { closed=true; if(active===work) active=null; return; }
      try {
        for (const clip of session.clips.filter(c=>!c.path)) {
          await uploadClip(clip);
        }
        await checkpoint(); closed=true; active=null; saving=true;
        await onReview({session,journal,drafts,elder,back:()=>start(null,session)});
      } catch (e) { if (!saving) { ending=false; typed=true; errorText='Unable to save your voice clip. Please try again.'; draw(); } else { toast('Could not prepare the chapter. Your conversation is still open.'); start(null,session); } }
    }
    function setStatus(value) { status=value; draw(); }
    async function speak(text) {
      if (closed || ending) return;
      if (typed) {setStatus('listening');return;}
      const ticket=++speechId; setStatus('speaking'); await say(text,langOf(text),elder?.84:.94);
      if (ticket!==speechId || closed || ending) return;
      quietUntil=performance.now()+450; setStatus('listening');
    }
    function prompt(text) {
      if (activeLive && live) {
        live.requestReply('Ask this question in the current spoken language of the conversation. Preserve its meaning and wait for the answer. Reference wording: '+JSON.stringify(text));
      }
      else { append('assistant',text); void speak(text); }
    }
    function askConsent() { if(ending || closed) return; phase='consent';consentAt=session.turns.length;prompt(consentLine(p,elder,lastLang)); draw(); }
    function askCorrection() {
      if (elder) return askConsent();
      phase='correction';
      const detail=(session.turns.filter(t=>t.role==='user').at(-1)?.text || session.earlier.filter(t=>t.role==='user').at(-1)?.text || '').slice(-70);
      prompt(isZh(detail)?`你讲到「${detail}」。还有什么要补充或改的吗？`:isMalay(p.language)?`Tadi ada sebut “${detail}”. Ada apa-apa nak tambah atau betulkan?`:`You mentioned “${detail}”. Anything you’d like to add or correct?`); draw();
    }
    async function fallbackReply() {
      const ticket=++replyId; setStatus('thinking');
      const result=await companionTurn(context());
      if (closed || ending || ticket!==replyId) return;
      if (result.start_new && session.mode==='continue') return switchTopic(null,true);
      if (phase==='consent' && result.save_choice && session.turns.slice(consentAt).some(t=>t.role==='user')) return end(result.save_choice);
      if (phase==='consent') return askConsent();
      rec.unfinished_topics=result.unfinished_topics || rec.unfinished_topics;
      if ((result.ready_to_wrap_up || result.wants_to_stop) && elder) return askConsent();
      if (result.ready_to_wrap_up || result.wants_to_stop) phase='correction';
      append('assistant',result.reply); await speak(result.reply);
    }
    async function switchTopic(text,moveLast=false) {
      if (closed || ending) return;
      if(moveLast) {
        const last=session.turns.findLastIndex(t=>t.role==='user');
        if(last>=0) {
          text=session.turns[last].text;
          session.turns.slice(last).forEach(t=>t.topic_transition=true);
          await checkpoint();
        }
      }
      closed=true; active=null; await stopMedia(); await wrap();
      const next=makeSession({familyId:fid,person:p,mode:'new'});
      if(text) next.turns.push({role:'user',text,at:new Date().toISOString()});
      run(next);
    }
    function userTurn(text,fromLive=false,meta={}) {
      if (closed || ending || !text.trim()) return;
      if (session.mode==='continue' && changesSubject(text)) return void switchTopic(text);
      if (phase==='consent') {
        const answer=answerToConsent(text,true);
        if (answer) return void end(answer);
      }
      append('user',text,meta);
      if (phase==='correction') return askConsent();
      if(!fromLive) void fallbackReply();
    }
    function fallbackError(e) {
      if (ending || closed) return;
      typed=true; errorText=e.message || 'You can continue by typing.'; draw();
    }
    function listen() {
      let loudSince=0;
      const task=openVoiceInput({language:asrLang(p.language || ''),names:S.snap.people.map(displayName).join(', '),
        canListen:()=>!typed && !closed && !ending && status==='listening' && performance.now()>quietUntil,
        onLevel:level=>{
          if (hasHeadphones && status==='speaking' && level>.1) { loudSince=loudSince || performance.now(); if (performance.now()-loudSince>250) interrupt(); }
          else loudSince=0;
        },onText:t=>{if (!echoes(t,lastSpoken)) userTurn(t);},
        onCaption:text=>{interim={role:'user',text};thread.caption('user',text);},
        onRecording:clip=>{interim=null;return keepClip(clip);},onError:fallbackError
      }).then(async value=>{if (closed || ending || typed) await value.stop(); else input=value;}).catch(fallbackError);
      connecting=task; return task;
    }
    function interrupt(){ speechId++; stopSpeaking(); live?.interrupt(); quietUntil=0;setStatus('listening'); }
    async function connectLive() {
      activeLive=true;
      try {
        const next=await startRealtimeCall({context:context(),elder,getLanguage:()=>p.language,signal:abort.signal,
          onStatus:v=>{if(!closed && !ending) setStatus(v);},
          onCaption:t=>{if (!closed && !ending) {if(t.role==='user')interim=t;thread.caption(t.role,t.text);}},
          onTurn:t=>{if(closed || ending)return;if(t.role==='user'){interim=null;userTurn(t.text,true,t);}else append('assistant',t.text,t);},
          onDecision:d=>{
            if(closed || ending)return;
            rec.unfinished_topics=d.unfinished_topics || [];void checkpoint();
            if (phase==='consent' && d.save_choice && session.turns.slice(consentAt).some(t=>t.role==='user')) return void end(d.save_choice);
            if (d.start_new && session.mode==='continue') return void switchTopic(null,true);
            if ((d.ready_to_wrap_up || d.wants_to_stop) && phase==='talk') askCorrection();
          },
          onRecording:(blob,meta={})=>keepClip({blob,itemId:meta.itemId,transcript:''}),
          onError:e=>{
            if (closed || ending || !activeLive) return;
            activeLive=false; live?.stop(); live=null; fallbackError(e); setStatus('listening');
            if (interim?.role==='user') append('user',interim.text,interim);
            interim=null; void checkpoint();
          }});
        if (closed || ending || !activeLive) await next.stop();
        else {live=next;live.setMuted(typed);}
      } catch(e) {
        if (closed || ending) return;
        activeLive=false; fallbackError(e); if (!session.turns.length) await fallbackReply(); else setStatus('listening');
      }
    }
    q('callOrb').onclick=()=>{if (status==='speaking') interrupt(); else if (typed) q('typeMode').click();};
    q('finish').onclick=()=>{ if (phase==='correction') askConsent(); else if (phase==='talk') askCorrection(); };
    q('keepLater').onclick=()=>end('later');
    if(q('voiceLogin'))q('voiceLogin').onclick=async()=>{await leave();close();emit('sample-voice-sign-in');};
    q('headphones').onclick=e=>{hasHeadphones=!hasHeadphones;localStorage.setItem('rooted_earphones',hasHeadphones?'1':'0');e.currentTarget.setAttribute('aria-pressed',String(hasHeadphones));};
    q('typeMode').onclick=()=>{
      typed=!typed; live?.setMuted(typed); if(typed){interrupt();const previous=input;input=null;void previous?.stop();q('txt').focus();}
      else if(!input && !activeLive){if(S.cfg.ai?.realtime) connecting=connectLive();else void listen();} draw();
    };
    q('callLang').onchange=e=>{
      const language=e.target.value;if(!language)return;
      p.language=language;void store.update('people',p.id,{language}).catch(()=>{});
      if(live) live.setLanguage(language);
      else if(!activeLive) void fallbackReply();
    };
    q('send').onclick=()=>{
      const box=q('txt'), text=box.value.trim();if(!text || q('send').disabled)return;
      if (activeLive && !live) return;
      box.value='';if(live) live.sendText(text); else {interrupt();userTurn(text);}
    };
    q('txt').onkeydown=e=>{if(e.key==='Enter' && !e.shiftKey && !e.isComposing){e.preventDefault();q('send').click();}};
    draw(); void checkpoint();
    if(typed){q('txt').focus();void fallbackReply();}
    else if(S.cfg.ai?.realtime) connecting=connectLive();
    else { void listen(); void fallbackReply(); }
  }
}
function shortTitle(text){return (text || '').split(/\s+/).slice(0,6).join(' ').slice(0,65);}

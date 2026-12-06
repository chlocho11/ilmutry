import { $, close, esc, isOpen } from './util.js';
import { S, teller, displayName, emit, storiesOf } from './state.js';
import { storyChat } from './story.js';
import { stopSpeaking } from './ai.js';

export function isElder(){return S.elder;}
export function enterElder(){
  if (!teller()) return;
  S.elder=true; document.body.classList.add('elder'); localStorage.setItem('rooted_elder','1');
  showElderHome(); storyChat({elder:true});
}
export function exitElder(){
  if (isOpen()) close();
  stopSpeaking(); S.elder=false; document.body.classList.remove('elder');localStorage.removeItem('rooted_elder');
  $('#elder').hidden=true; $('#elderBack')?.remove(); emit('go','path');
}
export function showElderHome(){
  const p=teller(), el=$('#elder'); if(!p) return;
  el.hidden=false; $('#elderBack')?.remove();
  el.innerHTML=`<div class="etop"><b>Rooted · ${esc(displayName(p))}</b>
    <button class="ebtn hold" id="eExit" aria-label="Hold to leave elder mode"><i></i>Hold to exit</button></div>
    <h2 class="hello">${esc(displayName(p))}, tell us a story</h2>
    <button class="big" id="eBig" aria-label="Talk to Rooted"><span class="ic" aria-hidden="true">◉</span>Talk to Rooted</button>
    <div class="erow"><button class="ebtn" id="eFilm">Watch my film</button></div>`;
  $('#eBig').onclick=()=>storyChat({elder:true});
  $('#eFilm').disabled=!storiesOf(p.id).length;
  $('#eFilm').onclick=()=>{
    stopSpeaking();el.hidden=true;
    const back=document.createElement('button');back.id='elderBack';back.className='tb pri';back.textContent='Back to talking';
    back.style.cssText='position:fixed;left:50%;transform:translateX(-50%);top:calc(70px + var(--safe-t));z-index:9;min-height:52px';
    back.onclick=showElderHome;document.body.appendChild(back);emit('go','film');emit('play');
  };
  const exit=$('#eExit');let timer;
  exit.onpointerdown=()=>{exit.classList.add('down');timer=setTimeout(exitElder,1400);};
  exit.onpointerup=exit.onpointercancel=exit.onpointerleave=()=>{clearTimeout(timer);exit.classList.remove('down');};
  exit.onkeydown=e=>{if(e.key==='Enter' || e.key===' '){e.preventDefault();exitElder();}};
}

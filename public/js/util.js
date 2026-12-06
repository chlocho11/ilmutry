// Small DOM and text helpers shared by every screen.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
export const nowY = new Date().getFullYear();

let toastT;
export function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
}

// One overlay panel at a time. open(html) returns the pane so callers can wire events.
const listeners = new Set();
export function onPanelClose(fn) { listeners.add(fn); }
export function open(html) {
  const ov = $('#ov'), pane = $('#pane');
  pane.innerHTML = html; ov.scrollTop = 0; ov.classList.add('on');
  const f = pane.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 50);
  return pane;
}
export function close() { $('#ov').classList.remove('on'); listeners.forEach(f => f()); }
export const isOpen = () => $('#ov').classList.contains('on');

// Keep completed messages stable while live captions change. Follow new speech
// only when the reader is already near the end of the conversation.
export function chatThread(container, earlier=[]) {
  function bubble(role, text) {
    const row=document.createElement('div');
    row.className='msg '+(role==='user'?'me':'ai');
    const label=document.createElement('span');
    label.className='bubble-speaker';label.textContent=role==='user'?'You':'Rooted';
    const words=document.createElement('div');words.textContent=text;
    row.append(label,words);return row;
  }
  function divider(text) {
    const line=document.createElement('div');line.className='call-divider';line.textContent=text;
    container.append(line);
  }
  if(earlier.length){
    divider('Last time');
    for(const t of earlier){const row=bubble(t.role,t.text);row.classList.add('earlier');container.append(row);}
    divider('Today');
  }
  const log=document.createElement('div');
  log.setAttribute('role','log');log.setAttribute('aria-label','Conversation messages');
  const pending=document.createElement('div');pending.setAttribute('aria-hidden','true');
  container.append(log,pending);
  const nearEnd=()=>container.scrollHeight-container.clientHeight-container.scrollTop<64;
  function clearCaption(role){pending.querySelector(role==='user'?'.me':'.ai')?.remove();}
  return {
    render(turns,completedRole){
      const follow=!log.childElementCount || nearEnd();
      if(completedRole)clearCaption(completedRole);
      turns.forEach((t,i)=>{
        const text=t.text ?? t.content;
        const old=log.children[i];
        if(old && old.classList.contains(t.role==='user'?'me':'ai') && old.lastElementChild.textContent===text)return;
        const row=bubble(t.role,text);
        if(old)old.replaceWith(row);else log.append(row);
      });
      while(log.childElementCount>turns.length)log.lastElementChild.remove();
      if(follow)container.scrollTop=container.scrollHeight;
    },
    caption(role,text){
      const follow=nearEnd();
      const row=pending.querySelector(role==='user'?'.me':'.ai');
      if(!text)clearCaption(role);
      else if(row)row.lastElementChild.textContent=text;
      else pending.append(bubble(role,text));
      if(follow)container.scrollTop=container.scrollHeight;
    }
  };
}

// Labels for a story's year.
export const ylab = s => s.is_today ? 'Today' : s.year ? (s.approx ? 'c. ' : '') + s.year : 'Undated';
export const sortKey = s => s.is_today ? 99999 : (s.year ?? 90000);
export const era = a => a == null ? '' : a < 13 ? 'Childhood' : a < 21 ? 'Youth' : a < 36 ? 'Young adult' : a < 60 ? 'Raising a family' : 'Later years';

// Guess the language of a piece of text for speech and transcription.
export function langOf(text) {
  if (/[一-鿿]/.test(text)) return 'zh';
  if (/\b(saya|kami|tak|dia|sudah|pergi|dengan|rumah|kerja|dulu|anak)\b/i.test(text)) return 'ms';
  return 'en';
}
// Map a storyteller's spoken language to a speech-to-text hint.
export function asrLang(language = '') {
  const l = language.toLowerCase();
  if (/hokkien|cantonese|hakka|teochew|mandarin|chinese|华|中文|粤|福建|客家|hainan|foochow/.test(l)) return 'zh';
  if (/malay|melayu|bahasa|kelantan|terengganu|kedah|sabah|sarawak/.test(l)) return 'ms';
  if (/english|manglish/.test(l)) return 'en';
  return '';
}
export function pronoun(p) { return p?.gender === 'f' ? ['she', 'her', 'herself'] : p?.gender === 'm' ? ['he', 'his', 'himself'] : ['they', 'their', 'themselves']; }
export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

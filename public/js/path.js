// The life path: a road from dawn (childhood) to night (later years). Every chapter is a stop,
// gaps of 10+ years become "untold years" stops, and a glowing walker travels to the stop you pick.
import { $, $$, esc, nowY, ylab, era, isOpen, pronoun } from './util.js';
import { svgScene, mini } from './scenes.js';
import { S, teller, storiesOf, ageAt, displayName, me } from './state.js';

const RAMP = [[0, '#2b2a44'], [.12, '#9a6a5e'], [.35, '#b39a76'], [.6, '#c08446'], [.8, '#5b3242'], [1, '#141220']];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lerpC = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const skyAt = t => { t = Math.max(0, Math.min(1, t)); for (let i = 1; i < RAMP.length; i++) if (t <= RAMP[i][0]) { const [a, ca] = RAMP[i - 1], [b, cb] = RAMP[i]; return lerpC(ca, cb, (t - a) / (b - a)); } return RAMP.at(-1)[1]; };
function catmull(P, seg = 24) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || P[i + 1];
    for (let s = 0; s < seg; s++) {
      const t = s / seg, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => .5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push(P.at(-1)); return out;
}

let PATH = null, walkPos = null, dragged = false, handlers = {};
let walkNumber = 0;
export function resetWalker() {
  walkNumber++;
  walkPos = null;
  $('#pathv').scrollLeft = 0;
}

export function lifeStops(stories, born, currentYear = nowY) {
  const stops = [];
  let previous = null;
  for (const c of stories) {
    const year = c.is_today ? currentYear : c.year;
    if (year != null) {
      if (previous != null && year - previous >= 10) stops.push({ gap: true, a: previous, b: year });
      else if (previous == null && born && year - born >= 14) stops.push({ gap: true, a: born, b: year, first: true });
      previous = year;
    }
    stops.push({ c });
  }
  if (!stories.length) stops.push({ empty: true });
  if (!stories.some(c => c.is_today)) stops.push({ todo: true });
  return stops;
}

export function renderPath(h = {}, newIds = []) {
  handlers = h;
  const p = teller(), pin = $('#pin');
  if (!p) { pin.innerHTML = ''; $('#phead').innerHTML = ''; return; }
  const L = storiesOf(p.id), H = innerHeight, Wv = innerWidth, mob = Wv < 700, [p1] = pronoun(p);
  const born = p.born_year;
  const pageName = me()?.person_id === p.id ? 'Your page' : displayName(p) + "'s page";
  $('#phead').innerHTML = `<div class="kick">${esc(pageName)} · ${esc(S.family.name)} · ${L.length} ${L.length === 1 ? 'chapter' : 'chapters'}</div><h1>The Life of ${esc(p.name)}</h1><p>${p.other_name ? `<span class="zh">${esc(p.other_name)}</span> · ` : ''}${born ? 'born ' + born : 'birth year unknown'}${p.birthplace ? ' in ' + esc(p.birthplace) : ''}</p>`;
  const stops = lifeStops(L, born);
  const gap = mob ? 210 : Math.max(250, Math.min(330, Wv * .26)), pad = mob ? 130 : Math.max(220, Wv * .22);
  const W = Math.max(Wv, pad * 2 + (stops.length - 1) * gap + (mob ? 0 : 120));
  const ry = H * (mob ? .64 : .66), hz = H * (mob ? .5 : .5), amp = Math.min(44, H * .05);
  const life = born ? Math.max(70, nowY - born + 5) : 85;
  stops.forEach((s, k) => {
    s.x = pad + k * gap; s.y = ry + (k % 2 ? -amp : amp);
    s.age = s.c ? ageAt(p, s.c) : s.gap && born ? (s.a + s.b) / 2 - born : s.todo && born ? nowY - born : null;
    s.t = s.age == null ? (s.todo ? .95 : k / Math.max(1, stops.length)) : Math.min(1, Math.max(0, s.age / life));
  });
  const pts = catmull([{ x: -80, y: ry }, ...stops.map(s => ({ x: s.x, y: s.y })), { x: W + 80, y: ry }]);
  const gstops = [`<stop offset="0" stop-color="${skyAt(Math.max(0, stops[0].t - .12))}"/>`, ...stops.map(s => `<stop offset="${(s.x / W).toFixed(4)}" stop-color="${skyAt(s.t)}"/>`), `<stop offset="1" stop-color="${skyAt(Math.min(1, stops.at(-1).t + .05))}"/>`].join('');
  const hill = (x, a, b, c) => hz + Math.sin(x / a) * b + Math.sin(x / c + 1.3) * b * .6;
  const hl = (a, b, c, off) => { let d = `M0 ${H}`; for (let x = 0; x <= W + 24; x += 24) d += ` L${x} ${(hill(x, a, b, c) + off).toFixed(1)}`; return d + ` L${W + 24} ${H}Z`; };
  const tAtX = x => { let s = stops[0]; for (const q of stops) if (q.x <= x) s = q; const n = stops[stops.indexOf(s) + 1]; if (!n) return s.t; return s.t + (n.t - s.t) * Math.max(0, Math.min(1, (x - s.x) / (n.x - s.x))); };
  let stars = ''; for (let i = 0; i < 220; i++) { const x = (i * 137.5) % W, y = (i * 71.3) % (hz * .9); const t = tAtX(x); if (t > .78 || t < .06) stars += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${i % 7 ? 1 : 1.6}" fill="#fff" opacity="${(.25 + ((i * 13) % 10) / 20).toFixed(2)}"/>`; }
  const yAt = x => { for (let i = 1; i < pts.length; i++) if (pts[i].x >= x) { const a = pts[i - 1], b = pts[i]; return a.y + (b.y - a.y) * ((x - a.x) / ((b.x - a.x) || 1)); } return pts.at(-1).y; };
  let lamps = ''; for (let x = 120; x < W; x += 170) { if (tAtX(x) < .62) continue; lamps += `<g transform="translate(${x} ${yAt(x) - 20})"><rect x="-1.5" y="-46" width="3" height="46" fill="#0d0b09"/><circle cy="-48" r="4" fill="#ffd79a"/><circle cy="-48" r="34" fill="url(#lg)"/></g>`; }
  const sun = stops.find(s => s.t > .2 && s.t < .5) || stops[0];
  const road = pts.map((q, i) => (i ? 'L' : 'M') + q.x.toFixed(1) + ' ' + q.y.toFixed(1)).join(' ');
  const vs = mob ? 86 : Math.round(Math.max(96, Math.min(124, H * .14))) + (S.elder ? 16 : 0);
  pin.style.width = W + 'px';
  const photo = c => c.photo_path ? `<img alt="" data-media="${esc(c.photo_path)}" data-scene="${esc(c.scene)}">` : svgScene(c.scene);
  pin.innerHTML = `<svg class="bgsv" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>
    <linearGradient id="sk" x1="0" y1="0" x2="${W}" y2="0" gradientUnits="userSpaceOnUse">${gstops}</linearGradient>
    <linearGradient id="vd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e0c0a" stop-opacity=".55"/><stop offset=".45" stop-color="#0e0c0a" stop-opacity="0"/></linearGradient>
    <radialGradient id="lg"><stop offset="0" stop-color="#ffd79a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd79a" stop-opacity="0"/></radialGradient>
    <radialGradient id="sn"><stop offset="0" stop-color="#ffe7bf" stop-opacity=".9"/><stop offset=".25" stop-color="#ffd59a" stop-opacity=".35"/><stop offset="1" stop-color="#ffd59a" stop-opacity="0"/></radialGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#sk)"/><rect width="${W}" height="${H}" fill="url(#vd)"/>${stars}
    <circle cx="${sun.x}" cy="${hz * .42}" r="${H * .22}" fill="url(#sn)"/><circle cx="${sun.x}" cy="${hz * .42}" r="${H * .03}" fill="#fff1d6" opacity=".85"/>
    <circle cx="${W - pad * .6}" cy="${hz * .3}" r="${H * .022}" fill="#efe6d6" opacity=".7"/>
    <path d="${hl(260, 22, 110, -30)}" fill="#2a231e" opacity=".55"/>
    ${stops.filter(s => s.c).map(s => `<g transform="translate(${s.x + gap / 2} ${(hill(s.x + gap / 2, 180, 16, 70) + 4).toFixed(1)}) scale(${mob ? .8 : 1})">${mini(s.c.scene, s.t > .6)}</g>`).join('')}
    <path d="${hl(180, 16, 70, 4)}" fill="#1a1612"/><path d="${hl(120, 8, 40, H * .1)}" fill="#120f0d" opacity=".9"/>
    <path d="${road}" stroke="#0b0908" stroke-width="${mob ? 30 : 38}" fill="none" stroke-linecap="round"/>
    <path d="${road}" stroke="#d9c7a6" stroke-opacity=".22" stroke-width="${mob ? 24 : 30}" fill="none"/>
    <path d="${road}" stroke="#d9a35b" stroke-opacity=".55" stroke-width="2" stroke-dasharray="10 14" fill="none"/>${lamps}</svg>
   ${stops.map((s, k) => {
     const up = k % 2 === 0, top = up ? s.y - vs - (mob ? 96 : 108) : s.y + 16, st = `left:${s.x}px;top:${top}px;--vs:${s.c ? vs : Math.round(vs * .8)}px`;
     if (s.c) return `<button class="stop ${up ? 'up' : ''} ${newIds.includes(s.c.id) ? 'new' : ''}" data-id="${esc(s.c.id)}" style="${st}" aria-label="${esc(ylab(s.c) + ', ' + s.c.title)}">
       <div class="vig">${photo(s.c)}</div><div><div class="y">${esc(ylab(s.c))}</div><div class="t">${esc(s.c.title)}</div><div class="e">${esc(era(s.age))}</div>${s.c.status === 'draft' ? '<span class="chk">New · to check</span>' : ''}</div></button>`;
     if (s.gap) return `<button class="stop gap ${up ? 'up' : ''}" data-gap="${s.a}-${s.b}" style="${st}"><div class="vig">?</div><div><div class="y">${s.a} - ${s.b}</div><div class="t">${s.first ? 'The early years, untold' : 'Untold years'}</div><div class="ask">Ask about these years</div></div></button>`;
     if (s.todo) return `<button class="stop gap ${up ? 'up' : ''}" data-todo="1" style="${st}"><div class="vig">+</div><div><div class="y">Today</div><div class="t">What ${p1} want${p1 === 'they' ? '' : 's'} us to remember</div><div class="ask">Add this chapter</div></div></button>`;
     return `<button class="stop gap ${up ? 'up' : ''}" data-empty="1" style="${st}"><div class="vig">+</div><div><div class="y">Start here</div><div class="t">Add the first story</div><div class="ask">Type, paste or speak it</div></div></button>`;
   }).join('')}
   ${stops.map(s => `<i class="rdot" style="left:${s.x}px;top:${s.y}px"></i>`).join('')}<div class="walker" id="walker"></div>`;
  PATH = { pts, stops, yAt };
  hydrateMedia(pin);
  const first = stops.find(s => s.c) || stops[0];
  if (walkPos == null || walkPos > W) walkPos = first.x - 60; placeWalker(walkPos);
  $$('[data-id]', pin).forEach(b => b.onclick = () => { if (dragged) return; const s = stops.find(q => q.c && q.c.id === b.dataset.id); walkTo(s.x, () => handlers.onStop?.(s.c)); });
  $$('[data-gap]', pin).forEach(b => b.onclick = () => { if (!dragged) handlers.onGap?.(b.dataset.gap.split('-').map(Number)); });
  $$('[data-todo]', pin).forEach(b => b.onclick = () => { if (!dragged) handlers.onTodo?.(); });
  $$('[data-empty]', pin).forEach(b => b.onclick = () => { if (!dragged) handlers.onEmpty?.(); });
  if (newIds.length) { const s = stops.find(q => q.c && newIds.includes(q.c.id)); if (s) $('#pathv').scrollTo({ left: Math.max(0, s.x - Wv / 2), behavior: 'smooth' }); }
  $('#phint').textContent = L.length ? (mob ? 'Tap a chapter · swipe to walk the path' : 'Click a chapter · drag or scroll to walk the path') : 'Every story you add becomes a stop on this path';
}

export async function hydrateMedia(root) {
  await Promise.all($$('img[data-media]', root).map(async img => {
    const fallback = () => { img.outerHTML = svgScene(img.dataset.scene || 'generic'); };
    const u = await S.store.mediaUrl(img.dataset.media).catch(() => null);
    if (!img.isConnected) return;
    if (!u) return fallback();
    img.onerror = fallback;
    img.src = u;
  }));
}
function placeWalker(x) { walkPos = x; const w = $('#walker'); if (w && PATH) { w.style.left = x + 'px'; w.style.top = PATH.yAt(x) + 'px'; } }
function walkTo(x, done) {
  const number = ++walkNumber;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { placeWalker(x); done(); return; }
  const x0 = walkPos, t0 = performance.now(), d = Math.min(1100, 300 + Math.abs(x - x0) * .9), pv = $('#pathv');
  const step = n => {
    if (number !== walkNumber || S.view !== 'path' || document.body.classList.contains('library-page') || isOpen()) return;
    const t = Math.min(1, (n - t0) / d), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, cx = x0 + (x - x0) * e;
    placeWalker(cx); const vx = cx - pv.scrollLeft; if (vx > innerWidth * .8 || vx < innerWidth * .2) pv.scrollLeft = cx - innerWidth / 2;
    if (t < 1) requestAnimationFrame(step); else done();
  };
  requestAnimationFrame(step);
}
export function pathKey(e) {
  const cs = PATH ? PATH.stops.filter(s => s.c) : []; if (!cs.length) return;
  let k = cs.findIndex(s => Math.abs(s.x - walkPos) < 5);
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault(); if (k < 0) k = e.key === 'ArrowRight' ? -1 : cs.length;
    k = Math.max(0, Math.min(cs.length - 1, k + (e.key === 'ArrowRight' ? 1 : -1))); walkTo(cs[k].x, () => {});
  }
  if (e.key === 'Enter' && k >= 0 && !e.target.closest('button')) handlers.onStop?.(cs[k].c);
}
// Mouse drag to scroll; touch uses native swipe scrolling. Mouse wheel scrolls sideways.
export function initPathInput() {
  const pv = $('#pathv'); let sx = 0, sl = 0, down = false;
  pv.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; dragged = false; sx = e.clientX; sl = pv.scrollLeft; });
  addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - sx; if (Math.abs(dx) > 5) dragged = true; pv.scrollLeft = sl - dx; });
  addEventListener('pointerup', () => { down = false; setTimeout(() => dragged = false, 0); });
  pv.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { pv.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
}

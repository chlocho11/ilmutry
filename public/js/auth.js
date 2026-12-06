// Sign in, create or join a family, invite relatives, settings.
import { $, $$, esc, open, close, toast } from './util.js';
import { S, emit } from './state.js';

export function welcome(cloudOk) {
  let mode = 'in';
  const draw = (msg = '') => {
    const pane = open(`<div class="welcome"><div class="kick">Rooted · 家史 · a family film</div><h2>Before the stories are gone</h2>
      <p class="lead" style="max-width:560px;margin:10px auto 0">An AI family historian. It asks the right questions, keeps their real voice, translates for every generation, and turns a life into a film the whole family can watch.</p>
      <div class="authbox">
        <div class="seg" style="width:fit-content;margin:0 auto 10px"><button data-m="in" class="${mode === 'in' ? 'on' : ''}">Sign in</button><button data-m="up" class="${mode === 'up' ? 'on' : ''}">Create account</button></div>
        ${mode === 'up' ? '<div class="fld"><label for="an">Your name</label><input type="text" id="an" autocomplete="name" placeholder="e.g. Tess"></div>' : ''}
        <div class="fld"><label for="ae">Email</label><input type="email" id="ae" autocomplete="email" inputmode="email"></div>
        <div class="fld"><label for="ap">Password</label><input type="password" id="ap" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" placeholder="${mode === 'up' ? 'At least 6 characters' : ''}"></div>
        <div class="row"><button class="btn amb" id="go" style="flex:1">${mode === 'up' ? 'Create account' : 'Sign in'}</button></div>
        ${mode === 'in' ? '<div class="row" style="justify-content:center"><button class="btn ghost sm" id="fp">Forgot password?</button></div>' : ''}
        <p class="lead" style="text-align:center;min-height:1.5em" id="msg">${esc(msg)}</p>
        <div class="row" style="justify-content:center"><button class="btn ghost sm" id="demo">Just look around with a sample family</button></div>
      </div></div>`);
    $('#x').hidden = true;
    $$('[data-m]', pane).forEach(b => b.onclick = () => { mode = b.dataset.m; draw(); });
    const go = async () => {
      const e = $('#ae', pane).value.trim(), pw = $('#ap', pane).value;
      if (!e || !pw) return draw('Please fill in your email and password.');
      $('#go', pane).disabled = true;
      try {
        if (mode === 'up') {
          const r = await S.store.signUp(e, pw, $('#an', pane).value.trim());
          if (r.needsConfirm) return draw('Check your email to confirm your account, then sign in.');
          try { localStorage.setItem('rooted_name', $('#an', pane).value.trim()); } catch {}
        } else await S.store.signIn(e, pw);
        $('#x').hidden = false; close(); emit('signed-in');
      } catch (err) { draw(err.message); }
    };
    $('#go', pane).onclick = go; $('#ap', pane).onkeydown = e => e.key === 'Enter' && go();
    const fp = $('#fp', pane); if (fp) fp.onclick = async () => { const e = $('#ae', pane).value.trim(); if (!e) return draw('Type your email first.'); try { await S.store.sendReset(e); draw('Password reset email sent.'); } catch (err) { draw(err.message); } };
    $('#demo', pane).onclick = () => { localStorage.setItem('rooted_demo', '1'); location.reload(); };
  };
  draw(cloudOk ? '' : '');
}

export function familyGate() {
  const name = localStorage.getItem('rooted_name') || S.user?.user_metadata?.name || '';
  const code = new URLSearchParams(location.search).get('join') || '';
  const pane = open(`<div class="welcome" style="padding-top:6vh"><div class="kick">Welcome${name ? ', ' + esc(name) : ''}</div><h2 style="font-size:clamp(36px,6vw,60px)!important">Your family space</h2>
    <p class="lead">Everyone in the family adds stories, photos and memories to one shared tree.</p>
    <div class="authbox">
      <h3>Join your family</h3><div class="lead">Got a 6-letter code from a relative?</div>
      <div class="g2" style="grid-template-columns:1fr auto;margin-top:8px"><input type="text" id="jc" value="${esc(code)}" placeholder="e.g. 7KD2QX" autocapitalize="characters" style="text-transform:uppercase;letter-spacing:.2em"><button class="btn" id="join">Join</button></div>
      <h3>Or start a new one</h3>
      <div class="fld"><label for="fn">Family name</label><input type="text" id="fn" placeholder="e.g. The Lim family"></div>
      <div class="fld"><label for="yn">Your name</label><input type="text" id="yn" value="${esc(name)}" placeholder="How relatives know you"></div>
      <div class="row"><button class="btn amb" id="mk" style="flex:1">Create family</button></div>
      <p class="lead" id="msg" style="text-align:center"></p>
      <div class="row" style="justify-content:center"><button class="btn ghost sm" id="out">Sign out</button></div></div></div>`);
  $('#x').hidden = true;
  const msg = t => $('#msg', pane).textContent = t;
  $('#join', pane).onclick = async () => { try { const id = await S.store.joinFamily($('#jc', pane).value, $('#yn', pane).value.trim() || name); history.replaceState(null, '', '/'); $('#x').hidden = false; close(); emit('family', id); } catch (e) { msg(e.message); } };
  $('#mk', pane).onclick = async () => { try { const f = await S.store.createFamily($('#fn', pane).value.trim(), $('#yn', pane).value.trim() || name); $('#x').hidden = false; close(); emit('family', f.id); } catch (e) { msg(e.message); } };
  $('#out', pane).onclick = async () => { await S.store.signOut(); location.reload(); };
}

export function settingsPanel() {
  const f = S.family, mine = S.snap.members.find(m => m.user_id === S.user?.id), owner = mine?.role === 'owner';
  const link = location.origin + '/?join=' + (f.invite_code || '');
  const pane = open(`<div class="kick">Settings</div><h2>${esc(f.name)}</h2>
    ${S.store.mode === 'local' ? `<div class="ready"><span>Demo mode: everything is saved on this device only.</span>${S.cfg.supabaseUrl ? '<button class="btn sm amb" id="online">Use the online version</button>' : ''}</div>` : ''}
    <h3>Invite family</h3>
    ${S.store.mode === 'cloud' ? `<div class="lead">Send this to aunties, uncles and cousins. They sign up, then join with the code.</div>
      <div class="q" style="letter-spacing:.3em">${esc(f.invite_code)}</div>
      <div class="row"><button class="btn" id="share">Share invite link</button>${owner ? '<button class="btn ghost" id="newc">New code</button>' : ''}</div>` : '<p class="lead">Inviting relatives needs the online version.</p>'}
    <h3>People who can see this family</h3><div class="list">${S.snap.members.map(m => `<div class="li"><div style="flex:1"><b>${esc(m.display_name || 'Family member')}</b><small>${m.role}${m.user_id === S.user?.id ? ' · you' : ''}</small></div></div>`).join('')}</div>
    <h3>You</h3>
    <div class="fld"><label for="dn">Your name in this family</label><input type="text" id="dn" value="${esc(mine?.display_name || '')}"></div>
    <div class="fld"><label for="mp">Which person in the tree are you?</label><select id="mp"><option value="">Not set</option>${S.snap.people.map(p => `<option value="${esc(p.id)}" ${mine?.person_id === p.id ? 'selected' : ''}>${esc(p.call_name || p.name)}</option>`).join('')}</select></div>
    ${owner ? `<div class="fld"><label for="fnm">Family name</label><input type="text" id="fnm" value="${esc(f.name)}"></div>` : ''}
    <div class="row"><button class="btn" id="sv">Save</button></div>
    ${S.families.length > 1 ? `<h3>Switch family</h3><div class="list">${S.families.map(x => `<div class="li ${x.id === f.id ? 'on' : ''}"><div style="flex:1"><b>${esc(x.name)}</b></div>${x.id === f.id ? '' : `<button class="btn ghost sm" data-f="${esc(x.id)}">Open</button>`}</div>`).join('')}</div>` : ''}
    <div class="row" style="margin-top:30px">${S.store.mode === 'cloud' ? '<button class="btn ghost" id="another">Join or create another family</button><button class="btn ghost" id="out">Sign out</button>' : '<button class="btn danger" id="reset">Reset the demo</button>'}</div>
    <p class="meta" style="margin-top:24px">AI: ${S.cfg.ai?.chat ? 'on (' + esc(S.cfg.provider || 'provider') + ')' : 'off, using simple rules'} · Voice: ${S.cfg.ai?.asr ? 'ILMU speech-to-text' : 'browser only'} · Data: ${S.store.mode === 'cloud' ? 'Supabase' : 'this device'}</p>`);
  const share = $('#share', pane);
  if (share) share.onclick = async () => { const text = `Join our family on Rooted to save ${'our grandparents\''} stories. Code: ${f.invite_code}`; if (navigator.share) { try { await navigator.share({ title: 'Rooted', text, url: link }); } catch {} } else { await navigator.clipboard?.writeText(text + ' ' + link); toast('Invite copied'); } };
  const newc = $('#newc', pane); if (newc) newc.onclick = async () => { await S.store.newInvite(f.id); emit('reload'); toast('New code made'); };
  $('#sv', pane).onclick = async () => {
    if (mine) {
      if (S.store.mode === 'cloud') { const { error } = await S.store.sb.from('family_members').update({ display_name: $('#dn', pane).value.trim() || null, person_id: $('#mp', pane).value || null }).eq('family_id', f.id).eq('user_id', S.user.id); if (error) return toast(error.message); }
      else { mine.display_name = $('#dn', pane).value.trim() || null; mine.person_id = $('#mp', pane).value || null; }
    }
    const fnm = $('#fnm', pane); if (fnm && fnm.value.trim() && fnm.value.trim() !== f.name) await S.store.update('families', f.id, { name: fnm.value.trim() }).catch(e => toast(e.message));
    emit('reload'); toast('Saved'); close();
  };
  $$('[data-f]', pane).forEach(b => b.onclick = () => { close(); emit('family', b.dataset.f); });
  const another = $('#another', pane); if (another) another.onclick = familyGate;
  const out = $('#out', pane); if (out) out.onclick = async () => { await S.store.signOut(); localStorage.removeItem('rooted_last'); location.reload(); };
  const reset = $('#reset', pane); if (reset) { let sure = false; reset.onclick = () => { if (!sure) { sure = true; reset.textContent = 'Tap again: this deletes everything on this device'; return; } S.store.reset(); location.reload(); }; }
  const online = $('#online', pane); if (online) online.onclick = () => { localStorage.removeItem('rooted_demo'); location.reload(); };
}

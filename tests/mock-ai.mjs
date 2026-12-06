// A fake OpenAI-compatible provider for local testing without an API key.
// Usage: node tests/mock-ai.mjs 5611   then start the app with AI_BASE_URL=http://localhost:5611/v1 AI_API_KEY=test
import http from 'node:http';
const port = +(process.argv[2] || 5611);
let asr = 0;
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const json = o => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
  if (req.url === '/v1/chat/completions') {
    const b = JSON.parse(raw); const sys = b.messages[0].content; const users = b.messages.filter(m => m.role === 'user' && !m.content.startsWith('(')).length;
    let out;
    if (sys.includes('Turn an interview')) out = { chapters: [{ year: 1962, approx: false, title: 'Fifteen at the tin mine', place: 'Kampar, Perak', scene: 'factory', original: '那时候我十五岁，在金宝的锡矿做工，水到膝盖。', en: 'I was fifteen, working at the tin mine in Kampar, water up to my knees.', ms: 'Saya berumur lima belas tahun, bekerja di lombong bijih timah di Kampar.', summary: 'At fifteen she worked at a Kampar tin mine with her brother Ah Hock, and gave her pay to her mother.', people: [{ mention: 'Ah Hock', match_id: null, name: 'Ah Hock', relation: 'sibling' }, { mention: 'Kong Kong', match_id: null, name: 'Kong Kong', relation: 'spouse' }, { mention: 'Ah Seng', match_id: null, name: 'Ah Seng', relation: 'sibling' }], ask: ['What did you eat at the mine?', 'Who was your boss?'] }], traits: [{ zh: '能干', en: 'Capable', why: 'She worked the mine at fifteen.', chapter: 0 }] };
    else if (sys.includes('Summarize this conversation for the next family call')) {
      const record=JSON.parse(b.messages.at(-1).content);
      const answer=record.turns.filter(t=>t.startsWith('Storyteller:')).at(-1)?.replace('Storyteller: ','') || '';
      out={title:record.title || 'A memory from our conversation',summary:answer,unfinished_topics:record.unfinished_topics || []};
    } else if (sys.includes('Rooted: AI conversation companion')) {
      const field=name=>JSON.parse(sys.match(new RegExp('^'+name+': (.+?)(?: +#.*)?$','m'))?.[1] || 'null');
      const said=(field('conversation_so_far') || []).filter(t=>t.startsWith('Storyteller:'));
      const prior=field('continue_conversation');
      const last=(said.at(-1) || prior?.turns.at(-1) || '').replace(/^(?:\(earlier\) )?Storyteller: /,'');
      const ready=said.length>=3;
      const reply=ready?'Is there anything you would like to add or correct?' : last ?
        'You mentioned “'+last.slice(-65)+'”. What happened next?' : 'Hello. What memory is on your mind today?';
      out={reply,lang:'English',ready_to_wrap_up:ready,wants_to_stop:false,save_choice:null,unfinished_topics:[],understood:last};
    }
    else if (sys.includes('character traits the stories')) out = { line: 'A woman who never let hard work frighten her.', traits: [{ zh: '勤劳', en: 'Hardworking', why: 'Market and mine.', story_id: 's3' }] };
    else out = users === 0 ? { reply: sys.includes('DIRECTLY') ? 'Ah Ma, what was your first job?' : 'Ask her: what was her very first job?', ready: false, understood: '', missing: ['what'] }
      : users === 1 ? { reply: 'A tin mine at fifteen! Which town was it in, and who went with her?', ready: false, understood: 'She worked at a tin mine at fifteen.', missing: ['where', 'who'] }
      : { reply: 'Thank you, that is clear now. Shall we save it?', ready: true, understood: 'At 15 she worked at a Kampar tin mine with Ah Hock and Ah Seng.', missing: [] };
    return json({ choices: [{ message: { content: JSON.stringify(out) } }] });
  }
  if (req.url === '/v1/audio/transcriptions') return json({ text: ++asr % 2 ? '我十五岁在锡矿做工' : '在金宝，跟亚福和亚成一起' });
  if (req.url === '/v1/audio/speech') { res.setHeader('Content-Type', 'audio/mpeg'); return res.end(Buffer.alloc(0)); }
  res.statusCode = 404; res.end();
}).listen(port, () => console.log('mock ai on ' + port));

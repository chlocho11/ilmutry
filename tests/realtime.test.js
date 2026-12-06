import test from 'node:test';
import assert from 'node:assert/strict';

test('only session SDP goes back to the browser while native audio and family context reach OpenAI', async () => {
  const endpoint = await import('../api/realtime.js').catch(() => ({}));
  assert.equal(typeof endpoint.default, 'function');
  process.env.OPENAI_API_KEY = 'local-test-key';
  process.env.SUPABASE_URL = '';
  process.env.SUPABASE_ANON_KEY = '';
  const previousFetch = global.fetch;
  let payload;
  global.fetch = async (url, request) => {
    assert.equal(url, 'https://api.openai.com/v1/realtime/calls');
    assert.equal(request.headers.Authorization, 'Bearer local-test-key');
    assert.match(request.body.get('sdp'), /m=audio/);
    payload = JSON.parse(request.body.get('session'));
    return new Response('v=0\r\ns=answer\r\n');
  };
  try {
    const req = {method:'POST',headers:{},body:{sdp:'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',sessionType:'story',context:{session_mode:'continue',continue_conversation:{summary:'rain at the market'}}}};
    const res = {setHeader(){},end(value){ this.body=value; }};
    await endpoint.default(req,res);
    assert.equal(res.statusCode,200);
    assert.deepEqual(JSON.parse(res.body),{sdp:'v=0\r\ns=answer\r\n'});
    assert.deepEqual(payload.output_modalities,['audio']);
    assert.equal(payload.audio.input.turn_detection.interrupt_response,true);
    assert.match(payload.instructions,/rain at the market/);
    assert.equal(payload.tools[0].name,'story_decision');
    for (const [sessionType, context] of [
      ['family', {preferred_language:'广东话'}],
      ['story', {storyteller:{language:'福建话'}}]
    ]) {
      await endpoint.default({...req,body:{...req.body,sessionType,context}},res);
      assert.equal(res.statusCode,200);
      const opening = sessionType === 'family' ? '广东话' : '福建话';
      assert.ok(payload.instructions.includes('Opening language preference: '+JSON.stringify(opening)));
      assert.match(payload.instructions,/Hokkien/);
      assert.match(payload.instructions,/Cantonese/);
      assert.equal(payload.audio.input.transcription.language,undefined);
    }
  } finally {global.fetch=previousFetch; delete process.env.OPENAI_API_KEY;}
});

test('an OpenAI-only setup can arrange the family archive using the OpenAI host',async()=>{
  const {chat,speechReady}=await import('../lib/ai.js');
  process.env.AI_API_KEY='';
  process.env.OPENAI_API_KEY='local-test-key';
  process.env.AI_BASE_URL='https://unused.example.invalid';
  const previousFetch=global.fetch;
  global.fetch=async(url,opts)=>{
    assert.equal(url,'https://api.openai.com/v1/chat/completions');
    assert.equal(JSON.parse(opts.body).model,'gpt-4.1-mini');
    return Response.json({choices:[{message:{content:'{"title":"Our family"}'}}]});
  };
  try {
    assert.equal(speechReady(),false);
    assert.deepEqual(await chat([],{json:true}),{title:'Our family'});
  } finally {global.fetch=previousFetch;delete process.env.OPENAI_API_KEY;delete process.env.AI_BASE_URL;}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { startRealtimeCall } from '../public/js/realtime.js';
import { S } from '../public/js/state.js';

test('WebRTC sends the mic track, plays remote audio and checkpoints finalized captions once', async () => {
  let channel, peer, trackStopped=false, played=false;
  const track={stop(){trackStopped=true;}}, stream={getTracks:()=>[track], getAudioTracks:()=>[track]};
  const events=[], requests=[], turns=[], decisions=[];
  globalThis.RTCPeerConnection=class {
    constructor(){peer=this;}
    createDataChannel(){return channel={readyState:'open',send:s=>events.push(JSON.parse(s)),close(){}};}
    addTrack(t,s){assert.equal(t,track);assert.equal(s,stream);}
    async createOffer(){return {type:'offer',sdp:'v=0\nm=audio mock'};}
    async setLocalDescription(){}
    async setRemoteDescription(answer){assert.equal(answer.sdp,'answer');channel.onopen();}
    close(){}
  };
  globalThis.Audio=class {setAttribute(){} play(){played=true;return Promise.resolve();} pause(){}};
  if (!globalThis.navigator) globalThis.navigator={};
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>stream},configurable:true});
  S.store={token:async()=>'user-test-token'};
  globalThis.fetch=async (url,options)=>{requests.push(url);assert.equal(options.headers.Authorization,'Bearer user-test-token');return Response.json({sdp:'answer'});};
  const call=await startRealtimeCall({context:{storyteller:{language:'English'}},getLanguage:()=>'福建话',
    onTurn:t=>turns.push(t),onDecision:x=>decisions.push(x)});
  // A pick made while connecting reaches the model before its first greeting.
  assert.equal(events[0].type,'conversation.item.create');
  assert.match(events[0].item.content[0].text,/福建话/);
  assert.deepEqual(events[1],{type:'response.create'});
  call.setLanguage('广东话');
  const selection=events.at(-2);
  assert.equal(selection.item.role,'user');
  assert.match(selection.item.content[0].text,/广东话/);
  assert.deepEqual(events.at(-1),{type:'response.create'});
  peer.ontrack({streams:[stream]}); assert.equal(played,true);
  const receive=e=>channel.onmessage({data:JSON.stringify(e)});
  const e={type:'conversation.item.input_audio_transcription.completed',transcript:'At the market.',event_id:'1'};
  receive(e);receive(e);
  receive({type:'response.output_audio_transcript.done',transcript:'What happened next?',event_id:'2'});
  receive({type:'response.function_call_arguments.done',name:'story_decision',call_id:'test',arguments:'{"save_choice":"later"}'});
  call.sendText('Next time.');
  assert.deepEqual(requests,['/api/realtime']);
  assert.deepEqual(turns.map(t=>t.text),['At the market.','What happened next?','Next time.']);
  assert.equal(decisions[0].save_choice,'later');
  await call.stop(); assert.equal(trackStopped,true);
});

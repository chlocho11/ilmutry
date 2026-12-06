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
  const call=await startRealtimeCall({onTurn:t=>turns.push(t),onDecision:x=>decisions.push(x)});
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
  assert.equal(events[0].type,'response.create');
  await call.stop(); assert.equal(trackStopped,true);
});

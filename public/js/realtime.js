import { S } from './state.js';

// WebRTC carries microphone and model audio directly. The data channel carries captions and app actions.
export async function startRealtimeCall({context={}, sessionType='story', elder=false, getLanguage, onTurn=()=>{},
  onDecision=()=>{}, onStatus=()=>{}, onError=()=>{}, onCaption=()=>{}, onRecording, signal}) {
  if (!globalThis.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia)
    throw new Error('Live voice needs microphone access on HTTPS or localhost.');
  const pc = new RTCPeerConnection();
  const channel = pc.createDataChannel('oai-events');
  const speaker = new Audio();
  speaker.autoplay = true;
  speaker.setAttribute('playsinline','');
  const abort = new AbortController();
  let mic, recorder, stopped=false, heard=false, recorded, responseActive=false, stopTask;
  const seen = new Set();
  const captions = new Map();
  const order = new Map();
  let sequence = 0;
  function itemOrder(id) {
    if (!id) return ++sequence;
    if (!order.has(id)) order.set(id,++sequence);
    return order.get(id);
  }
  const send = event => { if (channel.readyState==='open') channel.send(JSON.stringify(event)); };
  function addUserMessage(text) {
    send({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',text}]}});
  }
  function addLanguagePreference(language) {
    addUserMessage('My spoken language preference for this conversation is '+JSON.stringify(language)+'.');
  }
  function recordSegment() {
    if (!onRecording || !globalThis.MediaRecorder || stopped) return;
    recorder = new MediaRecorder(mic);
    const clip = recorder, parts=[];
    clip.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    recorded = new Promise(resolve => {
      clip.onstop = async () => {
        try { if (clip.hasSpeech && parts.length) await onRecording(new Blob(parts,{type:clip.mimeType}),{itemId:clip.itemId}); }
        catch (error) { onError(error); }
        finally { resolve(); }
      };
    });
    clip.start();
  }
  let previousFlush = Promise.resolve();
  function finishSegment() {
    if (!recorder || recorder.state==='inactive') return;
    recorder.hasSpeech = heard;
    recorder.stop();
    previousFlush = Promise.all([previousFlush, recorded]);
    heard = false;
  }
  function stop() {
    if (stopTask) return stopTask;
    stopped=true;
    abort.abort();
    signal?.removeEventListener('abort',stop);
    finishSegment();
    channel.close(); pc.close(); mic?.getTracks().forEach(t=>t.stop());
    speaker.pause(); speaker.srcObject=null;
    return stopTask=previousFlush;
  }
  function lost(message) {
    if (stopped) return;
    void stop(); onError(new Error(message));
  }
  signal?.addEventListener('abort',stop,{once:true});
  const timer=setTimeout(()=>lost('Live voice timed out while connecting.'),25000);
  const connected=new Promise((resolve,reject)=>{
    abort.signal.addEventListener('abort',()=>reject(new Error('Live voice connection closed.')),{once:true});
    channel.onopen=()=>{
      if (stopped) return;
      const selected=getLanguage?.();
      const opening=sessionType==='family' ? context.preferred_language : context.storyteller?.language;
      if (selected && selected!==opening) addLanguagePreference(selected);
      send({type:'response.create'}); onStatus('listening'); resolve();
    };
  });
  connected.catch(()=>{});
  pc.onconnectionstatechange=()=>{ if (pc.connectionState==='failed') lost('The live voice connection was lost.'); };
  channel.onclose=()=>lost('The live voice call disconnected.');
  pc.ontrack=e=>{
    speaker.srcObject=e.streams[0] || new MediaStream([e.track]);
    speaker.play().catch(()=>{ if (!stopped) onError(new Error('Allow audio playback to hear Rooted.')); });
  };
  channel.onmessage=({data})=>{
    if (stopped) return;
    let e; try {e=JSON.parse(data);} catch {return;}
    if (seen.has(e.event_id)) return;
    if (e.event_id) seen.add(e.event_id);
    switch(e.type) {
      case 'conversation.item.added': case 'conversation.item.created': case 'response.output_item.added':
        if (e.item?.id) itemOrder(e.item.id); break;
      case 'input_audio_buffer.committed': if (e.item_id) itemOrder(e.item_id); break;
      case 'input_audio_buffer.speech_started':
        heard=true; if(recorder) recorder.itemId=e.item_id; itemOrder(e.item_id); onStatus('listening'); break;
      case 'input_audio_buffer.speech_stopped': finishSegment(); recordSegment(); onStatus('thinking'); break;
      case 'response.created': responseActive=true; break;
      case 'output_audio_buffer.started': onStatus('speaking'); break;
      case 'output_audio_buffer.stopped': case 'output_audio_buffer.cleared': onStatus('listening'); break;
      case 'response.done': responseActive=false; break;
      case 'conversation.item.input_audio_transcription.delta':
      case 'response.output_audio_transcript.delta': {
        const text=(captions.get(e.item_id)||'')+(e.delta||'');
        captions.set(e.item_id,text);
        onCaption({role:e.type.startsWith('conversation.')?'user':'assistant',text});
        break;
      }
      case 'conversation.item.input_audio_transcription.completed':
      case 'response.output_audio_transcript.done':
        captions.delete(e.item_id);
        if (e.transcript?.trim()) onTurn({role:e.type.startsWith('conversation.')?'user':'assistant',text:e.transcript.trim(),itemId:e.item_id,order:itemOrder(e.item_id)});
        break;
      case 'response.function_call_arguments.done': {
        if (e.name==='family_tree_ready' && sessionType==='family') {
          send({type:'conversation.item.create',item:{type:'function_call_output',call_id:e.call_id,output:'Review requested.'}});
          onDecision({done:true}); break;
        }
        if (e.name!=='story_decision' || sessionType!=='story') break;
        let args; try {args=JSON.parse(e.arguments);} catch {break;}
        send({type:'conversation.item.create',item:{type:'function_call_output',call_id:e.call_id,output:'Decision received by the app.'}});
        onDecision({save_choice:['save','later'].includes(args.save_choice)?args.save_choice:null,ready_to_wrap_up:args.ready_to_wrap_up===true,
          wants_to_stop:args.wants_to_stop===true, start_new:args.start_new===true,
          unfinished_topics:Array.isArray(args.unfinished_topics)?args.unfinished_topics.filter(t=>typeof t==='string'):[]});
        break;
      }
      case 'error':
        if (!['response_cancel_not_active','output_audio_buffer_clear_not_active'].includes(e.error?.code))
          lost('OpenAI could not continue this voice session.');
        break;
    }
  };
  function interrupt() {
    if(responseActive) send({type:'response.cancel'});
    send({type:'output_audio_buffer.clear'});
  }
  try {
    if(signal?.aborted) throw new Error('Call cancelled.');
    mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});
    if(stopped) { mic.getTracks().forEach(t=>t.stop()); throw new Error('Call cancelled.'); }
    pc.addTrack(mic.getAudioTracks()[0],mic);
    recordSegment();
    const offer=await pc.createOffer(); await pc.setLocalDescription(offer);
    const token=await S.store?.token?.();
    const res=await fetch('/api/realtime',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
      body:JSON.stringify({sessionType,context:{...context,speaking_with_elder_mode:elder || context.speaking_with_elder_mode},sdp:offer.sdp}),signal:abort.signal});
    if(!res.ok) throw new Error((await res.json().catch(()=>({}))).error || 'Live voice is unavailable.');
    const {sdp}=await res.json();
    await pc.setRemoteDescription({type:'answer',sdp}); await connected;
    return {stop,interrupt,requestReply(instructions){ interrupt(); send({type:'response.create',response:{instructions}}); },
      setLanguage(language){ interrupt(); addLanguagePreference(language); send({type:'response.create'}); },
      setMuted(muted){ mic.getAudioTracks().forEach(track=>{track.enabled=!muted;}); },
      sendText(text){ if (!text.trim() || stopped) return; interrupt(); addUserMessage(text);
        onTurn({role:'user',text,order:++sequence}); send({type:'response.create'}); }};
  } catch(err) { await stop(); throw err; }
  finally { clearTimeout(timer); }
}

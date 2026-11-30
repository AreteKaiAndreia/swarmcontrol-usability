/* BROWSER-003 / VOICE-001–005: actual local Vosk; no browser/cloud SpeechRecognition. */
import {Model} from "vosk-browser";
import {wake,localCommand,normalize,uid,LIMITS} from "./core.js";

import {RecordedSpeech} from "./recorded-speech.js";
import {readoutSegments,SOUND_CHECK} from "./readout.js";

export class BrowserVoice {
  constructor({models,speech,tts,event,submit,draft,change,technical}) {
    Object.assign(this,{models,event,submit,draft,change,technical});
    this.tts=tts||new RecordedSpeech(speech);
    this.enabled=false;this.state="Off";this.mode=null;this.generation=0;
    this.model=null;this.loadedId=null;this.stream=null;this.context=null;
    this.queue=[];this.played=new Set();this.playback=null;this.capture=null;
    this.level=0;this.status="Microphone off";this.selected=models[0]?.id;
    this.timer=setInterval(()=>this.tick(),80);
  }
  update(state,status=state){this.state=state;this.status=status;this.change();}
  async load(id=this.selected){
    await this.stop("model_change");
    const generation=this.generation;
    const meta=this.models.find(m=>m.id===id);
    if(!meta)throw Error("Recognition model is unavailable.");
    if(this.loadedId===id&&this.model?.ready){this.update("Off","Model ready · microphone off");return;}
    this.releaseModel();this.selected=id;this.update("Loading","Loading "+meta.label+"…");
    this.abort=new AbortController();
    try{
      const base=new URL(".",window.location.href);
      const url=new URL(meta.url,base).href;
      const response=await fetch(url,{cache:"force-cache",signal:this.abort.signal});
      if(!response.ok)throw Error("Model download failed ("+response.status+").");
      let bytes=await response.arrayBuffer();
      const digest=await crypto.subtle.digest("SHA-256",bytes);
      const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
      bytes=null;
      if(hash!==meta.sha256){
        console.warn("Public recognition asset integrity mismatch "+JSON.stringify({url,expected:meta.sha256,actual:hash}));
        throw Error("Recognition model integrity check failed. Reload the page and retry.");
      }
      if(generation!==this.generation)return;
      const model=new Model(url,-1);this.model=model;
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error("Model loading timed out. Retry or continue with typing.")),120000);
        this.abort.signal.addEventListener("abort",()=>{clearTimeout(timeout);reject(new DOMException("Model loading cancelled.","AbortError"));},{once:true});
        model.on("load",msg=>{clearTimeout(timeout);msg.result?resolve():reject(Error("Vosk could not load this model."));});
        model.on("error",msg=>{clearTimeout(timeout);reject(Error("Vosk model error: "+(msg.error||msg.message||JSON.stringify(msg))));});
      });
      if(generation!==this.generation){model.terminate();model.worker?.terminate();if(this.model===model){this.model=null;this.loadedId=null;}return;}
      this.loadedId=id;this.event("model_ready",{model:id,engine:"vosk-browser 0.0.8"});
      this.update("Off","Model ready · microphone off");
    }catch(error){
      if(generation!==this.generation)return;
      this.releaseModel();this.update("Unavailable",error.message||"Model loading failed.");
      this.technical(this.status);throw error;
    }
  }
  releaseModel(){
    if(this.model){try{this.model.terminate();this.model.worker?.terminate();}catch{}}
    this.model=null;this.loadedId=null;
  }
  async chooseVoice(){
    this.ttsVoice=this.tts.metadata();return this.ttsVoice;
  }
  async openMicrophone(){
    if(!navigator.mediaDevices?.getUserMedia)throw Error("A microphone requires HTTPS or localhost.");
    const requestedGeneration=this.generation;
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false});
    if(requestedGeneration!==this.generation){stream.getTracks().forEach(track=>track.stop());throw new DOMException("Microphone request cancelled.","AbortError");}
    this.stream=stream;
    this.context=new AudioContext();
    await this.context.resume();
    const code="class Capture extends AudioWorkletProcessor{constructor(){super();this.samples=[];}process(inputs,outputs){const a=inputs[0]?.[0];if(a){for(let i=0;i<a.length;i++)this.samples.push(a[i]);if(this.samples.length>=2048){const b=new Float32Array(this.samples);this.samples=[];this.port.postMessage(b,[b.buffer]);}}return true;}}registerProcessor('swarm-capture',Capture);";
    const url=URL.createObjectURL(new Blob([code],{type:"application/javascript"}));
    try{await this.context.audioWorklet.addModule(url);}finally{URL.revokeObjectURL(url);}
    this.node=new AudioWorkletNode(this.context,"swarm-capture");
    this.source=this.context.createMediaStreamSource(this.stream);
    this.silent=this.context.createGain();this.silent.gain.value=0;
    this.source.connect(this.node);this.node.connect(this.silent);this.silent.connect(this.context.destination);
    const generation=this.generation;
    this.node.port.onmessage=({data})=>{
      if(generation!==this.generation)return;
      let power=0;for(const n of data)power+=n*n;
      this.level=Math.sqrt(power/data.length);
      if(this.capture&&this.level>0.015)this.capture.lastSpeechAt=Date.now();
      if(this.recognizer)this.recognizer.acceptWaveformFloat(data,this.context.sampleRate);
    };
    this.stream.getTracks().forEach(track=>track.addEventListener("ended",()=>{
      if(this.enabled){this.technical("Microphone was disconnected.");this.stop("microphone_lost");}
    }));
  }
  async microphoneCheck(){
    await this.stop("preflight_check");
    try{
      await this.openMicrophone();this.update("Checking","Speak to check the level meter. Audio is not saved.");
      this.event("microphone_check");
    }catch(error){await this.stop("preflight_error");this.update("Unavailable",error.message);this.technical(error.message);}
  }
  async start(mode="speak",id=this.selected){
    if(this.starting||(this.enabled&&this.mode===mode))return;
    this.starting=true;
    await this.stop("enable");
    try{
      if(!this.model?.ready||this.loadedId!==id)await this.load(id);
      if(!this.model?.ready)throw Error("Load the recognition model before enabling speech.");
      const generation=this.generation;
      if(mode==="speak")await this.chooseVoice();
      this.update("Starting","Requesting microphone…");
      await this.openMicrophone();
      if(generation!==this.generation){await this.closeMicrophone();return;}
      this.enabled=true;this.mode=mode;this.newRecognizer();
      this.event("voice_enabled",{mode,model:this.loadedId,voice:this.ttsVoice?.name||null,
        echoCancellation:this.stream.getAudioTracks()[0]?.getSettings().echoCancellation??null});
      if(mode==="speak"||mode==="wake-draft")this.update("Listening","Listening for "+(mode==="speak"?"SwarmControl":"Hey Swarm"));
      else this.beginCapture("");
    }catch(error){
      if(error.name==="AbortError")return;
      await this.stop("enable_error");this.update("Unavailable",error.message||"Speech could not start.");
      this.technical(this.status);
    }finally{this.starting=false;}
  }
  newRecognizer(){
    if(this.recognizer){try{this.recognizer.remove();}catch{}}
    const rec=new this.model.KaldiRecognizer(this.context.sampleRate);
    this.recognizer=rec;const generation=this.generation;
    rec.on("partialresult",m=>{if(this.enabled&&generation===this.generation&&this.recognizer===rec)this.onText(m.result.partial||"",false);});
    rec.on("result",m=>{if(this.enabled&&generation===this.generation&&this.recognizer===rec)this.onText(m.result.text||"",true);});
    rec.setWords(true);
  }
  beginCapture(initial=""){
    if(this.playback)this.interrupt();
    const now=Date.now();
    this.capture={id:uid(),started:now,lastSpeechAt:now,segments:[],partial:initial,closing:false,closeAt:null};
    this.event("wake_detected",{utteranceId:this.capture.id,mode:this.mode});
    this.tone();this.update("Capturing","Listening · speak your message");
  }
  onText(text,final){
    if(!this.capture){
      const match=this.mode==="wake-draft"?(/\bhey\s+swarm\b/i.test(text)?{text:text.replace(/^.*?\bhey\s+swarm\b/i,"").trim()}:null):wake(text);
      if(!match)return;
      // A readout containing the wake phrase must not act as operator input.
      // Headphones are the controlled study route; AEC is requested for speakers.
      if(this.playback&&normalize(this.playback.text).includes(normalize(text))&&normalize(text).length>=10){
        this.event("playback_echo_suppressed");return;
      }
      this.beginCapture(match.text);
    }
    const capture=this.capture;
    if(!capture)return;
    let body=wake(text)?.text??text;
    if(this.mode==="wake-draft")body=body.replace(/^.*?\bhey\s+swarm\b/i,"").trim();
    const command=localCommand(body);
    if(command==="stop"&&this.mode==="speak"){this.stop("spoken_stop");return;}
    if(command==="cancel"&&this.mode==="speak"){this.cancelCapture("spoken_cancel");return;}
    if(final){
      if(body.trim())capture.segments.push(body.trim());
      capture.partial="";
      if(capture.closing)this.finishCapture();
    }else capture.partial=body.trim();
    if((capture.segments.join(" ")+" "+capture.partial).length>LIMITS.text){
      this.cancelCapture("message_limit");this.technical("Speech exceeded the message-length limit.");
    }
  }
  tick(){
    const capture=this.capture;
    if(!capture||!this.enabled)return;
    const now=Date.now(),hasText=capture.segments.length||capture.partial;
    if(!hasText&&now-capture.started>=10000){this.cancelCapture("wake_timeout");return;}
    if(capture.closing){
      if(now-capture.closeAt>3000){this.cancelCapture("recognizer_timeout");this.technical("No final recognition result arrived; no message was sent.");}
      return;
    }
    if((hasText&&now-capture.lastSpeechAt>=1500)||now-capture.started>=120000)this.requestFinal();
  }
  requestFinal(){
    if(!this.capture||this.capture.closing)return;
    this.capture.closing=true;this.capture.closeAt=Date.now();
    this.update("Transcribing","Finishing transcription…");
    this.recognizer.retrieveFinalResult();
  }
  finishCapture(){
    const capture=this.capture;if(!capture)return;
    const text=capture.segments.join(" ").trim();
    this.capture=null;
    const command=localCommand(text);
    if(command==="stop"&&this.mode==="speak"){this.stop("spoken_stop");return;}
    if(command==="cancel"&&this.mode==="speak"){this.cancelCapture("spoken_cancel");return;}
    if(text){
      const metadata={id:capture.id,utteranceId:capture.id,model:this.loadedId,
        engine:"vosk-browser 0.0.8",submissionDelayMs:Math.max(0,Date.now()-capture.lastSpeechAt)};
      this.event("utterance_final",{utteranceId:capture.id,text,metadata});
      if(this.mode==="speak")this.submit(text,metadata);
      else {this.draft(text);this.stop("draft_finished");return;}
    }
    if(this.enabled){this.newRecognizer();this.update("Listening","Listening for SwarmControl");this.pump();}
  }
  cancelCapture(reason){
    this.capture=null;this.event("capture_cancelled",{reason});
    if(this.enabled){this.newRecognizer();this.update("Listening","Listening for SwarmControl");this.pump();}
  }
  tone(){
    const context=this.context;
    if(!context||context.state==="closed")return;
    const osc=context.createOscillator(),gain=context.createGain();
    osc.frequency.value=880;gain.gain.setValueAtTime(0.15,context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001,context.currentTime+0.18);
    osc.connect(gain);gain.connect(context.destination);osc.start();osc.stop(context.currentTime+0.18);
  }
  enqueue(message){
    if(!this.enabled||this.mode!=="speak"||this.played.has(message.id))return;
    this.played.add(message.id);this.queue.push({messageId:message.id,text:message.reply});
    this.pump();
  }
  pump(){
    if(this.capture||this.playback||!this.enabled||!this.queue.length)return;
    this.playback=this.queue.shift();
    // Bounded chunks preserve every character, including whitespace and punctuation.
    this.playback.chunks=readoutSegments(this.playback.text);
    this.playback.index=0;
    this.speakChunk();
  }
  speakChunk(){
    const current=this.playback;if(!current||!this.enabled)return;
    if(current.index>=current.chunks.length){
      this.event("playback_completed",{messageId:current.messageId});this.playback=null;
      this.update("Listening","Listening for SwarmControl");this.pump();return;
    }
    this.update("Reading","Preparing Kokoro reply · wake listening remains active");
    this.tts.play(current.chunks[current.index++],this.context,{
      start:()=>{
        if(this.playback!==current)return;
        if(!current.started){current.started=true;this.event("playback_started",{messageId:current.messageId,engine:"Kokoro-82M",voice:"af_heart"});}
        this.update("Reading","Reading reply · wake listening remains active");
      },
      end:()=>{if(this.playback===current)this.speakChunk();},
      error:error=>{
        if(this.playback!==current)return;
        this.playback=null;this.event("playback_error",{error:error.message});
        this.technical(error.message);this.update("Listening","Reply audio unavailable · text remains in chat");this.pump();
      }
    });
  }
  interrupt(){
    if(!this.playback)return;
    this.event("playback_interrupted",{messageId:this.playback.messageId,started:!!this.playback.started});
    this.playback=null;this.tts.cancel();
  }

  async closeMicrophone(){
    this.recognizer?.remove();this.recognizer=null;
    if(this.node){this.node.port.onmessage=null;this.node.disconnect();this.node=null;}
    this.source?.disconnect();this.source=null;
    this.stream?.getTracks().forEach(track=>track.stop());
    const tracksEnded=!this.stream||this.stream.getTracks().every(track=>track.readyState==="ended");
    this.stream=null;
    if(this.context&&this.context.state!=="closed")await this.context.close().catch(()=>{});
    this.context=null;this.level=0;
    return tracksEnded;
  }
  async stop(reason="manual"){
    ++this.generation;this.abort?.abort();this.abort=null;
    if(this.model&&!this.model.ready)this.releaseModel();
    const wasActive=this.enabled||!!this.stream||!!this.capture;
    this.enabled=false;this.mode=null;this.capture=null;this.queue=[];
    this.playback=null;this.tts.cancel();
    if(this.checkContext){await this.checkContext.close().catch(()=>{});this.checkContext=null;}
    const tracksEnded=await this.closeMicrophone();
    if(wasActive)this.event("voice_stopped",{reason,tracksEnded});
    this.update("Off",this.model?.ready?"Model ready · microphone off":"Microphone off");
    return tracksEnded;
  }
  async soundCheck(){
    await this.stop("sound_check");
    try{
      const voice=await this.chooseVoice(),context=new AudioContext();this.checkContext=context;
      await context.resume();
      this.update("Off","Preparing Kokoro Heart sound check…");
      this.tts.play(SOUND_CHECK,context,{
        start:()=>{this.event("sound_check",{voice:voice.name,engine:voice.engine});this.update("Off","Playing Kokoro Heart sound check");},
        end:()=>{context.close().catch(()=>{});if(this.checkContext===context)this.checkContext=null;this.event("sound_check_completed");this.update("Off","Kokoro Heart ready · microphone off");},
        error:error=>{context.close().catch(()=>{});if(this.checkContext===context)this.checkContext=null;this.technical(error.message);this.update("Unavailable",error.message);}
      });
    }catch(error){this.technical(error.message);this.update("Unavailable",error.message);}
  }
  dispose(){clearInterval(this.timer);this.stop("page_closed");this.releaseModel();}
}

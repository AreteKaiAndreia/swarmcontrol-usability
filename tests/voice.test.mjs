import {test} from "node:test";
import assert from "node:assert/strict";
import {BrowserVoice} from "../frontend/voice.js";
import {playbackChunks} from "../frontend/core.js";

globalThis.window={speechSynthesis:{}};
globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
globalThis.speechSynthesis={cancel(){},speak(){}};
function fixture(){
  const events=[],sent=[],drafts=[],issues=[];
  const voice=new BrowserVoice({models:[{id:"test"}],event:(type,data)=>events.push({type,...data}),
    submit:(text,meta)=>sent.push({text,meta}),draft:text=>drafts.push(text),change(){},technical:s=>issues.push(s)});
  voice.enabled=true;voice.mode="speak";voice.loadedId="test";
  voice.context={sampleRate:16000,state:"running",close:async()=>{}};
  voice.model={KaldiRecognizer:class {on(){}setWords(){}remove(){}retrieveFinalResult(){}},ready:true};
  voice.tone=()=>{};
  voice.newRecognizer();
  const cleanup=()=>{clearInterval(voice.timer);voice.context=null;voice.model=null;voice.enabled=false;};
  return {voice,events,sent,drafts,issues,cleanup};
}
test("VOICE-002: continuous wake phrase is stripped and final utterance sends once",()=>{
  const f=fixture();
  try{
    f.voice.onText("swarm control show battery for uav fifty one",true);
    f.voice.requestFinal();f.voice.onText("",true);
    assert.equal(f.sent.length,1);
    assert.equal(f.sent[0].text,"show battery for uav fifty one");
    assert.ok(f.sent[0].meta.id);
    f.voice.onText("",true);assert.equal(f.sent.length,1);
  }finally{f.cleanup();}
});
test("VOICE-002: paused wake phrase plus later sentence share one capture",()=>{
  const f=fixture();
  try{
    f.voice.onText("swarm control",true);
    assert.equal(f.sent.length,0);
    f.voice.onText("show status for uav fifty four",false);
    f.voice.onText("show status for uav fifty four",true);
    f.voice.requestFinal();f.voice.onText("",true);
    assert.equal(f.sent.length,1);assert.match(f.sent[0].text,/fifty four/);
  }finally{f.cleanup();}
});
test("VOICE-002: partial recognition alone is never submitted",()=>{
  const f=fixture();
  try{
    f.voice.onText("swarm control show battery",false);
    f.voice.requestFinal();f.voice.onText("",true);
    assert.equal(f.sent.length,0);
  }finally{f.cleanup();}
});
test("VOICE-002: wake-only timeout and cancel do not send",()=>{
  const f=fixture();
  try{
    f.voice.onText("swarm control",true);f.voice.capture.started=Date.now()-10001;f.voice.tick();
    assert.equal(f.voice.capture,null);assert.equal(f.sent.length,0);
    f.voice.onText("swarm control cancel message",true);
    assert.equal(f.voice.capture,null);assert.equal(f.sent.length,0);
  }finally{f.cleanup();}
});
test("VOICE-003: replies queue during capture and are read once without prefixes",()=>{
  const f=fixture(),spoken=[];
  speechSynthesis.speak=u=>spoken.push(u.text);f.voice.ttsVoice={lang:"en-US"};
  try{
    f.voice.capture={id:"capture"};
    const text="Battery 72 percent. ".repeat(35);
    f.voice.enqueue({id:"reply",reply:text});f.voice.enqueue({id:"reply",reply:text});
    assert.equal(spoken.length,0);assert.equal(f.voice.queue.length,1);
    f.voice.capture=null;f.voice.pump();
    while(f.voice.playback)f.voice.utterance.onend();
    assert.equal(spoken.join(""),text);
    assert.equal(f.events.filter(e=>e.type==="playback_started").length,1);
  }finally{f.cleanup();}
});
test("VOICE-004: wake interrupts playback and retains a new capture",()=>{
  const f=fixture();speechSynthesis.speak=()=>{};f.voice.ttsVoice={lang:"en-US"};
  try{
    f.voice.enqueue({id:"reply",reply:"This is the fleet status."});
    f.voice.onText("swarm control show battery",false);
    assert.equal(f.voice.playback,null);assert.ok(f.voice.capture);
    assert.equal(f.events.some(e=>e.type==="playback_interrupted"),true);
  }finally{f.cleanup();}
});
test("VOICE-004: exact playback echo containing wake phrase cannot submit",()=>{
  const f=fixture();speechSynthesis.speak=()=>{};f.voice.ttsVoice={lang:"en-US"};
  try{
    const text="SwarmControl status is available.";
    f.voice.enqueue({id:"echo",reply:text});
    f.voice.onText(text,true);
    assert.equal(f.voice.capture,null);assert.equal(f.sent.length,0);
    assert.equal(f.events.some(e=>e.type==="playback_echo_suppressed"),true);
  }finally{f.cleanup();}
});
test("VOICE-004: spoken Stop ends microphone tracks rather than only hiding UI",async()=>{
  const f=fixture();
  const track={readyState:"live",stop(){this.readyState="ended";}};
  f.voice.stream={getTracks:()=>[track]};f.voice.context={state:"running",close:async()=>{}};
  try{
    f.voice.onText("swarm control stop listening",true);
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.equal(track.readyState,"ended");assert.equal(f.voice.enabled,false);
    assert.equal(f.events.some(e=>e.type==="voice_stopped"&&e.reason==="spoken_stop"&&e.tracksEnded),true);
    assert.equal(f.sent.length,0);
  }finally{f.cleanup();}
});
test("VOICE-003: long readouts retain wording without splitting ordinary words",()=>{
  const text="Battery seventy two percent. ".repeat(40);
  const chunks=playbackChunks(text);
  assert.equal(chunks.join(""),text);
  assert.equal(chunks.every(c=>c.length<=200),true);
  assert.equal(chunks.slice(0,-1).every(c=>/\s$/.test(c)),true);
});
test("VOICE-004: late microphone permission after Stop immediately releases new tracks",async()=>{
  const f=fixture(),original=Object.getOwnPropertyDescriptor(globalThis,"navigator");
  let resolve;
  const pending=new Promise(r=>resolve=r);
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{mediaDevices:{getUserMedia:()=>pending}}});
  const track={readyState:"live",stop(){this.readyState="ended";}};
  try{
    const opening=f.voice.openMicrophone();const closed=f.voice.stop("manual");
    resolve({getTracks:()=>[track]});
    await assert.rejects(opening,{name:"AbortError"});await closed;
    assert.equal(track.readyState,"ended");
  }finally{
    if(original)Object.defineProperty(globalThis,"navigator",original);else delete globalThis.navigator;
    f.cleanup();
  }
});

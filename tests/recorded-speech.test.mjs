import {test} from "node:test";
import assert from "node:assert/strict";
import {RecordedSpeech} from "../frontend/recorded-speech.js";
const bytes=new Uint8Array([1,2,3,4]);
const sha256=Buffer.from(await crypto.subtle.digest("SHA-256",bytes)).toString("hex");
globalThis.window={location:{href:"https://study.example/~/+/",origin:"https://study.example"}};
const catalog=(extra={})=>({model:"hexgrad/Kokoro-82M",voice:"af_heart",clips:[{text:"Reply body.",url:"app/static/speech/test.mp3",sha256,...extra}]});
const context=()=>({state:"running",resume:async()=>{},decodeAudioData:async()=>({duration:1}),
  createBufferSource(){return {connect(){},disconnect(){},start(){},stop(){this.stopped=true;}};}});
const settle=()=>new Promise(r=>setTimeout(r,0));

test("BROWSER-003: Kokoro audio plays the exact matching body and cancels its source",async()=>{
  const old=globalThis.fetch;globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>bytes.buffer.slice(0)});
  try{
    const tts=new RecordedSpeech(catalog()),events=[];
    tts.play("Reply body.",context(),{start:()=>events.push("start"),end:()=>events.push("end"),error:e=>events.push(e.message)});
    await settle();await settle();assert.deepEqual(events,["start"]);
    const source=tts.job.source;tts.cancel();assert.equal(source.stopped,true);assert.equal(source.onended,null);
  }finally{globalThis.fetch=old;}
});
test("BROWSER-003: Stop before a late download cannot start or complete playback",async()=>{
  const old=globalThis.fetch;let resolve;
  globalThis.fetch=()=>new Promise(r=>resolve=r);
  try{
    const tts=new RecordedSpeech(catalog()),events=[];
    tts.play("Reply body.",context(),{start:()=>events.push("start"),end:()=>events.push("end"),error:()=>events.push("error")});
    tts.cancel();resolve({ok:true,arrayBuffer:async()=>bytes.buffer.slice(0)});
    await settle();await settle();assert.deepEqual(events,[]);
  }finally{globalThis.fetch=old;}
});
test("BROWSER-003: corrupt, missing and cross-origin audio fail visibly without system/cloud fallback",async()=>{
  const old=globalThis.fetch;globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>bytes.buffer.slice(0)});
  try{
    await assert.rejects(new RecordedSpeech(catalog({sha256:"wrong"})).buffer("Reply body.",context()),/integrity/);
    await assert.rejects(new RecordedSpeech(catalog()).buffer("Other body.",context()),/No Kokoro recording/);
    await assert.rejects(new RecordedSpeech(catalog({url:"https://other.example/a.mp3"})).buffer("Reply body.",context()),/this study/);
  }finally{globalThis.fetch=old;}
});

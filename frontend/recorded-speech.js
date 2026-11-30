/* BROWSER-003: Kokoro-generated deterministic reply audio, same-origin only. */
export class RecordedSpeech {
  constructor(catalog){this.catalog=catalog;this.buffers=new Map();this.job=null;}
  metadata(){
    if(this.catalog?.model!=="hexgrad/Kokoro-82M"||this.catalog?.voice!=="af_heart"||!Array.isArray(this.catalog?.clips))
      throw Error("Kokoro reply audio is unavailable. Reload the study and retry.");
    return {name:"Kokoro Heart · v1.0",lang:"en-US",engine:"Kokoro-82M",voice:"af_heart"};
  }
  async buffer(text,context,signal){
    this.metadata();
    const clip=this.catalog.clips.find(c=>c.text===text);
    if(!clip)throw Error("No Kokoro recording matches this reply. The full text remains in chat.");
    if(this.buffers.has(clip.sha256))return this.buffers.get(clip.sha256);
    const url=new URL(clip.url,window.location.href);
    if(url.origin!==window.location.origin)throw Error("Reply audio must come from this study.");
    const response=await fetch(url,{cache:"force-cache",signal});
    if(!response.ok)throw Error("Reply audio download failed ("+response.status+").");
    const bytes=await response.arrayBuffer();
    const digest=await crypto.subtle.digest("SHA-256",bytes);
    const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
    if(hash!==clip.sha256)throw Error("Reply audio integrity check failed. Reload the study and retry.");
    if(signal?.aborted)throw new DOMException("Playback cancelled.","AbortError");
    const decoded=await context.decodeAudioData(bytes);
    this.buffers.set(hash,decoded);return decoded;
  }
  play(text,context,{start,end,error}){
    this.cancel();
    const job={cancelled:false,source:null,abort:new AbortController()};this.job=job;
    void (async()=>{
      try{
        const buffer=await this.buffer(text,context,job.abort.signal);
        if(job.cancelled||this.job!==job||context.state==="closed")return;
        await context.resume();
        if(job.cancelled||this.job!==job)return;
        const source=context.createBufferSource();job.source=source;source.buffer=buffer;
        source.connect(context.destination);
        source.onended=()=>{source.disconnect();if(!job.cancelled&&this.job===job){this.job=null;end();}};
        source.start();start();
      }catch(exc){if(!job.cancelled&&this.job===job){this.job=null;error(exc);}}
    })();
  }
  cancel(){
    const job=this.job;this.job=null;
    if(!job)return;
    job.cancelled=true;job.abort.abort();
    if(job.source){job.source.onended=null;try{job.source.stop();job.source.disconnect();}catch{}}
  }
}

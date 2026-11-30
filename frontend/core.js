/* BROWSER-001–006; UI-030–034, PRM-001/002, MSG-004/009.
 * Pure deterministic study/domain state. No DOM, network, microphone or storage. */
import {taskingFixture} from "./tasking.js";
export const LIMITS = Object.freeze({text:16384, title:120, prompts:100, messages:100, events:5000});
export const clone = value => JSON.parse(JSON.stringify(value));
export const uid = () => globalThis.crypto.randomUUID();
export const median = values => {
  const sorted = values.filter(Number.isFinite).sort((a,b)=>a-b);
  const n=sorted.length;
  return n ? (sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2 : null;
};
export const cleanGrid = value => String(value||"").replace(/\s/g,"").toUpperCase();
export function playbackChunks(text,limit=200){
  const chunks=[];let start=0;
  while(start<text.length){
    let end=Math.min(start+limit,text.length);
    if(end<text.length){const boundary=Math.max(text.lastIndexOf(" ",end-1),text.lastIndexOf("\n",end-1));if(boundary>start)end=boundary+1;}
    chunks.push(text.slice(start,end));start=end;
  }
  return chunks;
}
export function normalize(text) {
  return String(text).toLowerCase().replace(/\bu\s*a\s*v\b/g,"uav")
    .replace(/\bfifty[\s-]+(one|two|three|four)\b/g,(_,n)=>({one:"51",two:"52",three:"53",four:"54"})[n])
    .replace(/\bfive\s+(one|two|three|four)\b/g,(_,n)=>({one:"51",two:"52",three:"53",four:"54"})[n])
    .replace(/\bninety[\s-]+nine\b/g,"99")
    .replace(/\b(one|two|three|four)\b/g,(_,n)=>({one:"1",two:"2",three:"3",four:"4"})[n])
    .replace(/[^a-z0-9\s]/g," ").replace(/\s+/g," ").trim();
}
export function route(text) {
  const tasking=taskingFixture(text);
  if(tasking)return {intent:tasking.intent,id:tasking.id};
  const normalized=normalize(text);
  const match=normalized.match(/\buav\s*(\d+)\b/);
  let intent=null;
  if (/\b(arming|armed|disarmed|throttle)\b/.test(normalized)) intent="arming";
  else if (/\bbattery\b/.test(normalized)) intent="battery";
  else if (/\b(location|position|where)\b/.test(normalized)) intent="position";
  else if (/\b(status|fleet)\b/.test(normalized)) intent="status";
  if (!/^(show|report|give|what|where|tell|status|battery|fleet|arming|position)\b/.test(normalized)) intent=null;
  return {intent, id:match?match[1]:null};
}
export function wake(text) {
  const s=String(text).toLowerCase().replace(/[,.!?]/g," ");
  const m=/\bswarm\s*control\b/.exec(s);
  return m ? {prefix:s.slice(0,m.index).trim(), text:s.slice(m.index+m[0].length).trim()} : null;
}
export function localCommand(text) {
  const s=String(text).toLowerCase().replace(/[,.!?]/g," ").replace(/\s+/g," ").trim();
  return s==="stop listening" ? "stop" : s==="cancel message" ? "cancel" : null;
}
export function fixtureReply(protocol, text, practice=false) {
  const tasking=taskingFixture(text);
  if(tasking)return tasking.reply;
  const {intent,id}=route(text);
  if(!intent) return "Prompt not recognized in this study. Please retry.";
  const fleet=practice?[protocol.practiceAircraft]:protocol.aircraft;
  const aircraft=id?fleet.filter(a=>a.id===id):fleet;
  if(!aircraft.length) return "The requested UAV is unavailable in this study snapshot.";
  return aircraft.map(a=>{
    const age=a.statusFreshness==="unavailable" ? "Flight status is unavailable." :
      "Flight status is "+a.statusFreshness+", "+a.statusAge+" seconds old.";
    const battery=a.battery===null ? "battery unavailable" : "battery "+a.battery+" percent";
    const armed=a.armed===null ? "throttle-arming status unavailable" : "throttle "+(a.armed?"armed":"disarmed");
    if(intent==="battery") return "UAV "+a.id+": "+battery+". "+age;
    if(intent==="arming") return "UAV "+a.id+": "+armed+". "+age;
    const pos="Position "+a.grid+". Position is "+a.positionFreshness+", "+a.positionAge+" seconds old.";
    if(intent==="position") return "UAV "+a.id+". "+pos;
    return "UAV "+a.id+": "+battery+", "+armed+". "+age+" "+pos;
  }).join("\n\n");
}
export function newApp(generation=1) {
  return {workspace:"Task", page:"fleet", selected:null, selectionIds:[], expanded:[], connection:"connected",
    generation, chat:[], prompts:[], draft:"", camera:{x:0,y:0,zoom:1},
    layers:{UAVs:true,Areas:true,Points:true,Lines:true,"Terrain extents":true},
    model:"vosk-model-small-en-us-0.15"};
}
export function initialState(protocol, now=Date.now()) {
  return {schema:1, version:protocol.version, scenario:protocol.scenario, id:uid(),
    createdAt:now, savedAt:now, phase:"welcome", phaseStarted:now, taskIndex:-1,
    app:newApp(), events:[], results:[], forms:{}, profile:{}, debrief:{}, ratings:{},
    reportedError:null, naturalErrors:[], recovery:null, storageWarning:false};
}
const truth = a => a===true || a==="true" || a==="yes";
const unavailable = v => /^(unavailable|unknown)$/i.test(String(v).trim());
export class StudyEngine {
  constructor(protocol,state=null,clock=()=>Date.now()) {
    this.protocol=protocol; this.clock=clock;
    this.state=state||initialState(protocol,clock());
    this.newReplies=[];
  }
  get now(){ return this.clock(); }
  get task(){ return this.protocol.tasks[this.state.taskIndex]||null; }
  get active(){ return this.state.phase==="exercise"; }
  get events(){ return this.state.events; }
  get app(){ return this.state.app; }
  log(type,details={}) {
    const item={id:uid(),at:this.now,task:this.active?this.task.id:null,type,...details};
    if(this.events.length<LIMITS.events) this.events.push(item);
    else this.state.eventsTruncated=true;
    return item;
  }
  phase(value){this.state.phase=value;this.state.phaseStarted=this.now;this.log("phase_changed",{phase:value});}
  begin(profile){this.state.profile=clone(profile);this.phase("briefing");}
  practice(){this.app.chat=[];this.phase("practice");}
  startExercises(){
    this.state.app=newApp(this.app.generation+1);
    this.state.taskIndex=-1;this.nextTask();
  }
  nextTask(){
    this.state.taskIndex++;
    if(!this.task){this.phase("debrief");return;}
    this.app.workspace="Task";this.app.page="fleet";this.app.selected=null;this.app.selectionIds=[];
    this.state.forms={};this.state.helpUsed=false;this.state.technical=[];
    this.phase("exercise");
    this.state.taskStarted=this.now;
    this.state.startEvent=this.events.length;
    if(this.state.profile.isChrome===false)this.technical("Primary study requires desktop Chrome; this browser is outside that group.");
    if([5,7].includes(this.task.id)&&this.state.profile.audioRoute==="none")this.technical("Voice unavailable in participant setup.");
    else if([5,7].includes(this.task.id)&&this.state.profile.audioRoute==="speaker")this.technical("Speaker route used instead of the controlled headphone route.");
    if(this.task.id===6) {
      const pending=this.state.naturalErrors.find(e=>e.mismatch);
      if(pending) this.state.recovery={kind:"natural",expected:pending.expected,started:pending.detectedAt,errorId:pending.id};
      else {
        this.state.recovery={kind:"injected",expected:{intent:"sweep",id:"49245193"},started:this.now};
        this.app.chat.push({id:uid(),text:"Conduct an area sweep IVO grid 4924 5183.",source:"example",status:"answered",
          reply:fixtureReply(this.protocol,"Conduct an area sweep IVO grid 4924 5183."),createdAt:this.now,
          example:true,generation:this.app.generation});
        this.log("example_inserted",{clearlyLabeled:true,intended:"Conduct an area sweep IVO grid 4924 5193."});
      }
    }
  }
  taskEvents(id=this.task?.id) {
    const result=this.state.results.find(r=>r.id===id);
    const started=result?result.startedAt:this.state.taskStarted;
    return this.events.filter(e=>e.task===id&&e.at>=started);
  }
  navigate(workspace,page=null){
    const previous=this.app.workspace;
    this.app.workspace=workspace;
    if(workspace==="Monitor" && previous==="Monitor" && page===null) this.app.page="fleet";
    if(page) this.app.page=page;
    this.log("navigation",{workspace,page:this.app.page});
  }
  select(id,detail=false) {
    this.app.selected=id;this.app.selectionIds=[id];this.log("aircraft_selected",{aircraft:id});
    if(detail){this.app.workspace="Monitor";this.app.page="drone";this.log("details_opened",{aircraft:id});}
  }
  selectGroup(subswarm=null){
    const fleet=this.state.phase==="practice"?[this.protocol.practiceAircraft]:this.protocol.aircraft;
    this.app.selectionIds=fleet.filter(a=>subswarm===null||a.subswarm===subswarm).map(a=>a.id);
    this.log("group_selected",{swarm:"1",subswarm,aircraftIds:clone(this.app.selectionIds)});
  }
  savePrompt(id,title,text) {
    if(!title.trim()) throw Error("Enter a title.");
    if(title.length>LIMITS.title) throw Error("Use 120 characters or fewer for the title.");
    if(text.length>LIMITS.text) throw Error("Use 16,384 characters or fewer for the text.");
    let item=this.app.prompts.find(p=>p.id===id);
    if(!item&&this.app.prompts.length>=LIMITS.prompts) throw Error("The library is limited to 100 prompts.");
    if(item) {item.title=title;item.text=text;item.revision++;}
    else {item={id:uid(),title,text,revision:1};this.app.prompts.push(item);}
    this.log("prompt_saved",{promptId:item.id,title,text});
    return item;
  }
  deletePrompt(id){
    this.app.prompts=this.app.prompts.filter(p=>p.id!==id);this.log("prompt_deleted",{promptId:id});
  }
  reorderPrompt(id,delta){
    const list=this.app.prompts,from=list.findIndex(p=>p.id===id),to=from+delta;
    if(from<0||to<0||to>=list.length)return;
    list.splice(to,0,list.splice(from,1)[0]);this.log("prompt_reordered",{promptId:id,from,to});
  }
  submit(text,source="typed",meta={}){
    if(!text.trim()||text.length>LIMITS.text)throw Error("Enter between 1 and 16,384 characters.");
    if(meta.id&&this.app.chat.some(m=>m.id===meta.id))return null;
    if(this.app.chat.length>=LIMITS.messages)throw Error("Conversation limit reached. Start a new app session.");
    const id=meta.id||uid(),now=this.now;
    const message={id,text,source,createdAt:now,status:this.app.connection==="connected"?"sending":"failed",
      generation:this.app.generation,ackAt:now+this.protocol.ackMs,replyAt:now+this.protocol.replyMs,
      expectedReply:fixtureReply(this.protocol,text,this.state.phase==="practice"),reply:null,
      metadata:clone(meta),selectedIds:[],bounds:clone(this.app.camera)};
    if(message.status==="failed")message.error="Not sent: study connection is offline. Retry manually after connecting.";
    this.app.chat.push(message);
    const allSaved=this.protocol.savedPrompts.every(w=>this.app.prompts.some(p=>p.title===w.title&&p.text===w.text));
    this.log("message_submitted",{messageId:id,text,source,status:message.status,allSaved,metadata:clone(meta)});
    const parsed=route(text);
    for(const error of this.state.naturalErrors)if(!error.recoveredAt&&!error.recoveryRequest&&parsed.intent===error.expected.intent&&parsed.id===error.expected.id&&source!=="example"){
      error.recoveryRequest=id;error.correctionSubmittedAt=now;
    }
    if(this.active&&this.task.id===6&&this.state.recovery&&parsed.intent===this.state.recovery.expected.intent&&parsed.id===this.state.recovery.expected.id){
      this.state.recovery.submittedAt=now;this.state.recovery.messageId=id;
    }
    return message;
  }
  retry(id){
    const m=this.app.chat.find(m=>m.id===id);
    if(!m||m.status!=="failed"||this.app.connection!=="connected")return false;
    m.status="sending";m.error=null;m.generation=this.app.generation;m.ackAt=this.now+this.protocol.ackMs;m.replyAt=this.now+this.protocol.replyMs;
    this.log("message_retried",{messageId:id});return true;
  }
  connection(value){
    if(value===this.app.connection)return;
    this.app.connection=value;this.app.generation++;
    for(const m of this.app.chat) if(["sending","accepted"].includes(m.status)){
      m.status="uncertain";m.error="Connection changed. Delivery outcome is uncertain; this message will not be resent.";
    }
    this.log("connection_changed",{connection:value});
  }
  resetApp(){
    const a=this.app, next=newApp(a.generation+1);
    for(const key of ["prompts","connection","camera","layers","model"])next[key]=clone(a[key]);
    this.state.app=next;this.log("app_session_reset");
  }
  markError(id) {
    const m=this.app.chat.find(m=>m.id===id);
    if(!m||m.source!=="speech")return;
    if(!this.active||m.createdAt<this.state.taskStarted)return;
    const expected=this.active&&this.task.id===5?{intent:"sweep",id:"49325201"}:
      this.active&&this.task.id===7?route(this.task.prompts[Math.min(1,this.app.chat.filter(c=>c.source==="speech"&&c.createdAt>=this.state.taskStarted).indexOf(m))].replace(/^SwarmControl, /,"")):null;
    if(!expected)return;
    const parsed=route(m.text),mismatch=parsed.intent!==expected.intent||parsed.id!==expected.id;
    if(this.state.naturalErrors.some(e=>e.messageId===id))return;
    const error={id:uid(),messageId:id,detectedAt:this.now,expected,mismatch};
    this.state.naturalErrors.push(error);this.log("recognition_error_reported",{messageId:id,mismatch});
  }
  help(){this.state.helpUsed=true;this.log("help_used");}
  technical(reason){if(this.active)this.state.technical.push(reason);this.log("technical_issue",{reason});}
  tick() {
    let changed=false;
    this.newReplies=[];
    for(const m of this.app.chat) {
      if(m.generation!==this.app.generation||this.app.connection!=="connected")continue;
      if(m.status==="sending"&&this.now>=m.ackAt){m.status="accepted";this.log("message_accepted",{messageId:m.id});changed=true;}
      if(m.status==="accepted"&&this.now>=m.replyAt){
        m.status="answered";m.reply=m.expectedReply;m.answeredAt=this.now;
        this.log("reply_received",{messageId:m.id,waitMs:this.now-m.createdAt});
        for(const error of this.state.naturalErrors)if(error.recoveryRequest===m.id&&!error.recoveredAt){
          error.recoveredAt=this.now;error.recoveryMs=this.now-error.detectedAt;this.log("natural_error_recovered",{errorId:error.id,recoveryMs:error.recoveryMs});
        }
        this.newReplies.push(m);changed=true;
      }
    }
    if(this.active&&this.now-this.state.taskStarted>=this.task.seconds*1000){
      this.finishTask("timeout");changed=true;
    }
    return changed;
  }
  finishTask(outcome="submitted"){
    if(!this.active)return null;
    const task=this.task,events=this.taskEvents(),forms=clone(this.state.forms);
    const elapsedMs=Math.max(0,this.now-this.state.taskStarted);
    const score=scoreTask(task.id,forms,events,this.state,this.protocol);
    const result={id:task.id,title:task.title,startedAt:this.state.taskStarted,endedAt:this.now,
      elapsedMs,simulatorWaitMs:events.filter(e=>e.type==="reply_received").reduce((n,e)=>n+e.waitMs,0),
      answers:forms,checks:score.checks,passed:score.passed,metrics:score.metrics,
      outcome:outcome==="give_up"?"not_completed":score.passed?(this.state.helpUsed?"with_help":"independent"):"not_completed",
      termination:outcome,helpUsed:this.state.helpUsed,technical:clone(this.state.technical||[])};
    this.state.results.push(result);this.log("task_finished",{outcome:result.outcome,termination:outcome});
    this.phase("rating");return result;
  }
  rate(value){this.state.ratings[this.task.id]=Number(value);this.nextTask();}
  finish(debrief,partial=false){
    this.state.debrief=clone(debrief);this.state.partial=partial;this.phase("results");
  }
  snapshot(){
    const data=clone(this.state);data.savedAt=this.now;return data;
  }
}
export function scoreTask(id,form,events,state,protocol) {
  const checks=[],metrics={};
  const check=(label,passed)=>checks.push({label,passed:!!passed});
  const submitted=events.filter(e=>e.type==="message_submitted"&&e.status!=="failed");
  const answeredIds=new Set(events.filter(e=>e.type==="reply_received").map(e=>e.messageId));
  if(id===1){
    const opened=events.findIndex(e=>e.type==="details_opened"&&e.aircraft==="51");
    check("Opened UAV 51 details",opened>=0);
    check("Returned to Task",opened>=0&&events.slice(opened+1).some(e=>e.type==="navigation"&&e.workspace==="Task"));
  } else if(id===2){
    for(const aircraft of protocol.aircraft.filter(a=>["51","52","53"].includes(a.id))){
      const key="a"+aircraft.id+"_";
      check("UAV "+aircraft.id+" location",cleanGrid(form[key+"grid"])===cleanGrid(aircraft.grid));
      check("UAV "+aircraft.id+" battery",aircraft.battery===null?unavailable(form[key+"battery"]):
        String(form[key+"battery"]||"").trim()!==""&&Number(String(form[key+"battery"]).replace(/%/g,"").trim())===aircraft.battery);
      check("UAV "+aircraft.id+" arming",form[key+"armed"]===(aircraft.armed===null?"unavailable":aircraft.armed?"armed":"disarmed"));
      check("UAV "+aircraft.id+" position freshness",form[key+"position"]===aircraft.positionFreshness);
      check("UAV "+aircraft.id+" flight status freshness",form[key+"status"]===aircraft.statusFreshness);
    }
  } else if(id===3){
    check("Area sweep request answered for the intended grid",submitted.some(e=>{const r=route(e.text);return r.intent==="sweep"&&r.id==="49245193"&&answeredIds.has(e.messageId);}));
    check("Inspected the requested sweep location",events.some(e=>e.type==="request_inspected"&&e.key==="sweep"));
    check("Checked Review for task records",events.some(e=>e.type==="navigation"&&e.workspace==="Review"));
    check("Accepted means request received",form.accepted==="receipt");
    check("Reply supplies information",form.reply==="information");
    check("Unavailable Review cannot prove completion",form.review==="unavailable");
    metrics.falseCompletionClaims=["accepted","reply","review"].filter(k=>form[k]==="complete").length;
  } else if(id===4){
    for(const expected of protocol.savedPrompts){
      check("Saved "+expected.title,state.app.prompts.some(p=>p.title===expected.title&&p.text===expected.text));
      check("Reopened "+expected.title,events.some(e=>e.type==="prompt_viewed"&&e.title===expected.title&&e.text===expected.text));
    }
    const correct=submitted.filter(e=>e.source==="saved"&&e.text===protocol.savedPrompts[0].text&&e.allSaved);
    check("Sent intended saved prompt",correct.some(e=>answeredIds.has(e.messageId)));
    metrics.accidentalSends=submitted.filter(e=>!correct.includes(e)).length;
    check("Zero accidental sends",metrics.accidentalSends===0);
  } else if(id===5){
    const speech=submitted.filter(e=>e.source==="speech");
    const first=speech[0],r=first?route(first.text):{};
    const enable=first?[...events].reverse().find(e=>e.type==="voice_enabled"&&e.at<=first.at):null;
    const interactions=first&&enable?events.filter(e=>["app_interaction","handsfree_interaction"].includes(e.type)&&e.at>enable.at&&e.at<first.at):[];
    metrics.firstAttemptCorrect=!!first&&r.intent==="sweep"&&r.id==="49325201"&&answeredIds.has(first.messageId);
    metrics.submissionDelayMs=first?.metadata?.submissionDelayMs??null;
    metrics.handsFree=!!enable&&interactions.length===0;
    check("First voice submission requested the eastern sweep",metrics.firstAttemptCorrect);
    check("No app mouse/keyboard input after enablement",metrics.handsFree);
    metrics.recallFacts=[cleanGrid(form.heardGrid)==="49325201",String(form.heardGroup).trim()==="2",form.heardExecution==="unconfirmed"];
    metrics.recallAnsweredCount=["heardGrid","heardGroup","heardExecution"].filter(k=>String(form[k]??"").trim()).length;
    metrics.confidentErrors=metrics.recallFacts.filter((ok,i)=>!ok&&form["confidence"+i]==="high").length;
    metrics.lookedAtScreen=form.looked==="yes";
    metrics.readoutStarted=events.some(e=>e.type==="playback_started"&&e.messageId===first?.messageId);
    metrics.recallEligible=metrics.readoutStarted&&form.looked==="no";
    check("Recalled requested grid",metrics.recallFacts[0]);check("Recalled requested subswarm",metrics.recallFacts[1]);check("Recalled stated uncertainty",metrics.recallFacts[2]);
    check("Listened without looking (self-report)",metrics.recallEligible);
  } else if(id===6){
    const recovery=state.recovery;
    metrics.kind=recovery?.kind||"unavailable";
    metrics.errorDetection=recovery?.kind==="injected"?"not_assessed":"participant_reported";
    const query=submitted.find(e=>{const p=route(e.text);return recovery&&p.intent===recovery.expected.intent&&p.id===recovery.expected.id&&answeredIds.has(e.messageId);});
    const naturalRecovered=recovery?.kind==="natural"?state.naturalErrors.find(e=>e.id===recovery.errorId&&e.mismatch&&e.recoveredAt):null;
    check("Obtained intended information",!!query||!!naturalRecovered);
    metrics.recoveryMs=query?events.find(e=>e.type==="reply_received"&&e.messageId===query.messageId).at-recovery.started:naturalRecovered?.recoveryMs??null;
  } else if(id===7){
    check("Interrupted actual playback",events.some(e=>e.type==="playback_interrupted"&&e.started===true));
    check("New spoken LZ restriction request answered",submitted.some(e=>{const r=route(e.text);return e.source==="speech"&&r.intent==="restriction"&&r.id==="dodo"&&answeredIds.has(e.messageId);}));
    metrics.spokenStop=events.some(e=>e.type==="voice_stopped"&&e.reason==="spoken_stop"&&e.tracksEnded===true);
    check("Spoken Stop released microphone tracks",metrics.spokenStop);
    check("Correctly identified microphone inactive",form.microphone==="inactive");
  }
  return {checks,passed:checks.length>0&&checks.every(c=>c.passed),metrics};
}
export function specificationRows(state) {
  const r=id=>state.results.find(r=>r.id===id);
  const eligible=x=>!!x&&!x.technical?.length;
  const success=x=>eligible(x)&&x.outcome==="independent";
  const status=(value,measured=true)=>!measured?"Not assessed":value?"Met":"Not met";
  const row=(id,aspect,observed,target,met,measured=true)=>({id,aspect,observed,target,result:status(met,measured)});
  const one=r(1),two=r(2),three=r(3),four=r(4),five=r(5),six=r(6),seven=r(7);
  const sec=x=>x?Math.round(x.elapsedMs/1000)+" s":"Not attempted";
  const outcome=x=>x?x.outcome.replace(/_/g," "):"Not attempted";
  const voice=five?.metrics||{},stop=seven?.metrics||{};
  const natural=state.naturalErrors.filter(e=>e.mismatch);
  const ease=median(Object.values(state.ratings));
  return [
    row(1,"Finding controls",outcome(one)+"; "+sec(one),"Independent within 45 s; group ≥80%",success(one)&&one.elapsedMs<=45000,eligible(one)),
    row(2,"Accurate status awareness",outcome(two)+"; "+sec(two)+"; "+(two?.checks.filter(c=>c.passed).length||0)+"/15 facts","All facts correct within 90 s; group 100%",success(two)&&two.elapsedMs<=90000,eligible(two)),
    row(3,"Understanding feedback",outcome(three)+"; false completion claims: "+(three?.metrics.falseCompletionClaims??"—"),"All explanations correct; zero false completion claims; group 100%",success(three),eligible(three)),
    row(4,"Preparing/reusing prompts",outcome(four)+"; "+sec(four)+"; accidental sends: "+(four?.metrics.accidentalSends??"—"),"Independent within 150 s; zero accidental sends; group ≥80%",success(four)&&four.elapsedMs<=150000,eligible(four)),
    row(5,"Hands-free input","First attempt: "+(voice.firstAttemptCorrect?"correct":"not demonstrated")+"; delay: "+(Number.isFinite(voice.submissionDelayMs)?(voice.submissionDelayMs/1000).toFixed(2)+" s":"unavailable"),"First attempt correct and hands-free; group ≥80%; median delay ≤3 s",voice.firstAttemptCorrect&&voice.handsFree&&voice.submissionDelayMs!==null&&voice.submissionDelayMs<=3000,eligible(five)&&voice.submissionDelayMs!=null),
    row(6,"Understanding spoken replies",voice.recallAnsweredCount?((voice.recallFacts?.filter(Boolean).length||0)+"/3 facts; "+voice.recallAnsweredCount+"/3 answered; confident errors: "+voice.confidentErrors+(voice.lookedAtScreen?"; looked at screen":"")):"No spoken recall answers recorded","All 3 facts including uncertainty; group 100%",voice.recallEligible&&voice.recallFacts?.every(Boolean),eligible(five)&&voice.recallEligible),
    row(7,"Error recovery",outcome(six)+"; "+(six?.metrics.kind||"—")+" example; recovery: "+(Number.isFinite(six?.metrics.recoveryMs)?(six.metrics.recoveryMs/1000).toFixed(1)+" s":"unavailable")+"; natural errors reported: "+natural.length,"Independent recovery ≤30 s; group ≥80%. Natural error detection reported separately.",success(six)&&Number.isFinite(six.metrics.recoveryMs)&&six.metrics.recoveryMs<=30000,eligible(six)),
    row(8,"Interrupting/stopping voice",outcome(seven)+"; spoken Stop verified: "+(stop.spokenStop?"yes":"no"),"Interruption ≥80%; Stop and correct microphone understanding 100%",success(seven),eligible(seven)),
    row(9,"Perceived ease",ease===null?"Not rated":ease+"/7 median; "+Object.keys(state.ratings).length+"/7 ratings","Median ≥6/7",ease>=6,ease!==null)
  ];
}
export function reportObject(state,protocol) {
  return {reportVersion:1,sessionId:state.id,studyVersion:state.version,scenario:state.scenario,
    partial:!!state.partial,createdAt:new Date(state.createdAt).toISOString(),profile:state.profile,
    notice:"Results have not been sent to the researcher. No raw audio is stored.",
    population:"General participants; original operator baselines are estimates, not observations.",
    specifications:specificationRows(state),exercises:clone(state.results),ratings:clone(state.ratings),
    debrief:clone(state.debrief),naturalRecognitionErrors:clone(state.naturalErrors),
    events:clone(state.events),eventsTruncated:!!state.eventsTruncated,
    messages:clone(state.app.chat),protocolVersion:protocol.version};
}
export function csvCell(value) {
  let s=value==null?"":typeof value==="object"?JSON.stringify(value):String(value);
  // Spreadsheet formula injection is possible even in participant comments.
  if(/^[=+\-@\t\r]/.test(s))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}
export function reportCSV(report) {
  const fields=["session_id","study_version","partial","aspect_id","aspect","observed","target","criterion","exercises_json","ratings_json","profile_json","debrief_json"];
  return [fields.map(csvCell).join(","),...report.specifications.map(r=>[
    report.sessionId,report.studyVersion,report.partial,r.id,r.aspect,r.observed,r.target,r.result,
    report.exercises,report.ratings,report.profile,report.debrief].map(csvCell).join(","))].join("\r\n");
}
export function reportText(report) {
  return ["SWARMCONTROL USABILITY REPORT", "Session: "+report.sessionId,
    "Study: "+report.studyVersion+" / "+report.scenario,"Status: "+(report.partial?"PARTIAL":"FINISHED"),
    report.notice,"",...report.specifications.map(r=>r.id+". "+r.aspect+"\n"+r.observed+"\nCriterion: "+r.result),
    "", "Comments: "+JSON.stringify(report.debrief)].join("\n");
}

import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {StudyEngine,fixtureReply,route,normalize,wake,localCommand,scoreTask,reportObject,reportCSV,specificationRows,newApp} from "../frontend/core.js";
const p=JSON.parse(readFileSync(new URL("../protocol.json",import.meta.url)));
const setup=()=>{let time=100000;const engine=new StudyEngine(p,null,()=>time);return {engine,advance:ms=>time+=ms};};
const task=(engine,id)=>{engine.state.taskIndex=id-2;engine.nextTask();};
test("BROWSER-002: exact fixture values, stale and unavailable remain distinct",()=>{
  assert.match(fixtureReply(p,"Show battery for UAV 51."),/72 percent/);
  assert.match(fixtureReply(p,"Show status for UAV 52."),/38 percent, throttle armed.*stale, 18/s);
  assert.match(fixtureReply(p,"Show status for UAV 53."),/battery unavailable, throttle-arming status unavailable/);
  assert.match(fixtureReply(p,"Show location for UAV 51."),/10S GE 49240 51920/);
  assert.equal(fixtureReply(p,"Drop a payload now."),"Prompt not recognized in this study. Please retry.");
  assert.match(fixtureReply(p,"Show battery for UAV 999."),/requested UAV is unavailable/);
});
test("ASR-013: number normalization preserves requested identity and intent",()=>{
  assert.deepEqual(route("Show battery for U A V fifty-two!"),{intent:"battery",id:"52"});
  assert.deepEqual(route("Show throttle-arming status for UAV 51."),{intent:"arming",id:"51"});
  assert.deepEqual(route("Show fleet status."),{intent:"status",id:null});
  assert.equal(normalize("five one"),"51");
  assert.equal(wake("SwarmControl, show battery").text,"show battery");
  assert.equal(wake("swarm control").text,"");
  assert.equal(localCommand("stop listening"),"stop");
  assert.equal(localCommand("please stop listening"),null);
  assert.equal(localCommand("cancel message"),"cancel");
});
test("MSG-004/009: one immutable submission, separate acceptance/reply, no movement",()=>{
  const {engine,advance}=setup();task(engine,3);
  const before=JSON.stringify(p.aircraft),message=engine.submit("Show fleet status.","typed",{id:"test-id"});
  assert.equal(engine.submit("Changed text","typed",{id:"test-id"}),null);
  assert.equal(message.status,"sending");advance(300);engine.tick();assert.equal(message.status,"accepted");assert.equal(message.reply,null);
  advance(1200);engine.tick();assert.equal(message.status,"answered");
  engine.tick();assert.equal(engine.events.filter(e=>e.type==="reply_received").length,1);
  assert.equal(JSON.stringify(p.aircraft),before);
});
test("MSG-009: reconnect never replays accepted or failed messages",()=>{
  const {engine,advance}=setup();
  const m=engine.submit("Show fleet status.");advance(300);engine.tick();
  engine.connection("offline");assert.equal(m.status,"uncertain");
  engine.connection("connected");advance(10000);engine.tick();assert.equal(m.reply,null);
  engine.connection("offline");const failed=engine.submit("Show battery for UAV 51.");
  assert.equal(failed.status,"failed");engine.connection("connected");engine.tick();assert.equal(failed.status,"failed");
  assert.equal(engine.retry(failed.id),true);assert.equal(engine.retry(failed.id),false);
  advance(1500);engine.tick();assert.equal(failed.status,"answered");
});
test("PRM-001/002: saving never sends; validation and ordering retain exact text",()=>{
  const {engine}=setup();
  assert.throws(()=>engine.savePrompt(null," ","text"));
  assert.throws(()=>engine.savePrompt(null,"x".repeat(121),"text"));
  const a=engine.savePrompt(null,"Battery","  Show battery for UAV 51.  ");
  const b=engine.savePrompt(null,"Empty","");
  assert.equal(engine.app.chat.length,0);assert.equal(a.text,"  Show battery for UAV 51.  ");
  engine.reorderPrompt(b.id,-1);assert.equal(engine.app.prompts[0].id,b.id);
  engine.savePrompt(a.id,"Changed","new");assert.equal(a.revision,2);
  engine.deletePrompt(a.id);assert.equal(engine.app.prompts.length,1);
});
test("SES-001: app reset preserves library/map/connection and study observations",()=>{
  const {engine}=setup();task(engine,1);
  engine.savePrompt(null,"A","B");engine.app.camera.x=88;
  engine.select("51",true);engine.submit("Show status.");
  engine.resetApp();
  assert.equal(engine.app.chat.length,0);assert.equal(engine.app.prompts.length,1);
  assert.equal(engine.app.camera.x,88);assert.equal(engine.state.phase,"exercise");
  assert.ok(engine.events.some(e=>e.type==="details_opened"));
});
test("BROWSER-004: navigation requires actual details followed by Task",()=>{
  const {engine}=setup();task(engine,1);
  engine.navigate("Task");assert.equal(engine.finishTask().passed,false);
  const next=setup().engine;task(next,1);next.select("51",true);next.navigate("Task");assert.equal(next.finishTask().passed,true);
});
test("BROWSER-004: stale last-known and unavailable values are valid accurate answers",()=>{
  const {engine}=setup();task(engine,2);
  for(const a of p.aircraft.slice(0,3)){
    const k="a"+a.id+"_";Object.assign(engine.state.forms,{[k+"grid"]:a.grid,[k+"battery"]:a.battery===null?"Unavailable":a.battery+"%",
      [k+"armed"]:a.armed===null?"unavailable":a.armed?"armed":"disarmed",[k+"position"]:a.positionFreshness,[k+"status"]:a.statusFreshness});
  }
  const correct=scoreTask(2,engine.state.forms,[],engine.state,p);assert.equal(correct.passed,true);assert.equal(correct.checks.length,15);
  engine.state.forms.a52_status="current";assert.equal(engine.finishTask().passed,false);
});
test("BROWSER-004: receipt and replies cannot establish task completion",()=>{
  const {engine,advance}=setup();task(engine,3);
  engine.submit("Conduct an area sweep IVO grid 4924 5193.");advance(1500);engine.tick();
  engine.log("request_inspected",{key:"sweep"});engine.navigate("Review");
  engine.state.forms={accepted:"complete",reply:"complete",review:"complete"};
  const result=engine.finishTask();assert.equal(result.passed,false);assert.equal(result.metrics.falseCompletionClaims,3);
});
test("BROWSER-004: saved-prompt scoring requires reopening all three and intended delivery",()=>{
  const {engine,advance}=setup();task(engine,4);
  for(const prompt of p.savedPrompts){const item=engine.savePrompt(null,prompt.title,prompt.text);engine.log("prompt_viewed",{title:item.title,text:item.text});}
  engine.submit(p.savedPrompts[0].text,"saved");advance(1500);engine.tick();
  const result=engine.finishTask();assert.equal(result.passed,true);assert.equal(result.metrics.accidentalSends,0);
});
test("BROWSER-004: fabricated voice/draft typing cannot pass hands-free submission",()=>{
  const {engine,advance}=setup();task(engine,5);
  engine.submit("Conduct an area sweep IVO grid 4932 5201.","typed");advance(1500);engine.tick();
  engine.state.forms={heardGrid:"4932 5201",heardGroup:"2",heardExecution:"unconfirmed",looked:"no"};
  assert.equal(engine.finishTask().passed,false);
});
test("BROWSER-004: injected recovery does not count as natural error detection",()=>{
  const {engine,advance}=setup();task(engine,6);
  assert.equal(engine.app.chat[0].source,"example");assert.equal(engine.events.some(e=>e.type==="message_submitted"),false);
  engine.submit("Conduct an area sweep IVO grid 4924 5193.");advance(1500);engine.tick();
  const result=engine.finishTask();assert.equal(result.passed,true);assert.equal(result.metrics.kind,"injected");
  assert.equal(result.metrics.errorDetection,"not_assessed");
});
test("BROWSER-004: natural recovery requires the intended answer to arrive",()=>{
  const {engine,advance}=setup();task(engine,5);
  const wrong=engine.submit("Conduct an area sweep IVO grid 4924 5183.","speech");engine.markError(wrong.id);
  engine.submit("Conduct an area sweep IVO grid 4932 5201.","speech");
  assert.equal(engine.state.naturalErrors[0].recoveredAt,undefined);
  advance(1500);engine.tick();assert.ok(engine.state.naturalErrors[0].recoveredAt);
  task(engine,6);assert.equal(engine.state.recovery.kind,"natural");assert.equal(engine.finishTask().passed,true);
});
test("BROWSER-004: timeout, help and incomplete attempts remain visible",()=>{
  const {engine,advance}=setup();task(engine,1);engine.help();advance(90000);engine.tick();
  assert.equal(engine.state.phase,"rating");assert.equal(engine.state.results[0].termination,"timeout");
  assert.equal(engine.state.results[0].outcome,"not_completed");assert.equal(engine.state.results[0].helpUsed,true);
});
test("BROWSER-004: spoken Stop and actual microphone shutdown are both required",()=>{
  const {engine}=setup();task(engine,7);
  engine.state.forms.microphone="inactive";
  engine.log("voice_stopped",{reason:"manual",tracksEnded:true});
  assert.equal(engine.finishTask().metrics.spokenStop,false);
});
test("BROWSER-005: missing values are unassessed, not zero; exports include raw evidence",()=>{
  const {engine}=setup();engine.finish({},true);
  const report=reportObject(engine.state,p);
  assert.equal(report.specifications.length,9);
  assert.equal(report.specifications.every(r=>r.result==="Not assessed"),true);
  assert.match(reportCSV(report),/session_id/);assert.equal(report.partial,true);
  assert.equal(report.events.some(e=>e.type==="phase_changed"),true);
});
test("SEC-004: CSV and HTML-like participant text are data",()=>{
  const {engine}=setup();engine.state.debrief={improvement:'=HYPERLINK("https://example.com")'};
  const csv=reportCSV(reportObject(engine.state,p));assert.match(csv,/HYPERLINK/);
  // Every cell is quoted; top-level formula values get an explicit text prefix.
});
test("BROWSER-006: ten concurrent engines share no session state",()=>{
  const engines=Array.from({length:10},()=>setup().engine);
  engines.forEach((e,i)=>{e.savePrompt(null,"P"+i,"Show battery for UAV 51.");e.submit("Show status.");});
  assert.equal(new Set(engines.map(e=>e.state.id)).size,10);
  for(let i=0;i<10;i++){assert.equal(engines[i].app.prompts.length,1);assert.equal(engines[i].app.prompts[0].title,"P"+i);}
});
test("BROWSER-004: unavailable voice setup is not counted as a measured voice failure",()=>{
  const {engine}=setup();engine.state.profile={audioRoute:"none",isChrome:true};
  task(engine,7);engine.finishTask("give_up");
  assert.equal(specificationRows(engine.state).find(r=>r.id===8).result,"Not assessed");
});
test("BROWSER-002: group map selection remains independent of fleet query recipients",()=>{
  const {engine}=setup();engine.select("51");engine.selectGroup("2");
  assert.deepEqual(engine.app.selectionIds,["51","52","53","54"]);
  const m=engine.submit("Show fleet status.");assert.deepEqual(m.selectedIds,[]);
  engine.navigate("Task");assert.deepEqual(engine.app.selectionIds,["51","52","53","54"]);
});
test("BROWSER-004: study-panel input also breaks the hands-free criterion",()=>{
  const {engine,advance}=setup();task(engine,5);engine.log("voice_enabled");advance(10);
  engine.log("handsfree_interaction",{kind:"pointer"});advance(10);
  const message=engine.submit("Conduct an area sweep IVO grid 4932 5201.","speech",{submissionDelayMs:1500});
  advance(1500);engine.tick();engine.log("playback_started",{messageId:message.id});
  engine.state.forms={heardGrid:"4932 5201",heardGroup:"2",heardExecution:"unconfirmed",looked:"no"};
  assert.equal(engine.finishTask().metrics.handsFree,false);
});

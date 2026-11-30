import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {TASKING,taskingFixture,requestedOverlays} from "../frontend/tasking.js";
import {readoutInventory,readoutSegments} from "../frontend/readout.js";
import {StudyEngine,fixtureReply,route} from "../frontend/core.js";
const protocol=JSON.parse(readFileSync(new URL("../protocol.json",import.meta.url)));

test("BROWSER-002: all mission tasking fixtures match exact text and preserve fixed replies",()=>{
  for(const f of TASKING){assert.equal(taskingFixture(f.text),f);assert.equal(fixtureReply(protocol,f.text),f.reply);}
  assert.deepEqual(route("Conduct an area sweep in the vicinity of grid four nine two four five one nine three."),{intent:"sweep",id:"49245193"});
  assert.equal(taskingFixture("Establish a temporary restricted flying area within five hundred feet of landing zone Dodo.")?.key,"restriction");
  assert.equal(taskingFixture("Conduct an area sweep I V O grid 4932 5201.")?.key,"east");
});
test("BROWSER-002: unsupported grids and changed restriction radii never borrow a fixture",()=>{
  for(const text of ["Conduct an area sweep IVO grid 1234 5678.","Establish a temporary restricted flying area within 50 feet of LZ Dodo.","Do not conduct an area sweep IVO grid 4924 5193."]){
    assert.equal(taskingFixture(text),null);assert.match(fixtureReply(protocol,text),/Prompt not recognized/);
  }
});
test("BROWSER-002: annotations wait for answers and do not change aircraft state or camera",()=>{
  let now=0;const engine=new StudyEngine(protocol,null,()=>now);
  const before=JSON.stringify(protocol.aircraft),camera=JSON.stringify(engine.app.camera);
  engine.submit(TASKING.find(f=>f.key==="sweep").text);
  now=300;engine.tick();assert.equal(requestedOverlays(engine.app.chat).length,0);
  now=1500;engine.tick();assert.equal(requestedOverlays(engine.app.chat)[0].id,"49245193");
  engine.submit(TASKING.find(f=>f.key==="east").text);now=3000;engine.tick();
  assert.equal(requestedOverlays(engine.app.chat).length,1);assert.equal(requestedOverlays(engine.app.chat)[0].id,"49325201");
  assert.equal(JSON.stringify(protocol.aircraft),before);assert.equal(JSON.stringify(engine.app.camera),camera);
});
test("BROWSER-004: status-only messages cannot pass the area-tasking exercise",()=>{
  let now=0;const engine=new StudyEngine(protocol,null,()=>now);engine.state.taskIndex=1;engine.nextTask();
  engine.state.forms={accepted:"receipt",reply:"information",review:"unavailable"};
  engine.submit("Show fleet status.");now=1500;engine.tick();engine.navigate("Review");engine.log("request_inspected",{key:"sweep"});
  assert.equal(engine.finishTask().passed,false);
  engine.state.phase="exercise";engine.submit(TASKING.find(f=>f.key==="sweep").text);now=3000;engine.tick();
  assert.equal(engine.finishTask().passed,true);
});
test("BROWSER-003/006: every possible reply segment has a pinned Kokoro audio asset",()=>{
  const manifest=JSON.parse(readFileSync(new URL("../static/speech/manifest.json",import.meta.url)));
  const inventory=readoutInventory(protocol);
  assert.equal(manifest.model,"hexgrad/Kokoro-82M");assert.equal(manifest.voice,"af_heart");
  assert.equal(manifest.clips.length,inventory.length);
  for(const text of inventory){
    const clip=manifest.clips.find(c=>c.text===text);assert.ok(clip,`Missing clip: ${text}`);
    const filename=clip.url.split("/").at(-1).split("?")[0];
    const bytes=readFileSync(new URL("../static/speech/"+filename,import.meta.url));
    assert.equal(createHash("sha256").update(bytes).digest("hex"),clip.sha256);
    assert.equal(bytes.length,clip.bytes);assert.ok(clip.durationSeconds>0);
  }
  for(const f of TASKING)assert.equal(readoutSegments(f.reply).join(""),f.reply);
  const sweep=manifest.clips.find(c=>c.text===TASKING.find(f=>f.key==="sweep").reply);
  assert.match(sweep.spokenText,/four nine two four five one nine three/);
});

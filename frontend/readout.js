/* BROWSER-003: exact text segmentation shared by authoring and playback. */
import {playbackChunks,fixtureReply} from "./core.js";
import {TASKING} from "./tasking.js";
export const SOUND_CHECK="Sound check. You should hear this clearly.";
export function readoutSegments(text){
  return String(text).match(/[^\n]+(?:\n+|$)/g)?.flatMap(p=>playbackChunks(p,360))||[];
}
export function readoutInventory(protocol){
  const replies=[SOUND_CHECK,...TASKING.map(f=>f.reply),fixtureReply(protocol,"unsupported"),fixtureReply(protocol,"Show status for UAV 999.")];
  for(const practice of [false,true]){
    const fleet=practice?[protocol.practiceAircraft]:protocol.aircraft;
    for(const intent of ["status","battery","arming","position"]){
      replies.push(fixtureReply(protocol,"Show "+intent+".",practice));
      for(const a of fleet)replies.push(fixtureReply(protocol,`Show ${intent} for UAV ${a.id}.`,practice));
    }
  }
  // Whitespace is retained in the segment identity even though it is inaudible.
  return [...new Set(replies.flatMap(readoutSegments))];
}

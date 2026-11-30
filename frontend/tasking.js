/* BROWSER-002/004: finite fictional tasking fixtures, never vehicle commands. */
export const TASKING = Object.freeze([
  {key:"practice",intent:"hold",id:"49175173",text:"Hold position IVO grid 4917 5173.",
    reply:"Hold request received for training grid 4917 5173. Execution is not confirmed; task reporting is unavailable.",x:390,y:540,kind:"point",label:"Requested hold · 4917 5173"},
  {key:"sweep",intent:"sweep",id:"49245193",text:"Conduct an area sweep IVO grid 4924 5193.",
    reply:"Area sweep request received for training grid 4924 5193. Subswarm 2 is the requested group. Execution is not confirmed; task reporting is unavailable.",x:460,y:340,kind:"area",label:"Requested sweep · 4924 5193"},
  {key:"east",intent:"sweep",id:"49325201",text:"Conduct an area sweep IVO grid 4932 5201.",
    reply:"Area sweep request received for training grid 4932 5201. Subswarm 2 is the requested group. Execution is not confirmed; task reporting is unavailable.",x:540,y:260,kind:"area",label:"Requested sweep · 4932 5201"},
  {key:"wrong-grid",intent:"sweep",id:"49245183",text:"Conduct an area sweep IVO grid 4924 5183.",
    reply:"Area sweep request received for training grid 4924 5183. Subswarm 2 is the requested group. Execution is not confirmed; task reporting is unavailable.",x:460,y:440,kind:"area",label:"Requested sweep · 4924 5183"},
  {key:"hold",intent:"hold",id:"49085180",text:"Hold position IVO grid 4908 5180.",
    reply:"Hold request received for training grid 4908 5180. Execution is not confirmed; task reporting is unavailable.",x:300,y:470,kind:"point",label:"Requested hold · 4908 5180"},
  {key:"return",intent:"return",id:"user",text:"Return to my location.",
    reply:"Return request received for your training location at grid 4917 5173. Execution is not confirmed; task reporting is unavailable.",x:390,y:540,kind:"point",label:"Requested return · User"},
  {key:"restriction",intent:"restriction",id:"dodo",text:"Establish a temporary restricted flying area within 500 feet of LZ Dodo.",
    reply:"Temporary restriction request received for a 500-foot radius around LZ Dodo. Activation is not confirmed; task reporting is unavailable. The map shows the requested boundary only.",x:620,y:470,kind:"restriction",label:"Requested restriction · 500 ft"}
]);

// Digit-by-digit grids and IVO's spoken expansion are the same fixture, while
// the original operator transcript is preserved verbatim in conversation.
export function taskingKey(text){
  const digits={zero:"0",oh:"0",one:"1",two:"2",three:"3",four:"4",five:"5",six:"6",seven:"7",eight:"8",nine:"9"};
  return String(text).toLowerCase().replace(/\bi\s*v\s*o\b/g,"in vicinity of")
    .replace(/\bin the vicinity of\b/g,"in vicinity of")
    .replace(/\blanding zone\b|\bl\s*z\b/g,"lz").replace(/\bfive hundred\b/g,"500")
    .replace(/\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g,m=>digits[m])
    .replace(/[^a-z0-9\s]/g," ").replace(/(?<=\d)\s+(?=\d)/g,"")
    .replace(/\s+/g," ").trim();
}
export function taskingFixture(text){
  const key=taskingKey(text);
  return TASKING.find(f=>taskingKey(f.text)===key)||null;
}
export function requestedOverlays(chat){
  const lastByKind=new Map();
  for(const m of chat){
    const f=m.status==="answered"&&!m.example?taskingFixture(m.text):null;
    if(f)lastByKind.set(f.kind,f);
  }
  return [...lastByKind.values()];
}

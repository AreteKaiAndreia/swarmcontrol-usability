import {StudyEngine,initialState,clone,reportObject,reportText,reportCSV,csvCell} from "./core.js";
import {BrowserVoice} from "./voice.js";
import {header,welcome,studyPanel,application,modal,results,clock} from "./ui.js";

const STORAGE="swarmcontrol-usability-v1.1";
const PHASES=["welcome","briefing","practice","exercise","rating","debrief","results","explore"];
export default function mount(component){
  const root=component.parentElement.querySelector("#swarm-study");
  if(root.dataset.mounted)return;
  root.dataset.mounted="true";
  const protocol=component.data.protocol,models=component.data.models;
  const ui={modal:null,modalError:"",message:"",resume:null,corrupt:null,previousCheckpoint:null};
  let stored=null;
  try {
    ui.previousCheckpoint=localStorage.getItem("swarmcontrol-usability-v1");
    const raw=localStorage.getItem(STORAGE);
    if(raw){
      const parsed=JSON.parse(raw);
      if(parsed.schema!==1||parsed.version!==protocol.version||!PHASES.includes(parsed.phase)||
         !Array.isArray(parsed.results)||!Array.isArray(parsed.events)||!parsed.app||
         !Array.isArray(parsed.app.chat)||!Array.isArray(parsed.app.prompts)||typeof parsed.id!=="string")throw Error("Incompatible checkpoint.");
      stored=parsed;
    }
  }catch{try{ui.corrupt=localStorage.getItem(STORAGE)||"Browser storage is unavailable.";}catch{ui.corrupt="Browser storage is unavailable."}}
  let engine=new StudyEngine(protocol,stored);
  if(stored&&stored.phase!=="results"&&stored.phase!=="welcome"){
    ui.resume={phase:stored.phase,savedAt:stored.savedAt};
    engine.state.phase="welcome";
  }
  let persistTimer=null,disposed=false,lastKeyLog=0,lastPage="",drag=null,held=null,heldFired=false;
  const voice=new BrowserVoice({
    models,speech:component.data.speech,event:(type,details)=>{engine.log(type,details);save();},
    submit:(text,metadata)=>{try{engine.submit(text,"speech",metadata);save();render();}catch(error){engine.technical(error.message);show(error.message);}},
    draft:text=>{
      if(ui.modal?.kind==="prompt-editor")ui.modal.editor.text=(ui.modal.editor.text+" "+text).trim();
      else engine.app.draft=(engine.app.draft+" "+text).trim();
      engine.log("draft_dictated");save();render();
    },
    change:()=>{if(!disposed)render();},
    technical:reason=>{engine.technical(reason);save();}
  });
  function save(){
    if(ui.corrupt||disposed)return;
    try{
      const snapshot=engine.snapshot();
      if(ui.resume){snapshot.phase=ui.resume.phase;snapshot.savedAt=ui.resume.savedAt;}
      if(ui.modal?.kind==="prompt-editor")snapshot.editorDraft=clone(ui.modal.editor);
      else if(!engine.state.editorDraft)delete snapshot.editorDraft;
      localStorage.setItem(STORAGE,JSON.stringify(snapshot));
      engine.state.storageWarning=false;
    }catch{engine.state.storageWarning=true;}
  }
  function queueSave(){clearTimeout(persistTimer);persistTimer=setTimeout(save,250);}
  function show(text){ui.message=text;render();}
  function open(kind,values={}){
    ui.modal={kind,...values};ui.modalError="";ui.message="";render();
  }
  function close(){ui.modal=null;ui.modalError="";render();}
  function render(){
    if(disposed)return;
    const focused=root.activeElement||root.getRootNode().activeElement;
    const name=focused?.getAttribute?.("name");
    const selection=name&&typeof focused.selectionStart==="number"?[focused.selectionStart,focused.selectionEnd]:null;
    const scrolls=Object.fromEntries([".app-scroll",".study-scroll",".modal-scroll"].map(s=>[s,root.querySelector(s)?.scrollTop||0]));
    const oldChat=root.querySelector(".app-scroll");
    const follow=oldChat&&oldChat.scrollHeight-oldChat.scrollTop-oldChat.clientHeight<60;
    const state=engine.state;
    let content=header(state,voice);
    if(state.phase==="welcome")content+=welcome(state,ui,voice,models);
    else if(state.phase==="results")content+=results(engine,ui);
    else if(state.phase==="explore")content+='<div class="explore-bar"><span>Unscored exploration · your completed report is frozen</span><button class="btn" data-action="back-results">Back to results</button></div><div class="explore-shell">'+application(engine,ui,voice)+"</div>";
    else content+='<main class="workspace">'+studyPanel(engine,ui,voice)+application(engine,ui,voice)+"</main>";
    content+=modal(engine,ui,voice,models);
    if(state.storageWarning)content+='<div class="storage-warning" role="alert">Browser progress could not be saved. Keep this tab open and download your report before leaving.</div>';
    root.innerHTML=content;
    const page=engine.app.workspace+"/"+engine.app.page;
    for(const [selector,top]of Object.entries(scrolls)){
      const node=root.querySelector(selector);
      if(node)node.scrollTop=selector===".app-scroll"&&page!==lastPage?0:top;
    }
    if(follow&&page===lastPage&&engine.app.workspace==="Task"){
      const node=root.querySelector(".app-scroll");if(node)node.scrollTop=node.scrollHeight;
    }
    lastPage=page;
    if(name){
      const node=[...root.querySelectorAll("[name]")].find(x=>x.name===name);
      if(node){node.focus({preventScroll:true});if(selection&&node.setSelectionRange)try{node.setSelectionRange(...selection);}catch{}}
    }else if(ui.modal)root.querySelector(".modal [autofocus]")?.focus({preventScroll:true});
    timers();
  }
  function timers(){
    const state=engine.state;
    const taskTimer=root.querySelector("[data-task-timer]");
    if(taskTimer&&engine.active)taskTimer.textContent=clock(engine.task.seconds*1000-(engine.now-state.taskStarted));
    const phaseTimer=root.querySelector("[data-phase-timer]");
    if(phaseTimer)phaseTimer.textContent=clock(180000-(engine.now-state.phaseStarted));
    root.querySelectorAll("[data-level]").forEach(node=>node.style.width=Math.min(100,voice.level*800)+"%");
  }
  function endTask(kind){
    engine.finishTask(kind);
    voice.stop("exercise_finished");
    ui.modal=null;ui.message="";save();render();
  }
  function expectedAnswersPresent(){
    const f=engine.state.forms,id=engine.task.id;
    const required=id===2?["51","52","53"].flatMap(n=>["grid","battery","armed","position","status"].map(k=>"a"+n+"_"+k)):
      id===3?["accepted","reply","review"]:id===5?["heardGrid","heardGroup","heardExecution","confidence0","confidence1","confidence2","looked"]:
      id===7?["microphone"]:[];
    return required.every(k=>String(f[k]??"").trim().length>0);
  }
  async function action(name,node){
    ui.message="";ui.modalError="";
    const id=node?.dataset.id;
    try{
      switch(name){
        case "begin":{
          if(ui.corrupt){show("Download or clear the unreadable checkpoint before starting.");return;}
          const p=engine.state.profile;
          if(!p.consent||!p.audioConfirmed||!p.droneExperience||!p.takExperience||!p.voiceExperience||!p.audioRoute){
            show("Complete the setup fields and the two checkboxes before starting.");return;
          }
          await voice.stop("briefing");engine.begin({...p,browser:navigator.userAgent,voiceModelLoaded:voice.loadedId,screen:{width:innerWidth,height:innerHeight},isChrome:/Chrome\//.test(navigator.userAgent)});
          break;
        }
        case "resume":{
          const resume=ui.resume;if(!resume)return;
          const gap=Math.max(0,Date.now()-resume.savedAt);
          engine.state.phase=resume.phase;engine.state.phaseStarted+=gap;
          if(engine.active){
            engine.state.taskStarted+=gap;
            engine.technical("Session resumed after a page reload; timing is excluded from target assessment.");
          }
          for(const m of engine.app.chat)if(["sending","accepted"].includes(m.status)){
            m.status="uncertain";m.error="Page reloaded. Outcome uncertain; this message was not automatically resent.";
          }
          ui.resume=null;engine.log("checkpoint_resumed",{awayMs:gap});
          break;
        }
        case "inspect-requests":open("requests");return;
        case "inspect-request":engine.log("request_inspected",{key:node.dataset.id});open("request",{fixture:node.dataset.id});return;
        case "sound-check":await voice.soundCheck();break;
        case "mic-check":await voice.microphoneCheck();break;
        case "preload-model":case "load-model":await voice.load(engine.app.model);break;
        case "practice":await voice.stop("practice");engine.practice();break;
        case "start-exercises":await voice.stop("scored_start");engine.startExercises();ui.modal=null;break;
        case "finish-task":
          if(!expectedAnswersPresent()){show("Complete the answer fields, or choose Give up to record a partial attempt.");return;}
          endTask("submitted");return;
        case "give-up":endTask("give_up");return;
        case "help":engine.help();break;
        case "rate":engine.rate(node.dataset.value);break;
        case "complete":await voice.stop("study_complete");engine.finish(engine.state.debrief);break;
        case "exit":open("exit");return;
        case "confirm-exit":if(engine.active)engine.finishTask("give_up");await voice.stop("early_exit");engine.finish(engine.state.debrief,true);ui.modal=null;break;
        case "workspace":
          if(voice.mode&&voice.mode!=="speak")await voice.stop("workspace_changed");
          engine.navigate(node.dataset.name);break;
        case "swarm":engine.selectGroup();engine.navigate("Monitor","swarm");break;
        case "subswarm":engine.selectGroup(id);engine.app.subswarm=id;engine.navigate("Monitor","subswarm");break;
        case "expand":
          engine.app.expanded=engine.app.expanded.includes(id)?engine.app.expanded.filter(n=>n!==id):[...engine.app.expanded,id];
          engine.log("roster_toggled",{subswarm:id});break;
        case "parent":
          engine.navigate("Monitor",engine.app.page==="drone"?"subswarm":"swarm");
          if(engine.app.page==="subswarm")engine.app.subswarm=aircraft()?.subswarm||"2";
          break;
        case "drone":engine.select(id,true);ui.modal=null;break;
        case "map-drone":engine.select(id);break;
        case "map-status":engine.select(engine.app.selected,true);break;
        case "map-swarm":engine.selectGroup();engine.navigate("Monitor","swarm");break;
        case "map-subswarm":engine.app.subswarm=aircraft()?.subswarm;engine.selectGroup(engine.app.subswarm);engine.navigate("Monitor","subswarm");break;
        case "map-chat":engine.navigate("Task");break;
        case "deselect":engine.app.selected=null;engine.app.selectionIds=[];engine.log("selection_cleared");break;
        case "zoom-in":engine.app.camera.zoom=Math.min(4,engine.app.camera.zoom*1.25);engine.log("map_zoomed");break;
        case "zoom-out":engine.app.camera.zoom=Math.max(0.5,engine.app.camera.zoom/1.25);engine.log("map_zoomed");break;
        case "focus":engine.app.camera={x:0,y:0,zoom:1};engine.log("map_focused");break;
        case "connection":case "speech":case "layers":case "inspect":case "feature":case "source":case "demo":case "new-session":open(name);return;
        case "toggle-connection":
          await voice.stop("connection_changed");
          engine.connection(engine.app.connection==="connected"?"offline":"connected");ui.modal=null;break;
        case "confirm-new-session":await voice.stop("app_session_reset");engine.resetApp();ui.modal=null;break;
        case "compose":await voice.stop("composer_opened");open("compose");return;
        case "cancel-compose":await voice.stop("composer_cancelled");engine.app.draft="";ui.modal=null;break;
        case "review-send":
          if(voice.mode==="draft"){voice.requestFinal();ui.modalError="Wait for dictation to finish, then review Send.";render();return;}
          if(!engine.app.draft.trim())throw Error("Enter a message.");
          if(engine.app.connection!=="connected")throw Error("Connect study chat in Prepare before sending.");
          await voice.stop("confirmation");
          open("confirm-send",{text:engine.app.draft,generation:engine.app.generation});return;
        case "confirm-send":{
          const m=ui.modal;
          if(!m||m.kind!=="confirm-send")return;
          if(m.generation!==engine.app.generation||engine.app.connection!=="connected")throw Error("The connection changed. Review the message again.");
          if(m.prompt&&engine.app.prompts.find(p=>p.id===m.prompt.id)?.revision!==m.prompt.revision)throw Error("The saved prompt changed. Reopen it before sending.");
          ui.modal=null;
          engine.submit(m.text,m.prompt?"saved":"typed",{id:m.messageId});
          if(!m.prompt)engine.app.draft="";
          break;
        }
        case "edit-confirm":open("compose");return;
        case "cancel-confirm":if(!ui.modal.prompt)engine.app.draft="";ui.modal=null;break;
        case "conversation":open("conversation");return;
        case "retry":engine.retry(id);break;
        case "library":await voice.stop("library_opened");open("library");return;
        case "add-prompt":open("prompt-editor",{editor:engine.state.editorDraft||{id:null,title:"",text:"",originalTitle:"",originalText:""}});return;
        case "edit-prompt":{
          const p=engine.app.prompts.find(p=>p.id===id);
          open("prompt-editor",{editor:{...clone(p),originalTitle:p.title,originalText:p.text}});return;
        }
        case "save-prompt":{
          await voice.stop("prompt_saved");const p=ui.modal.editor;
          engine.savePrompt(p.id,p.title,p.text);delete engine.state.editorDraft;
          open("library");save();return;
        }
        case "cancel-editor":{
          await voice.stop("editor_cancelled");const editor=ui.modal.editor;
          if(editor.title!==editor.originalTitle||editor.text!==editor.originalText)open("discard-editor",{editor});
          else {delete engine.state.editorDraft;open("library");}
          return;
        }
        case "keep-editor":open("prompt-editor",{editor:ui.modal.editor});return;
        case "discard-editor":delete engine.state.editorDraft;open("library");break;
        case "view-prompt":{
          const p=engine.app.prompts.find(p=>p.id===id);
          engine.log("prompt_viewed",{promptId:p.id,title:p.title,text:p.text});
          if(!p.text.trim()){open("prompt-editor",{editor:{...clone(p),originalTitle:p.title,originalText:p.text}});ui.modalError="This prompt has no text. Add text before sending.";render();return;}
          open("confirm-send",{prompt:clone(p),text:p.text,generation:engine.app.generation});save();return;
        }
        case "delete-prompt":open("delete-prompt",{prompt:clone(engine.app.prompts.find(p=>p.id===id))});return;
        case "confirm-delete":engine.deletePrompt(ui.modal.prompt.id);open("library");break;
        case "prompt-up":case "prompt-down":engine.reorderPrompt(id,name==="prompt-up"?-1:1);break;
        case "dictate":case "dictate-editor":
          if(voice.enabled)await voice.stop("manual");
          else await voice.start("draft",engine.app.model);
          break;
        case "wake-draft":engine.app.workspace="Task";ui.modal={kind:"compose"};await voice.start("wake-draft",engine.app.model);break;
        case "voice-enable":
          if(engine.app.connection!=="connected")throw Error("Connect study chat before enabling Speak-only mode.");
          ui.modal=null;render();await voice.start("speak",engine.app.model);break;
        case "voice-stop":await voice.stop("manual");break;
        case "report-error":engine.markError(id);ui.modalError="Recognition error recorded. Use a new spoken or typed query to obtain the intended information.";break;
        case "close-modal":await voice.stop(voice.mode==="speak"?"manual":"popup_closed");ui.modal=null;break;
        case "copy-report":
          try{await navigator.clipboard.writeText(reportText(currentReport()));ui.message="Report copied. Share it with your researcher using the agreed method.";}
          catch{ui.message="Clipboard access was unavailable. Download CSV/JSON or print the report instead.";}
          break;
        case "download-csv":download("swarmcontrol-"+engine.state.id+".csv",reportCSV(currentReport()),"text/csv;charset=utf-8");break;
        case "download-json":download("swarmcontrol-"+engine.state.id+".json",JSON.stringify(currentReport(),null,2),"application/json");break;
        case "download-aggregate":{
          const headings=["session_id",...Array.from({length:9},(_,i)=>"aspect_"+(i+1)+"_outcome"),"notes"];
          download("swarmcontrol-manual-recording-sheet.csv",headings.map(csvCell).join(",")+"\r\n"+Array.from({length:100},()=>Array(11).fill('""').join(",")).join("\r\n"),"text/csv;charset=utf-8");break;
        }
        case "print-report":window.print();break;
        case "clear-study":open("clear-study");return;
        case "download-previous":download("swarmcontrol-previous-study.json",ui.previousCheckpoint,"application/json");break;
        case "download-checkpoint":download("swarmcontrol-unreadable-checkpoint.txt",ui.corrupt,"text/plain");break;
        case "confirm-clear":
          await voice.stop("data_cleared");voice.releaseModel();
          localStorage.removeItem(STORAGE);ui.corrupt=null;ui.resume=null;ui.modal=null;
          engine=new StudyEngine(protocol);break;
        case "explore":
          engine.state.frozenReport=reportObject(engine.state,protocol);engine.phase("explore");break;
        case "back-results":await voice.stop("back_to_report");engine.state.phase="results";break;
        default:return;
      }
    }catch(error){
      if(ui.modal)ui.modalError=error.message||"That action could not be completed.";
      else ui.message=error.message||"That action could not be completed.";
    }
    save();render();
  }
  function aircraft(){return (engine.state.phase==="practice"?[protocol.practiceAircraft]:protocol.aircraft).find(a=>a.id===engine.app.selected);}
  function currentReport(){return engine.state.frozenReport||reportObject(engine.state,protocol);}
  function download(filename,content,type){
    const url=URL.createObjectURL(new Blob([content],{type}));
    const anchor=document.createElement("a");anchor.href=url;anchor.download=filename;anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  root.addEventListener("input",event=>{
    const node=event.target,group=node.closest("[data-form]")?.dataset.form;
    const value=node.type==="checkbox"?node.checked:node.value;
    if(group==="profile")engine.state.profile[node.name]=value;
    else if(group==="answers")engine.state.forms[node.name]=value;
    else if(group==="debrief")engine.state.debrief[node.name]=value;
    else if(group==="editor"&&ui.modal?.editor){ui.modal.editor[node.name]=value;engine.state.editorDraft=clone(ui.modal.editor);}
    else if(node.name==="chatDraft")engine.app.draft=value;
    queueSave();
  });
  root.addEventListener("change",event=>{
    const node=event.target,group=node.closest("[data-form]")?.dataset.form;
    if(group==="layers"){engine.app.layers[node.name]=node.checked;engine.log("layer_changed",{layer:node.name,visible:node.checked});save();render();}
    if(node.name==="model"){engine.app.model=node.value;voice.stop("model_change");engine.log("model_selected",{model:node.value});if(engine.active&&[5,7].includes(engine.task.id))engine.technical("Recognition model changed during a scored voice exercise.");save();}
  });
  root.addEventListener("click",event=>{
    if(drag?.moved){drag=null;return;}
    const node=event.target.closest("[data-action]");if(!node)return;
    event.preventDefault();
    if(node.closest("[data-app]"))engine.log("app_interaction",{kind:"click",control:node.dataset.action});
    if(heldFired){heldFired=false;return;}
    void action(node.dataset.action,node);
  });
  root.addEventListener("keydown",event=>{
    if(engine.active&&engine.task.id===5&&voice.enabled)engine.log("handsfree_interaction",{kind:"keyboard"});
    if(event.target.closest("[data-app]")&&Date.now()-lastKeyLog>500){
      engine.log("app_interaction",{kind:"keyboard"});lastKeyLog=Date.now();
    }
    const m=root.querySelector(".modal");
    if(event.key==="Tab"&&m){
      const nodes=[...m.querySelectorAll("button,input,select,textarea,summary")].filter(n=>!n.disabled);
      const first=nodes[0],last=nodes.at(-1),focus=root.getRootNode().activeElement;
      if(event.shiftKey&&focus===first){last?.focus();event.preventDefault();}
      else if(!event.shiftKey&&focus===last){first?.focus();event.preventDefault();}
    }
    if(event.key==="Escape"&&ui.modal){
      event.preventDefault();const kind=ui.modal.kind;
      void action(kind==="confirm-send"?(ui.modal.prompt?"cancel-confirm":"edit-confirm"):kind==="prompt-editor"?"cancel-editor":kind==="compose"?"cancel-compose":"close-modal");
    }
    if(event.target.matches(".training-map")){
      const c=engine.app.camera;
      if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","+","-"].includes(event.key)){
        event.preventDefault();
        if(event.key.startsWith("Arrow")){c.x+=event.key==="ArrowLeft"?30:event.key==="ArrowRight"?-30:0;c.y+=event.key==="ArrowUp"?30:event.key==="ArrowDown"?-30:0;engine.log("map_panned",{keyboard:true});save();render();}
        else void action(event.key==="+"?"zoom-in":"zoom-out");
      }
    }
    if((event.key==="Enter"||event.key===" ")&&event.target.matches("g[data-action]")){event.preventDefault();void action(event.target.dataset.action,event.target);}
  });
  root.addEventListener("pointerdown",event=>{
    if(engine.active&&engine.task.id===5&&voice.enabled)engine.log("handsfree_interaction",{kind:"pointer"});
    const mic=event.target.closest('[data-action="dictate"],[data-action="dictate-editor"]');
    if(mic&&!voice.enabled){
      held={x:event.clientX,y:event.clientY,timer:setTimeout(()=>{heldFired=true;void voice.start("draft",engine.app.model);},500)};
    }
    const svg=event.target.closest(".training-map");
    if(svg&&!event.target.closest("g[data-action]")){
      drag={startX:event.clientX,startY:event.clientY,x:engine.app.camera.x,y:engine.app.camera.y,moved:false,svg};
      svg.setPointerCapture(event.pointerId);
    }
  });
  root.addEventListener("pointermove",event=>{
    if(held&&Math.hypot(event.clientX-held.x,event.clientY-held.y)>12){clearTimeout(held.timer);held=null;if(heldFired)voice.stop("push_to_talk_cancelled");}
    if(!drag)return;
    const dx=event.clientX-drag.startX,dy=event.clientY-drag.startY;
    if(Math.hypot(dx,dy)>5)drag.moved=true;
    if(drag.moved){
      const ratio=800/drag.svg.getBoundingClientRect().width;
      engine.app.camera.x=drag.x+dx*ratio;engine.app.camera.y=drag.y+dy*ratio;
      const c=engine.app.camera;
      drag.svg.querySelector("g[transform]")?.setAttribute("transform","translate("+c.x+","+c.y+") translate(400,325) scale("+c.zoom+") translate(-400,-325)");
    }
  });
  root.addEventListener("pointerup",()=>{
    if(held){clearTimeout(held.timer);held=null;if(heldFired){if(voice.capture)voice.requestFinal();else voice.stop("push_to_talk_released_before_ready");}}
    if(drag?.moved){engine.log("map_panned");save();setTimeout(()=>{drag=null;render();},0);}else drag=null;
  });
  root.addEventListener("wheel",event=>{
    if(engine.active&&engine.task.id===5&&voice.enabled)engine.log("handsfree_interaction",{kind:"wheel"});
    if(!event.target.closest(".training-map"))return;
    event.preventDefault();
    engine.app.camera.zoom=Math.max(0.5,Math.min(4,engine.app.camera.zoom*(event.deltaY<0?1.1:1/1.1)));
    engine.log("map_zoomed");save();render();
  },{passive:false});
  let draggedPrompt=null;
  root.addEventListener("dragstart",event=>{
    const node=event.target.closest("[data-prompt-id]");if(node){draggedPrompt=node.dataset.promptId;event.dataTransfer.setData("text/plain",draggedPrompt);}
  });
  root.addEventListener("dragover",event=>{if(event.target.closest("[data-prompt-id]"))event.preventDefault();});
  root.addEventListener("drop",event=>{
    const target=event.target.closest("[data-prompt-id]");if(!target||!draggedPrompt)return;event.preventDefault();
    const from=engine.app.prompts.findIndex(p=>p.id===draggedPrompt),to=engine.app.prompts.findIndex(p=>p.id===target.dataset.promptId);
    engine.reorderPrompt(draggedPrompt,to-from);draggedPrompt=null;save();render();
  });
  const interval=setInterval(()=>{
    if(disposed||ui.resume)return;
    const oldPhase=engine.state.phase;
    const changed=engine.tick();
    for(const reply of engine.newReplies)voice.enqueue(reply);
    if(oldPhase==="exercise"&&engine.state.phase!=="exercise"){voice.stop("exercise_timeout");ui.modal=null;}
    if(changed){save();render();}
    timers();
  },100);
  const visibility=()=>{if(document.hidden){engine.log("tab_hidden");if(engine.active)engine.technical("Browser tab hidden during exercise.");voice.stop("tab_hidden");save();}};
  document.addEventListener("visibilitychange",visibility);
  const beforeUnload=()=>{save();voice.stop("page_closed");};
  window.addEventListener("pagehide",beforeUnload);
  render();
  return ()=>{save();disposed=true;clearInterval(interval);clearTimeout(persistTimer);voice.dispose();
    document.removeEventListener("visibilitychange",visibility);window.removeEventListener("pagehide",beforeUnload);};
}

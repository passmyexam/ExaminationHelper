// The production planner owns validation, task dependencies and the response format.
// Only its validated results enter the checkpoint. One worker processes requests in order.
function progress(){
  const paused=phase==="paused";
  return `<section class="panel progress">
    <h1>${paused?"Analysis paused":"Preparing your resources"}</h1>
    <p class="muted">Qwen3.5-2B · ${plural(plan.chunks.length,"source block")}</p>
    <div class="pair"><span>Overall progress</span><span id="percent"></span></div>
    <progress id="meter" aria-label="Overall progress" value="0" max="${plan.tasks.length}"></progress>
    <div class="run-state"><strong id="state" aria-live="polite"></strong>
      <p id="detail" class="muted break"></p><p id="totals" class="muted"></p></div>
    ${paused?`<p class="warning break" id="pauseText">${h(job.error)}</p>`:""}
    <div class="row wrap tools">${paused?
      button("resume","Resume","btn main")+button("finish","View partial results","btn border")+button("revise","Edit plan","btn text"):
      button("pause","Pause","btn border")}
    ${button("download",icon("download")+"Download JSON","btn text")}</div>
    <ul class="tasks">${plan.chunks.map(c=>`<li class="row" data-task="${c.role==="material"?"A":"S"}${c.id}">
      <span>${icon("file")}</span><span class="grow cut" title="${h(chunkName(c))}">${h(chunkName(c))}</span>
      <span class="muted">Waiting</span></li>`).join("")}</ul>
    <p class="muted row">${icon("shield-check")}Keep this tab open. Refreshing discards unsaved progress.</p></section>`;
}
function updateProgress(){
  if(view!=="prepare")return;
  const {completed,current}=job,total=plan.tasks.length;
  $("#percent").textContent=Math.floor(100*completed.size/total)+"%";
  $("#meter").value=completed.size;
  $("#totals").textContent=completed.size+" / "+total+" tasks completed";
  $("#state").textContent=current?roleLabels[current.role]+" · "+current.task:"Preparing your study plan";
  for(const item of $$(".tasks li")){
    const id=item.dataset.task;
    const state=completed.has(id)?"Complete":current?.task===id?phase==="paused"?"Paused":"In progress":"Waiting";
    if(item.dataset.state===state)continue;
    item.dataset.state=state;
    item.firstElementChild.innerHTML=icon(state==="Complete"?"check":state==="In progress"?"sparkle":"file");
    item.lastElementChild.textContent=state;
  }
}
function startRequest(worker,request,signal){
  signal.throwIfAborted();
  job.current=request;
  updateProgress();
  const detail=$("#detail");
  detail.textContent=request.source?.name||"";
  return new Promise((resolve,reject)=>{
    function finish(error,answer){
      worker.onmessage=worker.onerror=worker.onmessageerror=null;
      signal.removeEventListener("abort",cancel);
      if(error)reject(error);else resolve(answer);
    }
    const cancel=()=>finish(signal.reason);
    signal.addEventListener("abort",cancel,{once:true});
    worker.onerror=()=>finish(Error("Could not start the model. Check WebGPU, memory and the connection."));
    worker.onmessageerror=()=>finish(Error("The inference worker sent an unreadable response."));
    worker.onmessage=({data})=>{
      if(data.retry){detail.textContent=data.retry;return}
      if("progress" in data){detail.textContent=data.progress>=100?"Running on this device":"Loading Qwen3.5-2B · "+data.progress+"%";return}
      finish(data.error?Error(data.error):null,data.answer);
    };
    try{worker.postMessage(request)}catch(error){finish(error)}
  });
}
async function launch(){
  if(busy||view!=="plan")return;
  if(!plan.instruction.trim()){showError(Error("Enter study instructions or restore the default."));return}
  if(!gpu)await probe();
  if(!gpu){showDevice();return}
  if(busy||view!=="plan"||dialog.open)return;
  storeEdit();
  plan=buildSelection();
  job={completed:new Map(),current:null};
  await execute();
}
async function execute(){
  if(!job||phase==="running")return;
  busy=true;phase="running";job.current=null;
  const controller=new AbortController(),signal=controller.signal;
  job.controller=controller;
  const completed=job.completed;
  go("prepare");updateProgress();
  let worker,queue=Promise.resolve(),response;
  try{
    worker=new Worker("./inference.mjs?v=40",{type:"module"});
    const adapter={generate(request){
      return queue=queue.then(()=>startRequest(worker,request,signal));
    }};
    response=await Planner.run(plan,adapter,{signal,completed,onProgress:updateProgress});
    signal.throwIfAborted();
  }catch(error){
    const msg=signal.aborted?"Paused at your request.":String(error.message||error);
    controller.abort();
    job.error=msg+" "+plural(completed.size,"completed task")+" retained in this tab. Resume here, or save a JSON copy before leaving.";
    phase="paused";render(true);updateProgress();
    return;
  }finally{
    worker?.terminate();
    job.controller=null;
  }
  finishRun(response);
}
function partialReview(){
  const done=job.completed;
  return {
    scope:done.get("G"),
    notes:plan.units.flatMap(u=>u.sources.filter(id=>done.has("A"+id)).map(source=>({...done.get("A"+source).note,source}))),
    chapters:plan.units.map(u=>({...u,questions:done.get(u.id)?.questions||[]})),
    final:done.get("T")?.questions||[]
  };
}
function sourceLabels(){
  return plan.chunks.map(c=>c.id+" · "+c.name+" · "+span(c));
}
function currentReview(answer){
  const selected=plan.units.flatMap(u=>u.sources);
  return {
    ...(answer||partialReview()),sources:sourceLabels(),
    status:answer?"completed":"partial",exam:true,
    selectedMaterialBlocks:selected.length,totalMaterialBlocks:materials().length,
    omitted:files.filter(f=>f.missing).map(f=>({name:f.name,missing:f.missing})),
    review:[],gaps:answer?[]:["Analysis stopped before all tasks finished."],
    topic:plan.goal
  };
}
function finishRun(answer){
  report=currentReview(answer);
  job=null;busy=false;phase="done";go("overview");
}

// Reports are data only. Imported material never configures or runs the worker.
function saveJSON(value,name){
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"}));
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),15000);
}
function exportPlan(){
  if(!plan?.instruction.trim())throw Error("Enter study instructions or restore the default.");
  storeEdit();plan=buildSelection();
  saveJSON(plan,"AI4Examination-plan.json");
  say("This plan contains extracted course text. Keep it private.");
}
function download(){
  const r=report||currentReview();
  const units=r.sources.map(label=>{
    const c=bySource(sourceId(label));
    return {id:c.id,fileIndex:c.fileIndex,from:c.parts[0].label,to:c.parts.at(-1).label};
  });
  saveJSON({...r,labView:{title,answers,units,files:files.map(f=>({name:f.name,role:f.role}))}},"AI4Examination-review.json");
}
function saveReview(){
  const {sources,notes,chapters,final,scope}=report;
  const summary=Array.isArray(scope)?{text:scope.map(x=>x.text).join("\n"),citations:scope.map(x=>x.source)}:scope;
  Vault.save("review",{sources,notes,chapters,final,scope:summary});
}
function decode(raw){
  const bad=()=>{throw Error("Choose an AI4Examination review or a PassMyExam Lab 1.0 / 1.0.1 JSON report with valid sources.")};
  const arr=(v,max=10000)=>{if(!Array.isArray(v)||v.length>max)bad();return v};
  const str=v=>{if(typeof v!=="string")bad();return v};
  if(!raw||typeof raw!=="object"||raw.version&&!["PME Lab 1.0","PME Lab 1.0.1"].includes(raw.version))bad();
  const meta=raw.labView||{},records=[],blocks=[],ids=new Set(),courseIds=new Set();
  const entries=arr(raw.sources);
  if(!entries.length)bad();
  for(const group of arr(raw.chapters)){
    if(!/^U\d+$/.test(str(group.id))||!arr(group.sources).length)bad();
    for(const id of group.sources)courseIds.add(str(id));
  }
  const known=meta.files&&meta.units;
  if(known){
    for(const f of arr(meta.files,40))records.push({name:str(f.name),role:f.role==="syllabus"?"syllabus":"material",imported:true});
    if(arr(meta.units).length!==entries.length)bad();
  }
  for(const [i,label] of entries.entries()){
    const fields=str(label).split(" · "),id=fields.shift();
    if(!/^C[1-9]\d*$/.test(id)||ids.has(id))bad();
    ids.add(id);
    const labels=(fields.pop()||"").split(/ 至 | – /),name=fields.join(" · ");
    if(!name||!labels[0])bad();
    let record,fi;
    if(known){
      record=meta.units[i];fi=record.fileIndex;
      if(!Number.isInteger(fi)||!records[fi]||records[fi].name!==name||record.id!==id)bad();
    }else{
      const role=courseIds.has(id)?"material":"syllabus";
      fi=records.findIndex(f=>f.name===name&&f.role===role);
      if(fi<0)fi=records.push({name,role,imported:true})-1;
    }
    const from=str(record?.from||labels[0]),to=str(record?.to||labels.at(-1));
    blocks.push({fileIndex:fi,id,name,role:records[fi].role,parts:[{label:from},{label:to}]});
  }
  for(const id of courseIds)if(!ids.has(id))bad();
  function question(q){
    if(!courseIds.has(q.source))bad();
    str(q.question);str(q.answer);
    if(q.flags)arr(q.flags,100).forEach(str);
  }
  for(const n of arr(raw.notes)){
    question(n);str(n.concept);
    for(const field of ["example","solution","variant","variantAnswer"])if(n[field]!=null)str(n[field]);
  }
  for(const group of raw.chapters)arr(group.questions,100).forEach(question);
  arr(raw.final,100).forEach(question);
  for(const s of raw.scope?(Array.isArray(raw.scope)?raw.scope:[raw.scope]):[]){
    str(s.text);if(s.citations)arr(s.citations).forEach(str);
  }
  arr(raw.review||[],50000).forEach(x=>{str(x.id);str(x.reason)});
  arr(raw.gaps||[]).forEach(str);
  arr(raw.omitted||[]).forEach(x=>str(x.name));
  arr(raw.checks||[]).forEach(x=>{if(!x.verified||!x.extracted)bad()});
  const reply=Object.fromEntries(Object.entries(meta.answers||{}).filter(([k,v])=>/^(practice|exam|unit)-[a-zA-Z0-9-]+$/.test(k)&&typeof v==="string"));
  const normalized={...raw,exam:raw.exam!==false,review:raw.review||[],gaps:raw.gaps||[],
    status:raw.status||(raw.notes.length===courseIds.size&&raw.final.length?"completed":"partial"),
    selectedMaterialBlocks:courseIds.size,totalMaterialBlocks:Number(raw.totalMaterialBlocks)||courseIds.size};
  return {normalized,records,blocks,reply,name:typeof meta.title==="string"&&meta.title?meta.title:stripExt(records[0].name)+(records.length>1?" + "+(records.length-1):"")};
}
async function readReport(file){
  if(!file||busy)return;
  if(file.size>30*1024*1024)throw Error("Choose a JSON report up to 30 MB.");
  let raw;
  try{raw=JSON.parse(await file.text())}catch{throw Error("This file is not valid JSON.")}
  const data=decode(raw);
  if(busy)return;
  confirmReplace(()=>{
    clearSession();
    report=data.normalized;files=data.records;chunks=data.blocks;answers=data.reply;title=data.name;
    imported=true;phase="done";go("overview");
  });
}
let callback=null;
function confirmReplace(fn){
  if(!files.length&&!focusText.trim()&&!report){fn();return}
  callback=fn;
  show("Replace this workspace?",`<p class="muted">Your unsaved progress and answers will be cleared. Download your results first to keep a copy.</p>
    <div class="modal-actions">${button("dismiss","Cancel","btn border")}${report||job?button("download","Download JSON","btn border"):""}${button("confirmReplace","Continue","btn main")}</div>`);
}
function help(){
  show("Help & guide",`<div class="col">
    <p>Choose up to 20 files or add a folder. Review the extracted text before generating. Scanned or image-only pages need OCR.</p>
    <p>Each study unit contains up to 10 pages or 4,000 characters. A syllabus defines scope. Select at least one course file.</p>
    <p>Choose the whole course or a smaller range. Qwen3.5-2B creates explanations, worked examples, practice questions, chapter exams and a final exam from the selected material.</p>
    <p>Pause and resume in the same tab. Opening a JSON report displays saved results without running the model. Plan downloads include source text.</p>
    <p>Guests can study and download without signing in. Refreshing clears the session. Sign in before uploading to keep cloud archives. Save only material you have permission to share.</p></div>`);
}

function libraryView(){
  const back=button("backToSession",icon("arrow-left")+"Return to workspace","btn text back");
  const current=report?`<article class="panel session-card">
    <div class="tile">${icon("file")}</div><div class="grow"><h2 class="cut">${h(title)}</h2>
    <span class="muted">${plural(report.notes.length,"study card")} · Open in this tab</span></div>
    ${button("navigate","Open"+icon("arrow-up-right"),"btn border",'data-screen="overview"')}</article>`:"";
  return back+`<h1>My Library</h1>
    <p class="medium muted">Open a saved review or import a JSON report.</p>
    ${current}
    <section class="panel library-empty">
      <span class="tile">${icon("library")}</span><h2>Saved reviews</h2>
      <p class="muted">Sign in to view cloud archives. Guest sessions clear when you refresh.</p>
      <div class="row wrap">${button("account","Cloud archives","btn main")}${button("import",icon("folder-open")+"Open JSON","btn border")}</div>
    </section>`;
}

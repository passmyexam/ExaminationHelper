const fileMeta=f=>f.imported?"From saved results":(f.sizeLabel?f.sizeLabel+" · ":"")+plural(f.pages.length,["pdf","ppt","pptx"].includes(f.type)?"page":"section")+(f.missing?" · "+f.missing+" blank or image-only":"");
const roleName=f=>f.role==="material"?"Course material":"Syllabus";
function fileRow(f,i,mode){
  const planning=mode==="plan";
  const meta=planning?roleName(f)+" · "+fileMeta(f):fileMeta(f)+(mode==="result"?" · "+roleName(f):"");
  const content=`${planning?'<span class="tile">'+icon("file")+'</span>':icon("file")}<span class="file-copy"><strong class="cut" title="${h(f.name)}">${h(f.name)}</strong><span class="muted cut" title="${h(meta)}">${h(meta)}</span></span>`;
  if(mode!=="edit")return button("source",content+(planning?icon("chevron-right"):""),planning?"file-plan row":"file-open row file-row",dataId(i));
  return `<div class="file-row row">${button("source",content,"file-label grow row",dataId(i))}
    ${picker("role-"+i,"Material type for "+f.name,[["material","Course Material"],["syllabus","Syllabus"]],f.role,dataId(i))}
    ${square("remove","x","Remove "+f.name,dataId(i))}</div>`;
}
function fileList(mode){
  return `<div class="files">${mode==="edit"?`<div class="pair file-head"><span><strong>Uploaded files</strong><span class="muted">${files.length} / ${limit} files</span></span>${button("pick",icon("plus")+"Add files","btn text",disabled(files.length>=limit))}</div>`:""}
    ${files.map((f,i)=>fileRow(f,i,mode)).join("")}</div>`;
}
function compose(){
  const drop=button("pick",`<span class="tile inverse">${icon("upload")}</span><span class="grow"><strong class="medium">Upload course materials</strong><span class="muted">Drag and drop files here</span></span><span class="muted count">0 / ${limit} files</span>`,"drop");
  return `<fieldset id="inputArea" class="compose" ${disabled(busy)}>
    <div class="welcome"><h1>What are you studying?</h1><p class="muted">Create a study plan from your lecture slides, notes, or syllabus.</p></div>
    <section id="dropzone" aria-label="Course materials">${files.length?fileList("edit"):drop}
    <div class="pair hint muted"><span>PDF, PPT, PPTX, DOCX, TXT, MD · 40 MB per file</span>
      <span class="row">${"webkitdirectory" in $("#folderInput")?button("folder","Add folder","inline-link"):""}${button("paste","Paste text","inline-link")}</span></div>
    <p id="fileStatus" aria-live="polite" class="error break">${h(fileError||((files.length&&!materials().length)?"Add at least one course file. Syllabi are used for scope only.":""))}</p></section>
    <div class="focus"><label class="medium pair" for="goal">Study focus <span class="muted small">Optional</span></label>
    <span id="focusSlot"></span></div>
    <div class="row end launch">${!files.length?button("sample","Try sample materials","btn text"):`<span class="muted">${plural(materials().length,"study unit")}</span>`}
      ${button("preview","Preview study plan","btn main preview-btn",disabled(!materials().length))}</div></fieldset>
`;
}
async function attach(input){
  if(busy||view!=="home"||!input.length)return;
  const rel=f=>f.webkitRelativePath||f.name;
  const all=Array.from(input).filter(f=>/\.(pdf|pptx?|docx|txt|md)$/i.test(f.name)&&!/(^|\/)\./.test(rel(f))&&!f.name.startsWith("~$")).sort((a,b)=>rel(a).localeCompare(rel(b),"en",{numeric:true}));
  const warnings=[];
  if(all.length<input.length)warnings.push(`Skipped ${input.length-all.length} hidden or unsupported files.`);
  busy=true;$("#inputArea").disabled=true;header();
  const status=$("#fileStatus");status.className="muted break";
  try{
    for(const [i,file] of all.entries()){
      if(files.length>=limit){warnings.push("The 20-file limit has been reached.");break}

      if(files.some(x=>x.name===file.name)){warnings.push(file.name+" is already included. Rename duplicate files to add both.");continue}
      status.textContent=`Reading ${i+1} of ${all.length} · ${file.name}`;
      await new Promise(resolve=>setTimeout(resolve,0));
      try{
        const source=await Extract.read(file);
        if(files.reduce((n,f)=>n+f.size,0)+source.size>3000000)throw Error("The combined text limit is 3 million characters. Split the course into smaller groups.");
        const sizeLabel=file.size<1048576?(file.size/1024).toFixed(1)+" KB":(file.size/1048576).toFixed(1)+" MB";
        files.push({...source,sizeLabel});
      }catch(error){warnings.push(file.name+" · "+error.message)}
    }
    bindData();
  }finally{
    fileError=warnings.join("\n");busy=false;render();
    if(files.length)stage.scrollTop=stage.scrollHeight;
  }
}
function paste(){
  show("Paste course notes",`<form class="col" id="pasteForm"><textarea required placeholder="Paste text from your notes" aria-label="Notes" id="notes"></textarea><button class="btn main">Add notes</button></form>`,"#notes");
}
function sample(){
  const text="In an RGB image, every pixel holds three color values. A Bayer sensor uses a repeating 2 × 2 tile with one red, two green and one blue sample.\nHow many green sampling points are there in an 8 × 8 Bayer image?";
  return attach([new File([text],"Sample · Image sensors.txt")]);
}
function chosen(){
  const seen=new Set();
  return chunks.filter(c=>{if(c.role==="syllabus")return true;
    if(opt.range==="one")return opt.which===c.id;
    if(opt.range==="all")return true;
    if(seen.has(c.fileIndex))return false;
    seen.add(c.fileIndex);return true;
  });
}
function previewText(c){
  return c.parts.map((p,i)=>"P"+(i+1)+" · "+wordLabel(p.label)+"\n"+p.text).join("\n\n");
}
function extractDetails(c){
  return `<details class="plan-unit" data-chunk="${h(c.id)}"><summary class="pair"><span class="grow">
    <span class="medium">${h(c.id)} · ${h(span(c))}</span><span class="muted cut">${h(c.name)}</span>
    </span>${icon("chevron-down")}</summary><div class="extract"></div></details>`;
}
function showSource(i,id){
  const f=files[i],subset=chunks.filter(c=>c.fileIndex===i&&(!id||id===c.id));
  show("Source material",`<h3 class="break">${h(f.name)}</h3><p class="muted">${h(roleName(f)+" · "+fileMeta(f))}</p>
    ${f.imported?'<p class="file-warning">The original page text is not stored in this export. Only source references and quoted evidence are available.</p>':""}
    <div class="plan-units">${subset.map(extractDetails).join("")}</div>`);
  if(subset.length===1)$("details",dialog).open=true;
}
document.addEventListener("toggle",event=>{
  const d=event.target;if(!d.open||!d.dataset.chunk)return;
  const c=chunks.find(x=>x.id===d.dataset.chunk);if(!c)return;
  const out=$(".extract",d);
  if(!out.textContent)out.textContent=files[c.fileIndex].imported?"Full text is not part of this export.":previewText(c);
},true);
// Full courses use the published planner directly. For a shorter preview, keep
// the file indexes, original slide labels and source IDs from the full course.
function buildSelection(){
  if(opt.range==="all")return Planner.build(files,focusText,draft);
  const selected=chosen();
  const input=files.flatMap((f,i)=>{
    if(f.role==="syllabus")return [f];
    const chunk=selected.find(c=>c.fileIndex===i);
    return chunk?[{...f,pages:chunk.parts}]:[];
  });
  const p=Planner.build(input,focusText,draft);
  if(p.chunks.length!==selected.length)throw Error("Could not match the selected units to their source pages.");
  const ids=new Map(p.chunks.map((c,i)=>[c.id,selected[i].id]));
  const names=new Map(p.tasks.filter(t=>t.source).map(t=>[t.id,t.id[0]+ids.get(t.source)]));
  for(const t of p.tasks){
    if(t.source){t.id=names.get(t.id);t.source=ids.get(t.source)}
    t.dependsOn=t.dependsOn.map(id=>names.get(id)||id);
  }
  for(const u of p.units){
    u.sources=u.sources.map(id=>ids.get(id));
    u.fileIndex=selected.find(c=>c.id===u.sources[0]).fileIndex;
  }
  p.chunks=selected;
  return p;
}
const roleLabels={instruction:"Prepare study focus",scope:"Read syllabus",scopeSummary:"Review scope",study:"Analyze study unit",merge:"Combine evidence",chapter:"Create chapter exam",final:"Create final exam"};
function planView(){
  plan=buildSelection();
  const blocks=materials(),syll=chunks.filter(c=>c.role==="syllabus"),missing=files.reduce((n,d)=>n+d.missing,0);
  const nameField=edit==="name"?`<input id="newName" aria-label="Study session name" value="${h(title)}" maxlength="100">`:`<span class="name-now break">${h(title)}</span>`;
  const focusField=edit==="focus"?`<textarea aria-label="Study focus" maxlength="800" id="newFocus">${h(focusText)}</textarea>`:`<span class="medium break ${focus?"":"muted"}">${h(focusText||"No study focus added")}</span>`;
  return `${button("backEdit",icon("arrow-left")+"Edit uploaded materials","btn text back")}
    <h1>Preview study plan</h1><p class="medium muted subplan">Review your materials and study units before generating resources.</p>
    <div class="plan-grid">
    <section class="panel row plan-name"><div class="grow"><span class="muted">Study session name</span>${nameField}</div>
    ${edit==="name"?button("doneEdit","Done"):square("renamePlan","pencil","Edit study session name")}</section>
    <section class="panel plan-files">
    <div class="pair subhead"><h2>Source materials</h2><span class="muted">${plural(files.length,"file")}</span></div>
    ${files.map((f,i)=>fileRow(f,i,"plan")).join("")}
    ${missing?`<p class="warning">Skipped ${plural(missing,"page or section")} with no readable text. Diagrams and scans need OCR.</p>`:""}
    <div class="row plan-focus"><div class="grow"><span class="muted">Study focus</span>${focusField}</div>${button(edit==="focus"?"doneEdit":"editFocus",edit==="focus"?"Done":"Edit","btn text")}</div></section>
    <section class="panel run-setup"><h2>Study range</h2>
      ${picker("range","Study range",[["all","All study units"],["first","First unit of each file"],["one","One study unit"]],opt.range)}
      ${opt.range==="one"?`<label>Study unit${picker("which","Study unit",blocks.map(c=>[c.id,chunkName(c)]),opt.which)}</label>`:""}
      <p id="summary">${plural(plan.tasks.length,"task")} · ${plural(plan.units.length,"chapter exam")} · 1 comprehensive exam</p>
      <p class="muted">Qwen3.5-2B runs on this device. The first download is about 1.1 GB. Study resources are written in English.</p>
    </section>
    <details class="panel advanced all-units" ${plan.chunks.length<=3?"open":""}><summary class="row">${icon("book-open")}Selected units (${plan.chunks.length})${icon("chevron-down")}</summary>
    <div class="plan-units">${plan.chunks.map(extractDetails).join("")}</div></details>
    <details class="panel advanced"><summary class="row">${icon("pencil")}Study instructions${icon("chevron-down")}</summary>
      <div class="col inset"><textarea id="instruction" aria-label="Study instructions" maxlength="3200">${h(plan.instruction)}</textarea>
      <div class="pair"><span class="muted">The exported plan includes source text.</span>${button("restore","Restore default","btn text")}</div></div></details>
    <details class="panel advanced"><summary class="row">${icon("list")}Tasks and sources (${plan.tasks.length})${icon("chevron-down")}</summary>
      <ol id="jobs" class="inset">${plan.tasks.map(t=>`<li><b>${h(t.id)}</b> · ${roleLabels[t.role]} ${t.source?evidence(bySource(t.source)):""}<div class="muted">${t.dependsOn.length?"After "+h(t.dependsOn.join(", ")):"Study focus and instructions"}</div></li>`).join("")}</ol>
    </details>
    <div class="row wrap export-plan">${button("export",icon("download")+"Download plan","btn border")}<span id="outlineSlot"></span></div>
    <div class="pair generate"><div><span class="row">${icon("shield-check")}${plural(chosen().filter(c=>c.role==="material").length,"selected unit")}${syll.length?" + syllabus":""} · On this device</span>
    <div class="muted" id="hardware">${gpu===false?"Use desktop Chrome or Edge with WebGPU.":gpuLabel()}</div></div>
    ${button("generate","Generate Study Resources"+icon("arrow-right"),"btn main")}</div></div>`;
}
function storeEdit(){
  if(edit==="name")title=$("#newName").value.trim()||title;
  if(edit==="focus"&&focusText!==$("#newFocus").value.trim()){focusText=$("#newFocus").value.trim();draft=null}
  edit="";
}
function startEdit(field){
  storeEdit();edit=field;render();
  const el=$(field==="name"?"#newName":"#newFocus");el.focus();el.select();
}

"use strict";
const $ = (s,root=document)=>root.querySelector(s);
const $$ = (s,root=document)=>Array.from(root.querySelectorAll(s));
const h = value=>String(value??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const icon = id=>`<svg class="icon" aria-hidden="true"><use href="#i-${id}"></use></svg>`;
const button = (action,content,cls="btn",extra="")=>`<button type="button" data-do="${action}" class="${cls}" ${extra}>${content}</button>`;
const square = (action,name,label,extra="")=>button(action,icon(name),"square",`aria-label="${h(label)}" title="${h(label)}" ${extra}`);
function picker(id,label,entries,value,extra=""){
  return `<span class="select"><select id="${id}" aria-label="${h(label)}" ${extra}>${entries.map(([v,l])=>`<option value="${h(v)}" ${String(v)===String(value)?"selected":""}>${h(l)}</option>`).join("")}</select>${icon("chevron-down")}</span>`;
}
const dataId = id=>`data-id="${h(id)}"`;
const stripExt = name=>name.replace(/\.[a-z0-9]{1,8}$/i,"");
const plural = (count,noun)=>`${count} ${noun}${count===1?"":"s"}`;
const app=$("#workspace"), main=$("#main"), side=$("#sidebar"), stage=$("#stage"), bar=$("#controls"), dialog=$("#modal");
const query = new URLSearchParams(location.search);
const screens = {
  home:["New study session","square-pen"], library:["My Library","library"],
  overview:["Overview","layout-grid"], guide:["Study Guide","book-open"], examples:["Worked Examples","pencil"],
  practice:["Topic-Based Exercises","list"], unit:["Study Unit Exams","clip"], exam:["Comprehensive Practice Exams","clip"], sources:["Source Materials","file"],
  plan:["Preview study plan","arrow-left"], prepare:["Preparing your resources","sparkle"]
};
const sections = [["Learn",["guide","examples"]],["Practice",["practice"]],["Test Yourself",["unit","exam"]]];
const smallLayout=window.matchMedia?.("(max-width:760px)") || {matches:false,addEventListener(){}};
const emptyOptions=()=>({range:"all",which:""});
let opt=emptyOptions(), view="home", theme=query.get("theme")==="light"?"light":"dark";
let files=[], chunks=[], focusText="", title="", report=null, answers={};
let gpu=null, busy=false, phase="idle", fileError="", edit="", position=0, quizScope="all", openUnit="", imported=false;
let plan=null, draft=null, job=null, previousView="home";
const goalField=$("#goal"),parking=$("#parking");
const vault=$("#vault"),guestHint=$("#guestHint"),outline=$("#saveOutline");
const esc=h;
let toastTimer;
function say(text){
  $("#live").textContent=text;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$("#live").textContent="",4000);
}
const materials=()=>chunks.filter(c=>c.role==="material");
const disabled=bool=>bool?"disabled":"";
const wordLabel=s=>String(s).replace(/第\s*(\d+)\s*页/g,"Page $1").replaceAll("段落","Paragraph").replaceAll("幻灯片","Slide");
const span=c=>{
  const a=c.parts[0].label,b=c.parts.at(-1).label;
  if(a===b)return wordLabel(a);
  return wordLabel(a+" – "+b).replace(/(Page|Slide|Paragraph) (\d+) – \1 (\d+)/,"$1s $2–$3");
};
const chunkName=c=>c.id+" · "+c.name+" · "+span(c);
const limit=20;
const gpuLabel=()=>gpu===null?"Checking WebGPU…":gpu?"WebGPU ready":"WebGPU unavailable";
function clearSession(){
  files=[];chunks=[];title="";focusText="";report=job=plan=draft=null;answers={};
  opt=emptyOptions();phase="idle";imported=false;fileError="";
}
function show(titleString,content,focusSelector){
  dialog.innerHTML=`<div class="pair modal-head"><h2 id="modalTitle" tabindex="-1">${h(titleString)}</h2>${square("dismiss","x","Close")}</div>${content}`;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;$(focusSelector||"#modalTitle",dialog)?.focus({preventScroll:true});
}
function closeModal(){dialog.close();dialog.replaceChildren()}
function message(titleString,text){show(titleString,`<p class="muted break">${h(text)}</p>`)}
function showError(error){message("Check this step",String(error.message||error).slice(0,450))}

function navItem(id,kind=""){
  const [title,svg] = screens[id], selected = view===id || (id==="home"&&["plan","prepare"].includes(view));
  return button(id==="home"?"new":"navigate",icon(svg)+`<span class="caption">${title}</span>`,
    `nav ${kind} ${selected?"current":""}`,`data-screen="${id}" aria-label="${title}" title="${title}" ${busy?"disabled":""} ${selected?'aria-current="page"':""}`);
}
function header(){
  document.documentElement.dataset.theme=theme;
  document.documentElement.classList.toggle("light",theme==="light");
  $('meta[name="theme-color"]').content=theme==="light"?"#ffffff":"#151515";
  vault.disabled=busy;
  const open=smallLayout.matches?app.classList.contains("drawer"):!app.classList.contains("folded");
  const navTitle=open?"Collapse sidebar":"Expand sidebar";
  const sideButton=square("toggleSide","panel-left",navTitle,`aria-expanded="${open}" aria-controls="sidebar"`);
  const navigation=sections.map(([label,pages])=>`<div class="group-title">${label}</div><div class="nav-section">${pages.map(id=>navItem(id)).join("")}</div>`).join("");
  side.innerHTML=`<div class="brand pair">
    <div class="brand-name row">${icon("logo")}<span class="caption"><b>AI4</b>Examination</span></div>${sideButton}
    </div><nav class="nav-scroll">${navItem("home","top")}${navItem("library","top")}
    ${report?`<div class="nav-group">${navItem("overview")}${navigation}${navItem("sources")}</div>`:""}</nav>
    <div class="nav-tail">${button("help",icon("circle-help")+'<span class="caption">Help &amp; guide</span>',"nav",'title="Help &amp; guide" aria-label="Help &amp; guide"')}
    <div class="identity row"><span class="avatar">${icon("shield-check")}</span>
    <span class="caption grow cut">Private study<span class="muted block">Runs on device</span></span></div></div>`;
  side.inert=smallLayout.matches&&!open;
  stage.inert=smallLayout.matches&&open;
  bar.innerHTML=`<div class="mobile row">${sideButton}<div class="brand-name row">${icon("logo")}<span><b>AI4</b>Examination</span></div></div>
    <span class="workspace-name">Study workspace</span>${button("gpu",h(gpuLabel()),"btn text gpu "+(gpu?"available":""),'id="gpu"')}
    ${square("theme",theme==="dark"?"sun":"moon",theme==="dark"?"Switch to light mode":"Switch to dark mode")}
    ${button("import",icon("folder-open")+"<span>Open JSON</span>","btn border import",'aria-label="Open JSON" '+disabled(busy))}`;
}
function render(top=false){
  header();
  main.className=view;
  document.title=screens[view][0]+" · AI4Examination";
  const output=view==="home"?compose():view==="plan"?planView():view==="prepare"?progress():view==="library"?libraryView():resources();
  // The hosted and Pages account scripts bind to these nodes once.
  parking.append(goalField,outline);
  main.innerHTML=output;
  goalField.value=focusText;
  if(view==="home")$("#focusSlot").replaceWith(goalField);
  guestHint.hidden=view!=="home";
  if(view==="plan")$("#outlineSlot").replaceWith(outline);
  if(top){stage.scrollTop=0;main.focus({preventScroll:true})}
}
function go(next,unit=""){
  view=next;edit="";position=0;quizScope=next==="unit"?"0":"all";openUnit=unit;
  app.classList.remove("drawer");render(true);
  if(next==="guide"&&unit)$("#study-"+unit)?.scrollIntoView?.({block:"start"});
}
function bindData(){
  chunks=Planner.chunkFiles(files);
  if(!materials().some(c=>c.id===opt.which))opt.which=materials()[0]?.id||"";
  plan=draft=null;
}
async function probe(){
  try{gpu=!!(await navigator.gpu?.requestAdapter())}catch{gpu=false}
  const status=$("#gpu");
  if(status){status.textContent=gpuLabel();status.classList.toggle("available",gpu)}
  if($("#hardware"))$("#hardware").textContent=gpu?gpuLabel():"No WebGPU detected. Use Chrome or Edge with hardware acceleration.";
}
function showDevice(){
  show(gpuLabel(),`<div class="col"><p>${gpu?"A WebGPU adapter is available. Loading a model also requires enough graphics memory and storage.":"Use a recent desktop Chrome or Edge browser with hardware acceleration enabled. Try opening the page directly if an embedded browser cannot use your GPU."}</p>
  <p class="muted">You can always read files, review study units, or open previous Lab results without a GPU. The first run fetches Qwen3.5-2B and its runtime. Materials stay in this browser.</p>
  ${button("probe","Check again","btn border")}</div>`);
}

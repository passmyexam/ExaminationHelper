const sourceId=s=>s.split(" · ")[0];
const studied=()=>report.sources.map(s=>chunks.find(c=>c.id===sourceId(s))).filter(c=>c?.role==="material");
const noteFor=c=>report.notes.find(n=>n.source===c.id);
const questionCount=()=>report.chapters.reduce((n,g)=>n+g.questions.length,0);
const prettyStatus=r=>r.status==="completed"&&!r.omitted?.length?"Complete":r.status==="paused"?"Paused export":r.status==="no-cards"?"No cards generated":"Partial results";
function bySource(id){return chunks.find(x=>x.id===id)}
const chapterName=c=>c.id+" · "+(bySource(c.sources[0])?.name||"Chapter");
const unitTitle=c=>c.id+" · "+stripExt(c.name);
const flags=n=>n?.flags?.length?`<p class="warning break">Check the source · ${h(n.flags.join(", "))}</p>`:"";
function evidence(c,part=""){
  if(!c)return "";
  const origin=part?c.parts[Number(String(part).slice(1))-1]:null;
  const hint=part&&(files[c.fileIndex].imported||!origin)?span(c)+" · "+part:origin?wordLabel(origin.label):span(c);
  return button("cite",icon("file")+h(stripExt(c.name)+" · "+hint)+icon("arrow-right"),"btn source-link",dataId(c.id));
}
function summaryHeader(){
  const r=report,meta=[view==="overview"?"":title,plural(new Set(r.sources.map(s=>bySource(sourceId(s))?.fileIndex)).size,"source file"),plural(studied().length,"study unit"),imported?"Imported report":"Qwen3.5-2B"].filter(Boolean).join(" · ");
  return `<div class="intro"><div class="grow"><h1>${h(view==="overview"?title:screens[view][0])}</h1><p class="muted break">${h(meta)}</p></div>
    <div class="row commands">${button("download",icon("download")+"Download","btn border")}${button("save",icon("bookmark")+"Save Session","btn main")}</div></div>
    ${view==="overview"?reportStatus():`<p class="notice-text muted">${h(prettyStatus(r))} · ${plural(r.notes.length,"study card")} · ${r.review.length} to review. ${button("navigate","See overview","inline-link",'data-screen="overview"')}</p>`}`;
}
function reportStatus(){
  const r=report;
  const counts=[prettyStatus(r),r.replay?"Exams only":plural(r.notes.length,"study card")+" / "+r.selectedMaterialBlocks+" selected",
    ...(r.exam?[`${questionCount()} / ${r.chapters.length*3} chapter questions`,`${r.final.length} / 5 comprehensive questions`]:["Exams off"])];
  const extra=[];
  if(imported)extra.push("Opened from a saved report. Source files are not included.");
  if(r.topic)extra.push("Study focus · "+r.topic);
  if(r.scope)for(const s of Array.isArray(r.scope)?r.scope:[r.scope])extra.push("Syllabus · "+(s.source||s.citations?.join(", ")||"")+" · "+s.text);
  if(r.totalMaterialBlocks>r.selectedMaterialBlocks)extra.push(`Selected ${r.selectedMaterialBlocks} of ${r.totalMaterialBlocks} available units. Confirm coverage before studying.`);
  extra.push(...(r.omitted||[]).map(o=>o.name+" · "+o.missing+" blank or image-only pages skipped."));
  if(r.exam)extra.push("Final exam sources · "+plural(new Set(r.final.map(q=>bySource(q.source).fileIndex)).size,"file"));
  extra.push("Verify generated explanations against the original course material.");
  const warnings=r.review.map(x=>x.id+" · "+x.reason).concat(r.gaps);
  return `<details class="report-status"><summary class="pair"><span class="break">${h(counts.join(" · "))}</span>
    <span class="row">${warnings.length?h(warnings.length+" issues"):"Details"}${icon("chevron-down")}</span></summary>
    <div class="col inset">${extra.map(t=>`<p class="break">${h(t)}</p>`).join("")}
    ${warnings.length?`<div class="warning"><strong>Review notes and coverage gaps</strong><ul>${warnings.map(line=>`<li class="break">${h(line)}</li>`).join("")}</ul></div>`:""}
    </div></details>`;
}
function overview(){
  const sources=studied();
  return `<div class="shortcuts">${sections.map(([label,links])=>`<section class="panel"><h2>${label}</h2>${links.map(id=>button("navigate",icon(screens[id][1])+`<span class="grow">${screens[id][0]}</span>`+icon("arrow-right"),"action row",`data-screen="${id}"`)).join("")}</section>`).join("")}</div>
    <div class="overview-blocks">
    <section class="panel"><div class="pair subhead"><h2>Study units</h2><span class="muted">${plural(sources.length,"unit")}</span></div>
    ${sources.map(c=>{const note=noteFor(c);return `<details class="ov-unit"><summary class="pair"><span class="grow break">${h(unitTitle(c))}<span class="muted">${h(span(c))}${!note?" · No card":note.flags?.length?" · Check source":""}</span></span>${icon("chevron-down")}</summary>
    <p class="muted break">${h(note?.concept||"This report does not contain a study card for this unit.")}</p>${note?button("review","Review study guide"+icon("arrow-right"),"btn text",dataId(c.id)):evidence(c)}</details>`}).join("")}
    </section><section class="panel"><div class="pair subhead"><h2>Source materials</h2><span class="muted">${plural(files.length,"file")}</span></div>${fileList("result")}
    ${!imported?button("again",icon("arrow-left")+"Return to study plan","btn text again"):""}</section></div>`;
}
const box=(label,text)=>`<div class="note-box"><strong>${h(label)}</strong><p>${h(text)}</p></div>`;
const disclosure=(label,text)=>`<details class="reveal"><summary class="pair">${h(label)}${icon("chevron-down")}</summary><p>${h(text)}</p></details>`;
function chapterBody(c){
  const n=noteFor(c),check=report.checks?.find(k=>k.source===c.id);
  let body="";
  if(!n)body=box("Study card unavailable",report.review.find(x=>x.id===c.id)?.reason||"No card for this unit in this report.");
  else if(view==="guide"){
    body=box("Key concepts",n.concept);
    if(n.question&&n.answer)body+=box("Check your understanding",n.question)+disclosure("Reveal answer",n.answer);
  }else{
    body=n.example&&n.solution?box(n.example.startsWith("Translation (P")?"Translated exercise · check the original":"Original course question",n.example)+disclosure("Worked solution",n.solution):box("Original course question",n.exerciseOmitted?"The example or solution could not be verified. Check the original material.":"No worked example was found in this study unit.");
    if(n.variant&&n.variantAnswer)body+=box("Variation",n.variant)+disclosure("Worked solution",n.variantAnswer);
    if(n.draftSolution)body+=disclosure("Unverified model solution",n.draftSolution);
  }
  if(check)body+=box("Calculation check · "+(check.matched?"Parameters match":"Review parameters"),check.answer)+disclosure("Extracted / confirmed parameters",Object.keys(check.verified).map(k=>k+"   "+(check.extracted[k]||"—")+" / "+check.verified[k]).join("\n"));
  return flags(n)+body+evidence(c);
}
function chapterPanels(){
  const selected=studied();
  const scope=report.scope?(Array.isArray(report.scope)?report.scope:[report.scope]):[];
  const summary=view==="guide"?scope.map(x=>`<section class="panel syllabus">${box("Syllabus coverage",x.text)}${(x.citations||[x.source]).map(id=>evidence(bySource(id))).join("")}</section>`).join(""):"";
  return summary+`<section class="chapters">${selected.map((c,i)=>`<details class="panel chapter" id="study-${h(c.id)}" ${(openUnit?c.id===openUnit:i===0)?"open":""}>
    <summary class="pair"><span class="grow"><span class="medium break">${h(unitTitle(c))}</span><span class="muted">${h(span(c))}</span></span>${icon("chevron-down")}</summary>
    <div class="chapter-body col">${chapterBody(c)}</div></details>`).join("")}</section>`;
}
function questionSet(){
  if(view==="practice")return report.notes.filter(n=>n.question&&n.answer&&(quizScope==="all"||quizScope===n.source)).map(n=>({...n,key:"practice-"+n.source}));
  const items=view==="unit"?report.chapters[+quizScope]?.questions||[]:report.final;
  return items.map((q,i)=>({...q,key:[view,quizScope,i].join("-")}));
}
function quiz(){
  const practice=view==="practice",unit=view==="unit";
  let selector="";
  if(practice||unit){
    const options=unit?report.chapters.map((g,i)=>[i,chapterName(g)+" ("+g.questions.length+"/3)"]):[["all","All study units"],...studied().map(c=>[c.id,chunkName(c)])];
    const label=unit?"Chapter":"Study unit";
    selector=`<label class="quiz-scope">${label}${picker("scope",label,options,quizScope)}</label>`;
  }
  const questions=questionSet(),q=questions[position];
  const count=questions.filter(item=>answers[item.key]?.trim()).length;
  const header=(practice?"":'<p class="muted disclaimer">Practice exams are study resources, not predictions of your actual exam.</p>')+selector;
  if(!q){
    const reason=practice?(report.replay?"This exam-only report does not contain study cards.":"No supported exercise is available for this selection."):!report.exam?"Exams were off for this run. Generate a new review to include exams.":"No questions passed the checks for this selection. Open the overview to inspect gaps.";
    return header+`<section class="panel empty"><h2>No questions here</h2><p class="muted">${h(reason)}</p>${button("navigate","Overview"+icon("arrow-right"),"btn border",'data-screen="overview"')}</section>`;
  }
  return `${header}<section class="panel question">
    <div class="pair muted"><span>Question ${position+1} of ${questions.length}</span><span id="attempted">${count} attempted</span></div>
    <h2>${h(q.question)}</h2>${flags(q)}<label for="answerText">Your answer</label>
    <textarea id="answerText" data-key="${h(q.key)}" maxlength="8000" placeholder="Write your answer before checking the explanation.">${h(answers[q.key])}</textarea>
    ${disclosure("Reveal answer and explanation",q.answer+(q.quote?"\n\nSource excerpt · "+q.quote:""))}
    <div class="row quiz-links">${evidence(bySource(q.source),q.part)}${report.notes.some(n=>n.source===q.source)?button("review","Review study guide","btn",dataId(q.source)):""}</div></section>
    <div class="pair move">${button("prev",icon("arrow-left")+"Previous","btn border",disabled(position===0))}${button("next","Next"+icon("arrow-right"),"btn border",disabled(position+1===questions.length))}</div>`;
}
function resources(){
  const body=view==="overview"?overview():view==="guide"||view==="examples"?chapterPanels():view==="sources"?fileList("result"):quiz();
  return summaryHeader()+body;
}

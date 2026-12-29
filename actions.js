function returnToPlan(){
  confirmReplace(()=>{
    busy=false;report=job=null;phase="idle";answers={};go("plan");
  });
}
const actions={
  navigate:el=>{
    const target=el.dataset.screen;
    if(target==="library"){
      if(view==="plan")storeEdit();
      if(view!=="library")previousView=view;
      go("library");
    }else go(target);
  },
  backToSession:()=>go(previousView),
  account:()=>vault.click(),
  new:()=>confirmReplace(()=>{clearSession();go("home")}),
  confirmReplace:()=>{const fn=callback;callback=null;closeModal();fn?.()},
  help,gpu:showDevice,probe:async()=>{await probe();showDevice()},
  toggleSide:()=>{
    app.classList.toggle(smallLayout.matches?"drawer":"folded");header();
    if(smallLayout.matches&&app.classList.contains("drawer"))$(".brand button").focus();
  },
  theme:()=>{theme=theme==="light"?"dark":"light";header()},
  pick:()=>$("#files").click(),folder:()=>$("#folderInput").click(),paste,sample,
  remove:(el,i)=>{files.splice(i,1);title="";fileError="";bindData();render()},
  preview:()=>{if(!materials().length||busy)return;title||=stripExt(materials()[0].name).replaceAll("_"," ");go("plan")},
  backEdit:()=>{storeEdit();go("home");stage.scrollTop=stage.scrollHeight},
  renamePlan:()=>startEdit("name"),editFocus:()=>startEdit("focus"),doneEdit:()=>{storeEdit();render()},
  source:(el,i)=>showSource(i),
  cite:el=>{const c=bySource(el.dataset.id);showSource(c.fileIndex,c.id)},
  export:exportPlan,
  restore:()=>{draft=null;$("#instruction").value=plan.instruction=Planner.build(files,focusText).instruction},
  generate:launch,
  pause:el=>{el.disabled=true;job.controller?.abort()},
  resume:execute,finish:()=>finishRun(),revise:returnToPlan,again:returnToPlan,
  review:el=>go("guide",el.dataset.id),
  next:()=>{if(position<questionSet().length-1)position++;render();$(".question")?.scrollIntoView?.({block:"nearest"})},
  prev:()=>{if(position>0)position--;render();$(".question")?.scrollIntoView?.({block:"nearest"})},
  import:()=>$("#reportInput").click(),save:saveReview,dismiss:closeModal,download:()=>download()
};
document.addEventListener("click",async e=>{
  if(e.target.closest('[data-act="close"]')){closeModal();return}
  const btn=e.target.closest("button[data-do]");
  if(btn&&!btn.disabled){
    try{await actions[btn.dataset.do]?.(btn,Number(btn.dataset.id))}catch(error){showError(error)}
  }else if(e.target===dialog){
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();
  }
});
dialog.addEventListener("cancel",e=>{e.preventDefault();closeModal()});
dialog.addEventListener("close",()=>{callback=null;if(!dialog.open)dialog.replaceChildren()});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&!dialog.open){
    if(app.classList.contains("drawer"))actions.toggleSide();
    if(edit){edit="";render()}
  }
  if(e.key==="Enter"&&e.target.id==="newName"){e.preventDefault();actions.doneEdit()}
  if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)&&e.target.id==="goal"){e.preventDefault();actions.preview()}
});
document.addEventListener("input",({target:t})=>{
  if(t.id==="goal"){focusText=t.value;plan=draft=null}
  if(t.id==="instruction")plan.instruction=draft=t.value;
  if(t.id==="answerText"){
    answers[t.dataset.key]=t.value;
    $("#attempted").textContent=questionSet().filter(q=>answers[q.key]?.trim()).length+" attempted";
  }
});
for(const input of [$("#files"),$("#folderInput")]){
  input.onchange=async()=>{
    const incoming=Array.from(input.files);
    input.value="";
    try{await attach(incoming)}catch(error){showError(error)}
  };
}
document.addEventListener("change",async({target:t})=>{
  try{
    if(t.id==="reportInput"){const file=t.files[0];t.value="";await readReport(file)}
    if(t.id.startsWith("role-")){files[Number(t.dataset.id)].role=t.value;title="";bindData();render()}
    if(t.id==="scope"){quizScope=t.value;position=0;render()}
    if(["which","range"].includes(t.id)){
      storeEdit();opt[t.id]=t.value;
      const scroll=stage.scrollTop,keep=$(".all-units").open;
      render();$(".all-units").open=keep;stage.scrollTop=scroll;
    }
  }catch(error){showError(error)}
});
dialog.addEventListener("submit",async e=>{
  if(e.target.id!=="pasteForm")return;
  e.preventDefault();
  const value=$("#notes").value;if(!value.trim())return;
  closeModal();await attach([new File([value],"Notes "+(files.length+1)+".txt")]);
});
["dragenter","dragover","drop"].forEach(name=>document.addEventListener(name,e=>{
  if(!e.dataTransfer?.types.includes("Files"))return;
  e.preventDefault();
  if(view!=="home"||dialog.open||busy)return;
  if(name==="drop"){main.classList.remove("drag");attach(Array.from(e.dataTransfer.files)).catch(showError)}
  else main.classList.add("drag");
}));
document.addEventListener("dragleave",e=>{if(!e.relatedTarget)main.classList.remove("drag")});
smallLayout.addEventListener("change",()=>{app.classList.remove("drawer","folded");header()});
window.addEventListener("beforeunload",e=>{if(phase==="paused"||phase==="running"){e.preventDefault();e.returnValue=true}});
go("home");probe();

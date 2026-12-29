// Optional integration suite. Run with jsdom 26 installed and Node.js 22+.
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const vm=require('node:vm');
const fs=require('node:fs');
const {zipSync,strToU8}=require('../docs/vendor/fflate.js');
const fake=require('./fake.cjs');
const {setTimeout:pause}=require('node:timers/promises');
const load=name=>fs.readFileSync(__dirname+'/../docs/'+name,'utf8');
function deck(){
  const ids=Array.from({length:21},(_,i)=>i+1);
  const parts={
    'ppt/presentation.xml':strToU8('<slides xmlns:r="urn:r">'+ids.map(i=>'<sldId r:id="s'+i+'"/>').join('')+'</slides>'),
    'ppt/_rels/presentation.xml.rels':strToU8('<rels>'+ids.map(i=>'<Relationship Id="s'+i+'" Target="slides/slide'+i+'.xml"/>').join('')+'</rels>')
  };
  for(const i of ids)parts['ppt/slides/slide'+i+'.xml']=strToU8('<p><t>Slide '+i+'</t></p>');
  return new File([zipSync(parts)],'Lecture.pptx');
}
(async()=>{
  const dom=new JSDOM(load('index.html'),{runScripts:'outside-only'});
  const w=dom.window,doc=w.document,$=s=>doc.querySelector(s);
  const downloads=[],calls=[];
  let failOnce=true;
  Object.assign(w,{TextDecoder,TextEncoder,Uint8Array,Blob,scrollTo(){},Worker:class{
    async postMessage(r){
      calls.push(r.task);
      if (r.role==="chapter" && failOnce) {
        failOnce=false;
        return this.onmessage({data:{error:"[LIMIT]"}});
      }
      const answer=await fake.generate(r);
      if(r.role==='study')Object.assign(answer,{concept:'<b>Plain</b>',example:r.source.parts[0].text,solution:'steps',variant:'variation',variantAnswer:'answer'});
      this.onmessage({data:{answer}});
    }
    terminate(){}
  }});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false};
  w.URL.createObjectURL=blob=>downloads.push(blob);
  w.HTMLAnchorElement.prototype.click=()=>{};
  w.navigator.gpu={requestAdapter:async()=>({})};
  for(const script of doc.scripts)vm.runInContext(load(script.src.split('?')[0]),dom.getInternalVMContext());
  const act=a=>$('[data-do="'+a+'"]');
  async function upload(file){
    Object.defineProperty($('#files'),'files',{value:[file],configurable:true});
    await $('#files').onchange({target:$('#files')});
    assert.ok($('.file-row'));
  }
  const nav=screen=>$('#sidebar [data-screen="'+screen+'"]').click();
  act('toggleSide').click();
  assert.ok($('#workspace').classList.contains('folded'));
  act('toggleSide').click();
  act('theme').click();
  assert.ok(doc.documentElement.classList.contains('light'));
  act('theme').click();
  await upload(new File(['Learn all topics'],'syllabus.txt'));
  assert.ok(act('preview').disabled);
  await upload(deck());
  assert.ok(!act('preview').disabled);
  act('preview').click();
  assert.match($('#summary').textContent,/8 tasks/);
  assert.equal($('#model'),null);
  assert.doesNotMatch(doc.body.textContent,/4B|Select model|Choose model/i);
  act('export').click();
  const plan=JSON.parse(await downloads[0].text());
  assert.deepEqual(plan.chunks.map(c=>c.parts.length),[1,10,10,1]);
  act('generate').click();
  await pause(35);
  assert.match($('#state').textContent,/Create chapter exam.*U1/);
  assert.match($('#pauseText').textContent,/LIMIT/);
  assert.equal($('#meter').value,6);
  act('resume').click();
  await pause(30);
  assert.deepEqual(calls.slice(7),['U1','T']);
  assert.match($('.report-status').textContent,/Complete/);
  nav('guide');
  assert.ok($('.chapters').textContent.includes('<b>Plain</b>'));
  assert.equal($('.chapter-body p b'),null);
  nav('examples');
  assert.match($('.chapters').textContent,/variation/);
  $('.chapter:last-child .source-link').click();
  await pause(30);
  assert.match($('dialog').textContent,/Slide 21/);
  act('dismiss').click();
  for(const screen of ['practice','unit','exam']){
    nav(screen);
    assert.equal($('.question details').open,false);
    $('.question summary').click();
    assert.equal($('.question details').open,true);
  }
  act('download').click();
  assert.equal(JSON.parse(await downloads[1].text()).notes.length,3);
  nav('overview');act('again').click();act('confirmReplace').click();
  failOnce=true;
  act('generate').click();
  await pause(30);
  assert.ok(act('resume'));
  act('revise').click();act('confirmReplace').click();
  $('#instruction').value='Focus on formulas.';
  $('#instruction').dispatchEvent(new w.Event('input',{bubbles:true}));
  const before=calls.length;
  act('generate').click();await pause(30);
  assert.equal(calls[before],'P');
  assert.match($('.report-status').textContent,/Complete/);
  act('again').click();act('confirmReplace').click();
  act('backEdit').click();
  act('remove').click();
  act('preview').click();
  assert.doesNotMatch($('#jobs').textContent,/Read syllabus/);
  assert.equal(doc.querySelectorAll('.file-plan').length,1);
  // Run a non-first block and keep its original course citation.
  $('#range').value='one';
  $('#range').dispatchEvent(new w.Event('change',{bubbles:true}));
  $('#which').value='C3';
  $('#which').dispatchEvent(new w.Event('change',{bubbles:true}));
  act('generate').click();await pause(35);
  assert.deepEqual(calls.slice(-4),['P','AC3','U1','T']);
  assert.match($('.ov-unit').textContent,/C3/);
  act('new').click();
  assert.ok($('dialog').open);
  act('confirmReplace').click();
  assert.ok($('#main.home') && act('preview').disabled);
  assert.equal($('#goal').value,'');
  // A report can populate the UI without loading a model or setting its options.
  const beforeOpen=calls.length;
  const data=JSON.parse(await downloads[1].text());
  const uploadReport=async value=>{
    const field=$('#reportInput');
    Object.defineProperty(field,'files',{value:[new File([JSON.stringify(value)],'review.json')],configurable:true});
    field.dispatchEvent(new w.Event('change',{bubbles:true}));
    await pause(30);
  };
  const broken=structuredClone(data);
  broken.notes[0].source='C9999';
  await uploadReport(broken);
  assert.ok($('dialog').open && $('#main.home'));
  act('dismiss').click();
  delete data.labView;
  await uploadReport(data);
  assert.equal(calls.length,beforeOpen);
  assert.equal(doc.querySelectorAll('.ov-unit').length,3);
  nav('library');assert.ok($('.session-card'));
  act('backToSession').click();
  assert.ok($('.shortcuts'));
  dom.window.close();
  console.log('PASS PPTX + syllabus, plan, resume, mock review, citations, unit selection, answers, export, reset');
})().catch(e=>{console.error(e);process.exitCode=1});

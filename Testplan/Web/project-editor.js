'use strict';
function updateRecipeStepTimeField(control,milliseconds,timeUnit){
  const factor=timeUnit==='s'?1000:1;
  const quantum=Number(control.dataset.quantum),maximum=Number(control.dataset.maximum);
  const label=control.dataset.timeLabel+' · '+timeUnit;
  control.parentElement.firstChild.textContent=label;
  control.setAttribute('aria-label',label);
  control.step=String(quantum/factor);
  control.max=String(maximum/factor);
  control.value=milliseconds===''?'':String(milliseconds/factor);
 }
function renderRecipeStepFields({fields,type,lines,index,before,timeFactor,updateTimeField,describeStep,note,applyStep,checkVcomFallback}) {
  const previous=index===null?[]:lines[index].trim().split(/\s+/).slice(1);
  fields.replaceChildren();
  const descriptions={Pattern:'Pattern · 图案',DownLoad:'DownLoad · 原始下发',Read:'Read · 读取代码文件',Save:'Save · 保存结果',Goto:'Goto · 跳转',Lv:'Lv · 亮度',Position:'Position · 移动位置',Flicker:'Flicker · 闪烁',DelayMs:'延时',Delay:'延时'};
  const heading=document.createElement('strong');
  heading.textContent=(index===null?'添加 ':'编辑 ')+(descriptions[type]||type+' 单参数扫描');
  fields.append(heading);
  const input=(tag,label)=>{
   const field=document.createElement('label'),control=document.createElement(tag);
   control.setAttribute('aria-label',label);
   field.append(label,control);fields.append(field);
   return control;
  };
  const number=(label,min,max,value)=>{
   const control=input('input',label);
   control.type='number';control.min=min;control.max=max;control.step='1';
   control.required=true;control.value=value;return control;
  };
  const duration=(label,max,quantum,milliseconds)=>{
   const control=number(label,0,max,'');
   control.dataset.timeLabel=label;
   control.dataset.maximum=max;
   control.dataset.quantum=quantum;
   updateTimeField(control,milliseconds);
   return control;
  };
  const readTime=control=>Math.round(Number(control.value)*timeFactor());
  const hint=text=>{const p=document.createElement('p');p.textContent=text;fields.append(p);};
  const actions=document.createElement('div');actions.className='pe-step-actions';
  function addApply(callback){
   const apply=document.createElement('button');apply.className='primary';
   apply.textContent=index===null?'添加到配方':'应用到当前步骤';apply.onclick=callback;
   actions.append(apply);fields.append(actions);
  }
  if(['Pattern','DownLoad','Read','Save'].includes(type)){
   const title=document.createElement('strong');title.textContent='附加参数';fields.append(title);
   if(type==='Pattern'){
    const presets=window.ElecRecipePatternPresets||[];
    const preset=input('select','图案预设');
    preset.append(new Option('自定义指令',''),...presets.map(row=>new Option(row.name,row.id)));
    const raw=input('input','图案指令（HEX）');
    const normalize=value=>value.trim().replace(/\s+/g,' ').toUpperCase();
    raw.value=previous.join(' ');
    preset.value=presets.find(row=>row.code===normalize(raw.value))?.id||'';
    const channels=document.createElement('div');channels.className='pe-pattern-channels';fields.append(channels);
    function showChannels(){
     const [kind,id,...values]=normalize(raw.value).split(' ');
     const labels=kind==='00'&&id==='00'?['R','G','B']:kind==='01'?['灰阶 / 背景']:kind==='02'?['参数 1','参数 2']:[];
     channels.replaceChildren();
     labels.forEach((label,index)=>{
      const field=document.createElement('label'),value=document.createElement('input');
      value.maxLength=2;value.value=values[index]||'';
      value.oninput=()=>{values[index]=value.value.toUpperCase();raw.value=[kind,id,...values].join(' ');};
      field.append(label,value);channels.append(field);
     });
    }
    preset.onchange=()=>{const row=presets.find(item=>item.id===preset.value);if(row)raw.value=row.code;showChannels();};
    raw.oninput=()=>{preset.value=presets.find(row=>row.code===normalize(raw.value))?.id||'';showChannels();};
    showChannels();
    addApply(()=>{
     const code=normalize(raw.value),parts=code.split(' ');
     const counts={'00':5,'01':3,'02':4,'03':2};
     if(counts[parts[0]]!==parts.length||parts.some(v=>!/^[0-9A-F]{2}$/.test(v))){note('请填写完整的 Pattern 十六进制参数。');return;}
     applyStep('Pattern '+code);
    });
    return;
   }
   const raw=input('input',type==='DownLoad'?'下发内容（HEX）':type==='Read'?'代码文件路径':'结果保存目录');
   raw.value=previous.join(' ');
   if(type==='Read'||type==='Save'){
    const browse=document.createElement('button');browse.textContent=type==='Save'?'选择目录':'选择文件';
    browse.onclick=async()=>{
     try{const reply=await native('recipe.browse',{scope:type==='Save'?'save':'read'});if(reply.path)raw.value=reply.path;}
     catch(error){note(error.message);}
    };
    fields.append(browse);
   }
   addApply(()=>{
    let value=raw.value.trim();
    if(type==='DownLoad'){
     value=value.replace(/\s+/g,'').toUpperCase();
     if(!/^(?:[0-9A-F]{2})+$/.test(value)){note('请输入完整的 HEX 字节。');return;}
    }else if(!value||/[\r\n]/.test(value)){note('请填写有效路径。');return;}
    applyStep(type+' '+value);
   });
   return;
  }
  if(type==='Lv'||type==='Flicker'||type==='Position'){
   hint(type==='Position'?'运行到此处时，提示操作员移动位置。':'运行到此处时，测量一次'+(type==='Lv'?'亮度。':'闪烁。'));
   if(index===null)addApply(()=>applyStep(type));
   return;
  }
  if(type==='Goto'){
   const target=input('select','跳到步骤');
   target.append(...lines.slice(0,before).flatMap((line,i)=>line.trim()?[new Option((i+1)+' · '+describeStep(line)[0],String(i+1))]:[]));
   if(previous[0])target.value=previous[0];
   const amount=number('重复次数',0,3000,previous[1]??'1');
   if(!target.options.length){hint('请先添加一个步骤，Goto 需要指向前面的步骤。');amount.disabled=true;return;}
   addApply(()=>{
    if(!amount.reportValidity())return;
    if(!target.value){note('请选择当前步骤之前的跳转目标。');return;}
    applyStep('Goto '+target.value+' '+Number(amount.value));
   });
   return;
  }
  if(type==='DelayMs'||type==='Delay'){
   const ms=type==='DelayMs';
   const quantum=ms?1:1000;
   const amount=duration('延时',ms?1000000:32767000,quantum,Number(previous[0]??'300')*quantum);
   addApply(()=>{if(amount.reportValidity())applyStep(type+' '+readTime(amount)/quantum);});
   return;
  }
  if(type==='Gamma'){
   const step=input('input','步长（HEX）');
   step.required=true;step.pattern='[0-9A-Fa-f]{1,2}';step.maxLength=2;step.value=previous[0]??'1';
   const delay=duration('Step Time',32767,1,Number(previous[1]??'300'));
   addApply(()=>{
    if(!step.reportValidity()||!delay.reportValidity())return;
    if(!parseInt(step.value,16)){note('步长必须大于 0。');return;}
    applyStep('Gamma '+step.value.toUpperCase()+' '+readTime(delay));
   });
   return;
  }
  hint('模块 '+type+' · 参数 '+type);
  const values=['起始（HEX）','结束（HEX）','步长（HEX）'].map((label,i)=>{
   const control=input('input',label);control.value=previous[i]??'';
   control.required=true;control.pattern='[0-9A-Fa-f]{1,2}';control.maxLength=2;return control;
  });
  const delay=duration('Step Time',32767,1,Number(previous[3]??'300'));
  const isVcom=type.toUpperCase()==='VCOM';
  hint(isVcom?'测量 · Flicker':'测量 · 亮度 Lv');
  let applyBest;
  if(isVcom){
   applyBest=input('input','扫描后下发最佳Vcom');
   applyBest.type='checkbox';
   applyBest.style.width='auto';
   applyBest.checked=previous[4]?.toLowerCase()==='true';
  }
  addApply(async()=>{
   if(![...values,delay].every(control=>control.reportValidity()))return;
   if(parseInt(values[2].value,16)===0){note('步长必须大于 0。');return;}
   const text=[type,...values.map(control=>control.value.toUpperCase()),String(readTime(delay)),...(isVcom?[String(applyBest.checked)]:previous.slice(4))].join(' ');
   if(checkVcomFallback&&!await checkVcomFallback(text))return;
   applyStep(text);
  });
 }
window.openProjectEditor=function(api){
 let tables=api.tables,product=api.selected||tables[0][0]?.[0]||'',kind=1,original='',drafts=[],dirty=false,busy=false;
 const dialog=document.createElement('dialog');
 dialog.className='project-editor';
 dialog.innerHTML='<header><h2>ElecTest2026　项目配置</h2><button data-id="maximize" aria-pressed="false">最大化</button><button data-id="close">关闭</button></header><section class="pe-project"><label for="pe-product">产品项目</label><select id="pe-product" aria-label="配置产品"></select><button data-id="create">新建项目</button><details><summary>⋯</summary><button data-id="openOther">打开其他项目配置</button><button data-id="rename">重命名项目</button><button data-id="drop">删除项目</button><button data-id="merge">合并配置</button></details><small></small></section><div class="pe-grid"><aside><nav><button data-id="codes">Code 库</button><button data-id="recipes">测试 Recipe</button><button data-id="uartCommands">项目常用指令</button></nav><div class="pe-search"><input type="search" aria-label="搜索名称"><div class="pe-search-actions"><button class="pe-template-entry" data-id="templates" hidden>从模板添加</button><button data-id="add"></button></div></div><div data-id="list"></div></aside><div class="pe-split" role="separator" aria-label="调整项目列表宽度" aria-orientation="vertical" tabindex="0"></div><main><div class="pe-editor-title"><h3 data-id="title"></h3><button data-id="delete">删除 Code</button><button type="button" data-id="deleteRecipe" hidden>删除 Recipe</button></div><div data-id="chunks"></div><div class="pe-fields"><label>显示名称 <input data-id="name"></label><label data-id="hexLabel">默认值（HEX） <input data-id="hex" placeholder="可留空"></label></div><div data-id="refs"></div><div data-id="recipeTools" hidden><label>添加步骤类型 <select data-id="newStepType" aria-label="添加步骤类型"><option value="">请选择</option><option value="multi">参数扫描</option><option value="send">下发 Code</option><option value="send-series">多步骤下发</option><option value="Pattern">Pattern · 图案</option><option value="DownLoad">DownLoad · 原始下发</option><option value="Read">Read · 读取代码文件</option><option value="Save">Save · 保存结果</option><option value="Goto">Goto · 跳转</option><option value="Lv">Lv · 亮度</option><option value="Position">Position · 移动位置</option><option value="Flicker">Flicker · 闪烁</option><option value="DelayMs">Delay · 延时</option></select></label><button data-id="moveStepUp" title="上移当前步骤">↑ 上移</button><button data-id="moveStepDown" title="下移当前步骤">↓ 下移</button><small data-id="insertHint"></small></div><nav><strong data-id="heading"></strong><div data-id="recipeViews" aria-label="配方视图" hidden><button data-id="tableView" aria-pressed="true">步骤表</button><button data-id="sourceView" aria-pressed="false">原文</button></div><button data-id="format">格式刷</button><button type="button" data-id="deleteSteps" hidden>删除步骤</button><button data-id="cancel">取消</button><button data-id="save" class="primary"></button></nav><div class="pe-step-sheet" hidden><table aria-label="配方步骤"><thead><tr><th scope="col">#</th><th scope="col">步骤</th><th scope="col">设置</th></tr></thead><tbody></tbody></table></div><div class="pe-source"><pre class="pe-line-numbers" aria-hidden="true"></pre><div class="pe-source-stack"><pre class="pe-code-ink" aria-hidden="true"></pre><textarea wrap="off" spellcheck="false" aria-label="原文"></textarea></div></div></main><div class="pe-split pe-step-split" role="separator" aria-label="调整步骤参数宽度" aria-orientation="vertical" tabindex="0" hidden></div><section id="pe-code-parameters" class="pe-step-parameters pe-code-parameters" hidden><h3>参数默认值</h3><p data-id="noParameters">此模块没有可配置参数。</p><div data-id="parameters" hidden><div></div></div></section><section id="pe-step-parameters" class="pe-step-parameters" hidden><div class="pe-step-heading"><h3>步骤参数</h3><label>时间单位 <select data-id="timeUnit" aria-label="时间单位"><option value="ms">ms</option><option value="s">s</option></select></label></div><div data-id="ordinaryStep"></div></section></div><output role="status"></output>';
 document.body.append(dialog);
 const get=id=>dialog.querySelector('[data-id="'+id+'"]'),select=dialog.querySelector('select'),search=dialog.querySelector('[type=search]'),body=dialog.querySelector('textarea'),msg=dialog.querySelector('output');
 const gutter=dialog.querySelector('.pe-line-numbers');
 const ink=dialog.querySelector('.pe-code-ink');
 const codeSource=dialog.querySelector('.pe-source');
 const stepSheet=dialog.querySelector('.pe-step-sheet');
 const stepPanel=dialog.querySelector('#pe-step-parameters');
 const stepSplit=dialog.querySelector('.pe-step-split');
 const codePanel=dialog.querySelector('.pe-code-parameters');
 const rightPanel=()=>kind===1?codePanel:stepPanel;
 let recipeView='table',selectedStep=-1,selectionAnchor=-1;
 let selectedSteps=new Set(),stepKeys=[],copiedSteps=[];
 const timeUnitPicker=get('timeUnit');
 let timeUnit='ms';
 try{if(localStorage.getItem('electest.recipe.time-unit')==='s')timeUnit='s';}catch{}
 timeUnitPicker.value=timeUnit;
 const timeFactor=()=>timeUnit==='s'?1000:1;
 const displayTime=milliseconds=>(Number(milliseconds)/timeFactor())+' '+timeUnit;
 const updateTimeField=(control,milliseconds)=>updateRecipeStepTimeField(control,milliseconds,timeUnit);
 timeUnitPicker.onchange=()=>{
  const fields=[...stepPanel.querySelectorAll('input[data-time-label]')];
  if(fields.some(field=>field.value&&!field.checkValidity())){
   timeUnitPicker.value=timeUnit;
   fields.find(field=>field.value&&!field.checkValidity()).reportValidity();
   return;
  }
  const values=fields.map(field=>field.value===''?'':Math.round(Number(field.value)*timeFactor()));
  timeUnit=timeUnitPicker.value;
  fields.forEach((field,i)=>updateTimeField(field,values[i]));
  try{localStorage.setItem('electest.recipe.time-unit',timeUnit);}catch{}
  dispatchEvent(new CustomEvent('electest-recipe-time-unit',{detail:timeUnit}));
  recipeSteps();
  const scanTime=stepPanel.querySelector('[data-scan-preview-time]');
  if(scanTime)scanTime.textContent=displayTime(scanTime.dataset.scanPreviewTime);
 };

 function scrollSource(){
  gutter.scrollTop=body.scrollTop;
  ink.scrollTop=body.scrollTop;
  ink.scrollLeft=body.scrollLeft;
 }
 function numberLines(){
  const lines=body.value.split('\n');
  gutter.textContent=lines.map((_,i)=>String(i+1).padStart(2,'0')).join('\n');
  if(kind===1){
   const marks=new Set(lines.map(line=>line.trim().toUpperCase()));
   const highlight=ElecCode.sourceHighlight(body.value);
   ink.replaceChildren();
   const fragment=document.createDocumentFragment();
   for(const [index,line] of lines.entries()){
    const marker=/^\/\/([\w\u3400-\u9fff][\w\u3400-\u9fff .-]*)$/.exec(line.trim());
    const name=marker?.[1].toUpperCase();
    const isEnd=name?.startsWith('END')&&marks.has('//'+name.slice(3));
    if(!name||(!isEnd&&!marks.has('//END'+name))){fragment.append(highlight(line,index),'\n');continue;}
    const span=document.createElement('span');
    span.className=isEnd?'pe-module-end':'pe-module-start';
    span.textContent=line+'\n';
    fragment.append(span);
   }
   ink.append(fragment);
  }else ink.replaceChildren();
  codeSource.classList.toggle('pe-has-ink',kind===1);
  scrollSource();
 }
 body.addEventListener('input',numberLines);
 body.addEventListener('scroll',scrollSource);
 const header=dialog.querySelector('header'),maximize=get('maximize');
 let position=null,drag=null;
 function placeWindow(){
  if(!position||dialog.classList.contains('pe-maximized'))return;
  const rect=dialog.getBoundingClientRect();
  position.x=Math.max(0,Math.min(position.x,innerWidth-rect.width));
  position.y=Math.max(0,Math.min(position.y,innerHeight-rect.height));
  dialog.style.setProperty('--pe-x',position.x+'px');
  dialog.style.setProperty('--pe-y',position.y+'px');
  dialog.classList.add('pe-positioned');
 }
 function toggleSize(){
  const full=dialog.classList.toggle('pe-maximized');
  maximize.textContent=full?'还原':'最大化';maximize.setAttribute('aria-pressed',String(full));
  placeWindow();
 }
 maximize.onclick=toggleSize;
 header.ondblclick=e=>{if(!e.target.closest('button'))toggleSize();};
 header.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||e.target.closest('button')||dialog.classList.contains('pe-maximized'))return;
  const rect=dialog.getBoundingClientRect();drag={x:e.clientX-rect.left,y:e.clientY-rect.top};
  header.setPointerCapture(e.pointerId);
 };
 header.onpointermove=e=>{
  if(!drag||!header.hasPointerCapture(e.pointerId))return;
  position={x:e.clientX-drag.x,y:e.clientY-drag.y};placeWindow();
 };
 header.onlostpointercapture=()=>{drag=null;};
 window.addEventListener('resize',placeWindow);
 dialog.addEventListener('close',()=>window.removeEventListener('resize',placeWindow),{once:true});
 const grid=dialog.querySelector('.pe-grid'),split=grid.querySelector('.pe-split');
 const sidebar=grid.querySelector('aside');
 function resizeSidebar(width){
  const min=stepSplit.hidden?.24:.18,max=stepSplit.hidden?.55:.34;
  const ratio=Math.max(min,Math.min(max,width/grid.clientWidth));
  grid.style.setProperty('--pe-sidebar',ratio*100+'%');
  split.setAttribute('aria-valuenow',String(Math.round(ratio*100)));
 }
 split.setAttribute('aria-valuemin','24');
 split.setAttribute('aria-valuemax','55');
 split.setAttribute('aria-valuenow','29');
 let splitterStart=null;
 split.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  splitterStart={x:e.clientX,width:sidebar.getBoundingClientRect().width};
  split.setPointerCapture(e.pointerId);
 };
 split.onpointermove=e=>{
  if(splitterStart&&split.hasPointerCapture(e.pointerId))
   resizeSidebar(splitterStart.width+e.clientX-splitterStart.x);
 };
 split.onlostpointercapture=()=>{splitterStart=null;};
 split.onkeydown=e=>{
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
  e.preventDefault();
  resizeSidebar(sidebar.getBoundingClientRect().width+(e.key==='ArrowRight'?20:-20));
 };
 function updateStepSplit(){
  if(stepSplit.hidden||!grid.clientWidth)return;
  stepSplit.setAttribute('aria-valuemin',String(Math.ceil(225/grid.clientWidth*100)));
  stepSplit.setAttribute('aria-valuenow',String(Math.round(rightPanel().offsetWidth/grid.clientWidth*100)));
 }
 function resizeStepPanel(width){
  if(!grid.clientWidth)return;
  const ratio=Math.min(.38,Math.max(225/grid.clientWidth,width/grid.clientWidth));
  grid.style.setProperty('--pe-step-width',ratio*100+'%');
  updateStepSplit();
 }
 stepSplit.setAttribute('aria-controls',stepPanel.id);
 stepSplit.setAttribute('aria-valuemax','38');
 let stepDrag=null;
 stepSplit.onpointerdown=event=>{
  if(!event.isPrimary||event.button!==0)return;
  stepDrag={x:event.clientX,width:rightPanel().getBoundingClientRect().width};
  stepSplit.setPointerCapture(event.pointerId);
 };
 stepSplit.onpointermove=event=>{
  if(stepDrag&&stepSplit.hasPointerCapture(event.pointerId))
   resizeStepPanel(stepDrag.width+stepDrag.x-event.clientX);
 };
 stepSplit.onlostpointercapture=()=>{stepDrag=null;};
 stepSplit.onkeydown=event=>{
  if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
  event.preventDefault();
  resizeStepPanel(rightPanel().getBoundingClientRect().width+(event.key==='ArrowLeft'?20:-20));
 };
 const stepSizeObserver=new ResizeObserver(updateStepSplit);
 stepSizeObserver.observe(stepPanel);
 stepSizeObserver.observe(codePanel);
 dialog.addEventListener('close',()=>stepSizeObserver.disconnect(),{once:true});
 const items=()=>tables[kind].filter(row=>row[0]===product);
 const refs=text=>text.split(/[;；]/).map(s=>s.trim()).filter(Boolean);
 const note=text=>msg.textContent=text;
 const pendingEdits=new Map();
 const draftKey=(name=original)=>JSON.stringify([product,kind,name]);
 function keepDraft(){
  if(!dirty)return;
  const row=editorRow();
  if(kind===1&&parameterDraft.length)row.push(JSON.stringify(parameterDraft));
  const rows=drafts.slice();
  if(rows.length)rows[chunk]=row;
  pendingEdits.set(draftKey(),{row,rows,chunk});
 }
 const confirmClose=()=>!(dirty||pendingEdits.size)||ElecConfirm(
  '关闭后，未保存的草稿会丢失。是否关闭？',
  {title:'关闭项目配置',cancel:'继续编辑',submit:'关闭并丢弃',danger:true}
 );
 const discard=()=>!dirty||ElecConfirm('本次修改还没有保存。放弃后，这些修改将丢失。',{
  title:'放弃未保存的更改？',cancel:'继续编辑',submit:'放弃更改',danger:true
 });
 function button(parent,label,fn,active=false){const el=document.createElement('button');el.textContent=label;el.onclick=fn;el.setAttribute('aria-pressed',String(active));parent.append(el);return el;}
 function action(id,fn){get(id).onclick=async()=>{if(busy)return;try{await fn();}catch(e){note(e.message);}};}
 let parameterDraft=[];
 const projectsKeepingLastVcom=new Set();
 function codeDefinitions(){
  return ElecCode.definitions(body.value,JSON.stringify(parameterDraft),get('hex').value.trim().toUpperCase());
 }
 function drawParameters(){
  const details=get('parameters'),content=details.querySelector('div');
  if(kind!==1){details.hidden=true;return;}
  let parsed;
  try{parsed=codeDefinitions();}catch(e){note(e.message);return;}
  const axes=parsed.flatMap(d=>Object.entries(d.values).map(([key,config])=>({module:d.module,key,config})));
  const scoped=ElecCode.isScoped(ElecCode.parse(body.value));
  details.hidden=!axes.length;get('noParameters').hidden=!!axes.length;get('hexLabel').hidden=true;
  content.replaceChildren();
  for(const {module,key,config} of axes){
   const row=document.createElement('div'),value=document.createElement('input'),options=document.createElement('input');
   row.className='pe-parameter-row';
   row.append(module+' / '+key+' ',value);value.value=config.value;
   value.placeholder='默认值（HEX）';value.maxLength=2;value.setAttribute('aria-label',module+' / '+key+' 默认值');
   options.value=config.options.join(', ');options.placeholder='允许档位，例如 00, 30, 20';
   options.setAttribute('aria-label',module+' / '+key+' 档位');
   function update(){
    let group=parameterDraft.find(d=>d.module===module);
    if(!group){group={module,values:Object.create(null)};parameterDraft.push(group);}
    group.values[key]={value:value.value.trim().toUpperCase(),options:options.value.split(/[\s,，]+/).filter(Boolean).map(v=>v.toUpperCase().padStart(2,'0'))};
    if(!scoped&&axes.length===1)get('hex').value=value.value;
   }
   value.oninput=options.oninput=update;
   row.append(options);content.append(row);
  }
 }
 function editorRow(){
  return [product,get('name').value,kind===1?get('hex').value:[...get('refs').querySelectorAll(':checked')].map(el=>el.value).join('; '),body.value];
 }
 function current(){
  const row=editorRow();
  row[1]=row[1].trim();
  if(kind===1)row[2]=row[2].trim().toUpperCase();
  if(kind===1&&parameterDraft.length)row.push(JSON.stringify(codeDefinitions()));
  return row;
 }
 function referencedCode(){
  const chosen=[...get('refs').querySelectorAll(':checked')].map(el=>el.value);
  return tables[1].filter(row=>row[0]===product&&chosen.includes(row[1]));
 }
 function needsVcomFallback(text,code){
  const line=text.trim(),scoped=ElecCode.readStep(line),legacy=ElecCode.readLegacyScan(line);
  const [name,...args]=line.split(/\s+/);
  let labels=[];
  if(scoped?.metric==='Flicker'&&!scoped.applyBest)
   labels=(scoped.labels||[]).filter(label=>typeof label==='string'&&/^VCOM\//i.test(label));
  else if((name.toUpperCase()==='VCOM'&&args.length>=4&&args[4]?.toLowerCase()!=='true')||
   (legacy?.metric==='Flicker'&&legacy.axes.includes('VCOM')))labels=['VCOM/VCOM'];
  if(!labels.length)return false;
  const defaults=new Set(code.flatMap(row=>ElecCode.definitions(row[3],row[4],row[2]))
   .filter(({module})=>module.toUpperCase()==='VCOM')
   .flatMap(({values})=>Object.entries(values).filter(([,parameter])=>parameter.value)
    .map(([key])=>'VCOM/'+key)));
  return labels.some(label=>!defaults.has(label.toUpperCase()));
 }
 async function confirmVcomFallback(){
  if(projectsKeepingLastVcom.has(product))return true;
  const accepted=await ElecConfirm('当前项目缺少默认 Vcom。未勾选「下发最佳 Vcom」时，扫描结束后会保留末点值。确认后可继续编写此项目的 Recipe。',
   {title:'未设置默认 Vcom',submit:'确定'});
  if(accepted)projectsKeepingLastVcom.add(product);
  return accepted;
 }
 function showRecipeView(view){
  closeStepMenu();
  if(kind===2){
   const convert=view==='source'?ElecCode.showSingleScan:ElecCode.compileSingleScan;
   const next=body.value.split('\n').map(convert).join('\n');
   if(next!==body.value){body.value=next;numberLines();if(view==='table')recipeSteps();}
  }
  recipeView=view;
  const isRecipe=kind===2,table=isRecipe&&view==='table';
  get('recipeViews').hidden=!isRecipe;
  get('tableView').setAttribute('aria-pressed',String(table));
  get('sourceView').setAttribute('aria-pressed',String(isRecipe&&!table));
  get('heading').hidden=isRecipe;
  get('deleteSteps').hidden=!table;
  stepSheet.hidden=!table;
  codeSource.hidden=table;
  stepPanel.hidden=!table;
  codePanel.hidden=isRecipe;
  stepSplit.hidden=isRecipe&&!table;
  stepSplit.setAttribute('aria-controls',rightPanel().id);
  stepSplit.setAttribute('aria-label',isRecipe?'调整步骤参数宽度':'调整 Code 参数宽度');
  updateStepSplit();
  split.setAttribute('aria-valuemin',stepSplit.hidden?'24':'18');
  split.setAttribute('aria-valuemax',stepSplit.hidden?'55':'34');
  split.setAttribute('aria-valuenow',String(Math.round(sidebar.offsetWidth/grid.clientWidth*100)));
  get('recipeTools').hidden=!table;
  if(table)showSelectedParameters();
  else scrollSource();
 }
 function bestVcomText(enabled){return enabled?'下发最佳 Vcom':'恢复 Panel 默认 Vcom（未设则保留末点）';}
 function scanWritebackText(scan){
  if(scan.metric!=='Flicker'||!scan.labels?.some(label=>/^VCOM\//i.test(label)))return '';
  const axes=scan?.settings?.axes?.filter(axis=>axis.selected);
  return scan.applyBest&&axes?.length>1?'下发 Flicker 最佳整组参数':bestVcomText(scan.applyBest===true);
 }
 function describeSingleScan(scan,time,setting){
  const summary=ElecCode.singleScanSummary(scan);
  if(!summary)return null;
  const {name,range,spacing}=summary;
  return [name+' 单参数扫描',[range,spacing,displayTime(time),scan.metric==='Lv'||!setting?scan.metric:'',setting].filter(Boolean).join(' · ')];
 }
 function describeStep(line){
  const step=ElecCode.readStep(line);
  if(step&&Array.isArray(step.modules)&&Array.isArray(step.values)){
   const type=step.metric==='-'?'下发 Code':'参数扫描';
   const subject=[...step.modules,...(step.gray!=='-'?['图案灰阶']:[])].join(' + ');
   if(step.needsCode)return [type,[subject,ElecCode.singleScanCodeRange(step),'待补齐 Code'].filter(Boolean).join(' · ')];
   if(step.metric==='-')return [type,ElecCode.downloadSummary(step)];
   const setting=scanWritebackText(step);
   return describeSingleScan(step,step.time,setting)??[type,[subject,ElecCode.singleScanCodeRange(step),step.values.length+' 点',step.metric,displayTime(step.time),setting].filter(Boolean).join(' · ')];
  }
  const serial=ElecCode.readSerialDownload(line);
  if(serial)return ['下发 Code',ElecCode.serialDownloadSummary(serial.hex)+' · 等待 '+displayTime(serial.time)];
  const [name,...args]=line.trim().split(/\s+/);
  if(name==='DelayMs')return ['延时',displayTime(args[0])];
  if(name==='Delay')return ['延时',displayTime(Number(args[0])*1000)];
  if(name==='Goto')return ['Goto · 跳转','第 '+args[0]+' 步 · 重复 '+args[1]+' 次'];
  if(name==='Lv'||name==='Flicker')return [name==='Lv'?'Lv · 测亮度':'Flicker · 测闪烁','测量一次'];
  if(name==='Position')return ['Position · 移动位置','运行时提示移动位置'];
  if(name==='Pattern')return ['图案',args.join(' ')];
  if(name==='DownLoad')return ['下发 Code',ElecCode.serialDownloadSummary(args.join(' '))];
  if(name==='MultiScan'&&args.length>=5){
   const scan=ElecCode.readLegacyScan(line.trim());
   const setting=scan?.metric==='Flicker'&&scan.axes.includes('VCOM')?bestVcomText(false):'';
   return describeSingleScan(scan,args[0],setting)??['多参数扫描',[args[3],args[4].split(';').length+' 点',args[1],displayTime(args[0]),setting].filter(Boolean).join(' · ')];
  }
  if(/^(CKH|CKV|VGH|VGL|VCOM)$/i.test(name)&&args.length>=4){
   const summary=args[0]+' → '+args[1]+' · 步长 '+args[2]+' · '+displayTime(args[3]);
   return [name+' 单参数扫描',name.toUpperCase()==='VCOM'?summary+' · '+bestVcomText(args[4]?.toLowerCase()==='true'):summary];
  }
  return [name,args.join(' ')];
 }
 const ordinaryTypes=new Set(['Pattern','DownLoad','Read','Save','Goto','Lv','Flicker','DelayMs','Delay','Position','CKH','CKV','VGH','VGL','VCOM']);
 function previewTable(title,labels,rows){
  const wrap=document.createElement('div'),table=document.createElement('table');
  wrap.className='pe-point-preview';wrap.tabIndex=0;wrap.setAttribute('aria-label',title);
  const header=table.createTHead().insertRow();
  for(const name of labels){
   const cell=document.createElement('th');cell.scope='col';cell.textContent=name;header.append(cell);
  }
  const body=table.createTBody();
  for(const values of rows){
   const row=body.insertRow();
   for(const value of values)row.insertCell().textContent=value;
  }
  wrap.append(table);
  return wrap;
 }
 function showPointPreview(fields,line){
  const points=ElecCode.pointData(line);
  if(!points)return;
  const heading=document.createElement('strong');
  heading.textContent='测点表 · '+points.rows.length+' 点';
  fields.append(heading,previewTable('扫描测点预览',['测点',...points.labels],points.rows.map((values,i)=>[i+1,...values])));
 }
 function showScanConfig(fields,scan,legacy){
  const settings=scan?.settings;
  const configuration=settings?.mode||legacy?.mode;
  const mode=configuration==='自动遍历'?'指定组合':configuration;
  const pattern=(scan&&scan.gray!=='-'||legacy?.axes.some(axis=>axis.endsWith('灰阶')))?(settings?.pattern||legacy?.pattern):'';
  const time=scan?.time??legacy.delay;
  const metric=scan?.metric??legacy.metric;
  const rows=[
   ['步骤',scan?.modules?.length?scan.modules.join(' + '):'参数扫描',''],
   ['测量',metric==='Lv'?'亮度 Lv':metric,''],
   ['Step Time',displayTime(time),'']
  ];
  const writeback=scanWritebackText(scan);
  if(writeback)rows.push(['扫描结束',writeback,'']);
  if(mode)rows.push(['配置方式',mode,'']);
  if(pattern)rows.push(['图案',pattern,'']);
  const axes=settings?.axes?.filter(axis=>axis.selected)||[];
  const active=new Set(axes.map(axis=>axis.gray?'灰阶':axis.block+'/'+axis.name));
  const parameterTables=mode==='分段扫描'&&settings?.segments?.length?settings.segments:[axes];
  parameterTables.forEach((table,index)=>{
   const tableMode=Array.isArray(table)?(mode==='分段扫描'?'按行嵌套':mode):table.mode;
   const parameters=tableMode==='指定组合'?axes:Array.isArray(table)?table:table.axes;
   if(mode==='分段扫描')rows.push(['参数表 '+(index+1),tableMode,'']);
   for(const axis of parameters){
    const name=axis.gray?'灰阶':axis.block+'/'+axis.name;
    let value=axis.start+' → '+axis.end+' · 步长 '+axis.step;
    if(axis.kind==='固定')value=axis.start;
    if(axis.kind==='序列')value=axis.sequence;
    const specified=tableMode==='指定组合';
    const relative=axis.kind==='相对增减';
    rows.push([name,specified?'指定组合':relative?'扫描':axis.kind,specified||relative?'见测点表':value]);
   }
  });
  for(const [i,name] of (scan?.labels??legacy?.axes??[]).entries()){
   if(active.has(name))continue;
   const values=scan?.values?.map(point=>point.slice(i*2,i*2+2));
   const fixed=values?.length&&values.every(value=>value===values[0]);
   rows.push([name,fixed?'固定值':'见测点表',fixed?values[0]:'']);
  }
  const title=document.createElement('strong');title.textContent='配置表';
  const table=previewTable('扫描配置表',['项目 / 参数','方式 / 值','设置'],rows);
  table.classList.add('pe-scan-config');
  table.querySelector('tbody').rows[2].cells[1].dataset.scanPreviewTime=time;
  fields.append(title,table);
 }
 function showSelectedParameters(){
  const fields=get('ordinaryStep');
  const line=body.value.split('\n')[selectedStep]?.trim();
  const type=line?.split(/\s+/)[0];
  if(type&&ordinaryTypes.has(type)){
   configureOrdinaryStep(type,selectedStep);
   showPointPreview(fields,line);
   return;
  }
  const hint=document.createElement('p');
  hint.textContent=line?describeStep(line).join(' · '):'选择步骤，或添加一个新步骤。';
  fields.replaceChildren(hint);
  if(line){
   const scan=ElecCode.readStep(line);
   const legacy=ElecCode.readLegacyScan(line);
   if(scan&&scan.metric!=='-'||legacy){
    fields.replaceChildren();
    showScanConfig(fields,scan,legacy);
   }
   const edit=document.createElement('button');
   edit.textContent=ElecCode.readStep(line)?'打开参数设置':'定位原文';
   edit.onclick=editSelectedStep;
   fields.append(edit);
   showPointPreview(fields,line);
  }
 }
 function editSelectedStep(){
  const lines=body.value.split('\n');
  const line=lines[selectedStep];
  if(!line?.trim())return;
  if(ElecCode.readSerialDownload(line))configureStep('send',selectedStep);
  else if(ElecCode.readStep(line))configureStep('multi',selectedStep);
  else if(ordinaryTypes.has(line.trim().split(/\s+/)[0]))showSelectedParameters();
  else{
   showRecipeView('source');
   const visible=body.value.split('\n');
   const start=visible.slice(0,selectedStep).reduce((offset,text)=>offset+text.length+1,0);
   body.focus();
   body.setSelectionRange(start,start+visible[selectedStep].length);
   body.scrollTop=Math.max(0,(selectedStep-2)*parseFloat(getComputedStyle(body).lineHeight));
  }
 }
 function selectOnlyStep(index){
  selectedStep=selectionAnchor=index;
  selectedSteps=new Set(index<0?[]:[index]);
 }
 function resetStepClipboard(){
  selectOnlyStep(-1);
  stepKeys=[];
  copiedSteps=[];
  closeStepMenu();
 }
 function stepKey(index){
  return stepKeys[index]??=Symbol();
 }
 function selectTableStep(index,event){
  if(event?.shiftKey&&selectionAnchor>=0){
   const first=Math.min(selectionAnchor,index),last=Math.max(selectionAnchor,index);
   selectedSteps=new Set(body.value.split('\n').flatMap((line,i)=>line.trim()&&i>=first&&i<=last?[i]:[]));
  }else if(event?.ctrlKey||event?.metaKey){
   if(selectedSteps.has(index))selectedSteps.delete(index);
   else selectedSteps.add(index);
   selectionAnchor=index;
  }else{
   selectOnlyStep(index);
  }
  selectedStep=selectedSteps.has(index)?index:[...selectedSteps].at(-1)??-1;
  get('newStepType').value='';
  for(const row of stepSheet.querySelectorAll('tbody tr'))
   row.classList.toggle('selected',selectedSteps.has(Number(row.dataset.stepIndex)));
  updateStepActions();showSelectedParameters();
 }
 function jumpReference(text){
  return /^(\s*Goto[ \t]+)([0-9]+)(?=[ \t])/i.exec(text);
 }
 function copySteps(){
  const rows=stepRows();
  const chosen=[...selectedSteps].sort((a,b)=>a-b);
  if(!chosen.length)return;
  copiedSteps=chosen.map(index=>{
   const row=rows[index];
   const jump=jumpReference(row.text);
   const target=jump?Number(jump[2])-1:-1;
   const targetKey=target>=0&&target<index&&rows[target]?.text.trim()?rows[target].key:null;
   return {text:row.text,key:row.key,targetKey};
  });
  note('已复制 '+copiedSteps.length+' 步');
 }
 function pasteSteps(){
  if(!copiedSteps.length)return;
  const index=insertionIndex();
  const rows=body.value?stepRows():[];
  const newKeys=new Map(copiedSteps.map(step=>[step.key,Symbol()]));
  const additions=copiedSteps.map(step=>({text:step.text,original:null,key:newKeys.get(step.key),
   jumpTo:newKeys.get(step.targetKey)??step.targetKey}));
  rows.splice(index,0,...additions);
  if(!applyStepOrder(rows))return;
  selectedSteps=new Set(additions.map((_,offset)=>index+offset));
  selectionAnchor=index;selectedStep=index+additions.length-1;
  refreshSteps();
  stepSheet.querySelector('[data-step-index="'+selectedStep+'"]')?.focus();
  note('已粘贴 '+additions.length+' 步');
 }
 function closeStepMenu(){
  stepMenu.hidden=true;
 }
 function openStepMenu(x,y){
  copyStepButton.disabled=!selectedSteps.size;
  pasteStepButton.disabled=!copiedSteps.length;
  stepMenu.hidden=false;
  stepMenu.style.left=Math.max(0,Math.min(x,innerWidth-stepMenu.offsetWidth-8))+'px';
  stepMenu.style.top=Math.max(0,Math.min(y,innerHeight-stepMenu.offsetHeight-8))+'px';
  (copyStepButton.disabled?pasteStepButton:copyStepButton).focus();
 }
 const stepMenu=document.createElement('div');
 stepMenu.className='pe-step-context';
 stepMenu.hidden=true;
 stepMenu.setAttribute('role','menu');
 stepMenu.setAttribute('aria-label','步骤操作');
 function stepMenuAction(label,handler){
  const item=document.createElement('button');
  item.type='button';item.textContent=label;item.setAttribute('role','menuitem');
  item.onclick=()=>{
   closeStepMenu();
   stepSheet.querySelector('[data-step-index="'+selectedStep+'"]')?.focus();
   handler();
  };
  stepMenu.append(item);
  return item;
 }
 const copyStepButton=stepMenuAction('复制步骤',copySteps);
 const pasteStepButton=stepMenuAction('粘贴步骤',pasteSteps);
 dialog.append(stepMenu);
 dialog.addEventListener('pointerdown',event=>{if(!stepMenu.contains(event.target))closeStepMenu();});
 stepMenu.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
   event.preventDefault();event.stopPropagation();closeStepMenu();
   stepSheet.querySelector('[data-step-index="'+selectedStep+'"]')?.focus();
  }else if(event.key==='ArrowUp'||event.key==='ArrowDown'){
   event.preventDefault();
   const other=document.activeElement===copyStepButton?pasteStepButton:copyStepButton;
   if(!other.disabled)other.focus();
  }
 });
 stepSheet.addEventListener('contextmenu',event=>{
  if(busy||!(event.target instanceof HTMLElement))return;
  const row=event.target.closest('tbody tr');
  if(!row)return;
  event.preventDefault();window.getSelection()?.removeAllRanges();
  const index=Number(row.dataset.stepIndex);
  if(!selectedSteps.has(index))selectTableStep(index);
  else{selectedStep=index;updateStepActions();showSelectedParameters();}
  openStepMenu(event.clientX,event.clientY);
 });
 stepSheet.addEventListener('keydown',event=>{
  if(busy)return;
  if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){
   const row=event.target.closest('tbody tr');
   if(!row)return;
   event.preventDefault();
   const index=Number(row.dataset.stepIndex);
   if(!selectedSteps.has(index))selectTableStep(index);
   else{selectedStep=index;updateStepActions();showSelectedParameters();}
   const box=row.getBoundingClientRect();openStepMenu(box.left+16,box.bottom);
  }else if((event.ctrlKey||event.metaKey)&&!event.altKey){
   const key=event.key.toLowerCase();
   if(key==='c'){event.preventDefault();copySteps();}
   if(key==='v'){event.preventDefault();pasteSteps();}
  }
 });
 function recipeSteps(){
  if(kind!==2)return;
  const tbody=stepSheet.querySelector('tbody');
  tbody.replaceChildren();
  const lines=body.value.split('\n');
  if(!lines[selectedStep]?.trim())selectOnlyStep(-1);
  for(const [index,line] of lines.entries()){
   if(!line.trim())continue;
   const row=tbody.insertRow();
   row.tabIndex=0;
   row.dataset.stepIndex=index;
   row.classList.toggle('selected',selectedSteps.has(index));
   for(const text of [String(index+1),...describeStep(line)])row.insertCell().textContent=text;
   row.onclick=event=>selectTableStep(index,event);
   row.ondblclick=event=>{
    if(event.shiftKey||event.ctrlKey||event.metaKey)return;
    selectTableStep(index);editSelectedStep();
   };
   row.onkeydown=event=>{
    if(event.key==='Enter'){event.preventDefault();selectTableStep(index);editSelectedStep();}
    else if(event.key===' '){event.preventDefault();selectTableStep(index,event);}
   };
  }
  updateStepActions();
 }
 function neighboringStep(direction){
  const lines=body.value.split('\n');
  for(let i=selectedStep+direction;i>=0&&i<lines.length;i+=direction)if(lines[i].trim())return i;
  return -1;
 }
 function updateStepActions(){
  get('deleteSteps').disabled=!selectedSteps.size;
  get('moveStepUp').disabled=selectedStep<0||neighboringStep(-1)<0;
  get('moveStepDown').disabled=selectedStep<0||neighboringStep(1)<0;
  get('insertHint').textContent=selectedStep<0?'添加到配方末尾':'新步骤插在第 '+(selectedStep+1)+' 步之后';
 }
 function applyStepOrder(rows){
  const positions=new Map(rows.map((row,i)=>[row.original,i]));
  const keyPositions=new Map(rows.map((row,i)=>[row.key,i]));
  for(const [i,row] of rows.entries()){
   const target=jumpReference(row.text);
   if(!target)continue;
   const copied='jumpTo' in row;
   let next;
   if(copied)next=row.jumpTo?keyPositions.get(row.jumpTo):undefined;
   else{
    const originalTarget=Number(target[2])-1;
    if(row.original===null||originalTarget<0||originalTarget>=row.original)continue;
    next=positions.get(originalTarget);
   }
   if(next===undefined||next>=i){
    note('此操作会让 Goto 找不到前面的目标步骤，请先检查跳转目标。');
    return false;
   }
   row.text=target[1]+(next+1)+row.text.slice(target[0].length);
  }
  body.value=rows.map(row=>row.text).join('\n');
  stepKeys=rows.map(row=>row.key??Symbol());
  return true;
 }
 function stepRows(){
  return body.value.split('\n').map((text,original)=>({text,original,key:stepKey(original)}));
 }
 function refreshSteps(){
  markDirty();numberLines();recipeSteps();showRecipeView('table');note('');
 }
 function moveStep(direction){
  const next=neighboringStep(direction);
  if(selectedStep<0||next<0)return;
  const rows=stepRows();
  [rows[selectedStep],rows[next]]=[rows[next],rows[selectedStep]];
  if(applyStepOrder(rows)){selectOnlyStep(next);refreshSteps();}
 }
 function deleteSelectedSteps(){
  if(kind!==2||recipeView!=='table'||!selectedSteps.size)return;
  const first=Math.min(...selectedSteps);
  const rows=stepRows().filter(row=>!selectedSteps.has(row.original));
  if(!applyStepOrder(rows))return;
  const next=rows.findIndex(row=>row.original>first&&row.text.trim());
  selectOnlyStep(next>=0?next:rows.findLastIndex(row=>row.text.trim()));
  refreshSteps();
 }
 function insertionIndex(){
  return selectedStep<0?body.value.split('\n').findLastIndex(line=>line.trim())+1:selectedStep+1;
 }
 function writeStep(text,index=null){
  if(index===null){
   const rows=body.value?stepRows():[];
   index=insertionIndex();
   rows.splice(index,0,{text,original:null});
   if(!applyStepOrder(rows))return;
  }else{
   const lines=body.value.split('\n');
   lines[index]=text;
   body.value=lines.join('\n');
  }
  selectOnlyStep(index);
  refreshSteps();
 }
 function configureOrdinaryStep(type,index=null){
  renderRecipeStepFields({fields:get('ordinaryStep'),type,lines:body.value.split('\n'),index,before:index??insertionIndex(),
   timeFactor,updateTimeField,describeStep,note,applyStep(text){
    writeStep(text,index);
    get('newStepType').value='';note('');
    if(needsVcomFallback(text,referencedCode()))note('未设置默认 Vcom，扫描结束后保留末点值。');
   },async checkVcomFallback(text){
    return !needsVcomFallback(text,referencedCode())||await confirmVcomFallback();
   }});
 }
 function configureStep(mode,index=null){
  const lines=body.value.split('\n');
  const saved=index===null?null:ElecCode.readStep(lines[index]);
  const serial=index===null?null:ElecCode.readSerialDownload(lines[index]);
  const code=referencedCode();
  const script=api.combine(code);
  window.openVariableScan({kind:saved?.metric==='-'?'send':mode,saved,serialHex:serial?.hex,serialTime:serial?.time,product,timeUnit,script:saved?.settings?.script??script,
   definitions:saved?.settings?.definitions??code.flatMap(row=>ElecCode.definitions(row[3],row[4],row[2])),
   save:async text=>{
    if(Array.isArray(text)){
     const rows=body.value?stepRows():[], start=insertionIndex();
     rows.splice(start,0,...text.map(line=>({text:line,original:null})));
     if(rows.reduce((length,row)=>length+row.text.length+1,-1)>200000){
      note('配方过长，请减少下发步骤。');return false;
     }
     if(!applyStepOrder(rows))return false;
     selectOnlyStep(start);refreshSteps();
     return true;
    }
    const fallback=needsVcomFallback(text,code);
    if(fallback&&!await confirmVcomFallback())return false;
    writeStep(text,index);
    if(fallback)note('未设置默认 Vcom，扫描结束后保留末点值。');
    return true;
   }});
 }
 function draw(row){
  get('name').value=row[1];get('hex').value=kind===1?row[2]:'';body.value=row[3];parameterDraft=kind===1&&row[4]?JSON.parse(row[4]):[];numberLines();drawParameters();get('recipeTools').hidden=kind!==2;get('newStepType').value='';resetStepClipboard();recipeSteps();showRecipeView(recipeView);
  const refBox=get('refs');refBox.replaceChildren();
  if(kind===2){
   refBox.append('引用的 Code ');
   for(const item of tables[1].filter(r=>r[0]===product)){
    const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.value=item[1];box.checked=refs(row[2]).includes(item[1]);label.append(box,item[1]);refBox.append(label);
   }
  }
 }
 function list(){const box=get('list');box.replaceChildren();
  for(const row of items().filter(r=>r[1].toLowerCase().includes(search.value.toLowerCase()))){
   const item=button(box,row[1],()=>{
    if(busy||row[1]===original)return;
    keepDraft();show(row,true);
   },row[1]===original);
   const icon=document.createElement('span');
   icon.className=kind===1?'pe-list-icon pe-list-code':'pe-list-icon pe-list-recipe';
   icon.setAttribute('aria-hidden','true');
   item.prepend(icon);
   if(pendingEdits.has(draftKey(row[1]))||row[1]===original&&dirty)addDraftMarker(item);
  }
  if(pendingEdits.has(draftKey(''))||!original&&dirty){
   const item=button(box,'新建草稿',()=>{
    if(busy||!original)return;
    keepDraft();show(undefined,true);
   },!original);
   addDraftMarker(item);
  }
 }
 function addDraftMarker(item){
  const marker=document.createElement('small');
  marker.className='pe-draft-marker';
  marker.textContent='修改中';
  marker.setAttribute('aria-hidden','true');
  item.setAttribute('aria-description','修改中');
  item.append(marker);
 }
 function markDirty(){
  if(dirty)return;
  dirty=true;list();
 }
 function updateSaveLabel(){
  if(drafts.length)return;
  const type=kind===1?'Code':'Recipe';
  get('save').textContent=(original&&get('name').value.trim()!==original?'另存为新 ':'保存 ')+type;
 }
 function show(row,restoreDraft=false){
  select.replaceChildren(...tables[0].map(([name])=>new Option(name,name)));select.value=product;
  get('codes').setAttribute('aria-pressed',String(kind===1));get('recipes').setAttribute('aria-pressed',String(kind===2));
  const type=kind===1?'Code':'Recipe';search.placeholder='搜索 '+type;get('title').textContent=(row?'编辑 ':'新建 ')+type;get('add').textContent='＋ 新建 '+type;get('save').textContent='保存 '+type;
  get('heading').textContent=kind===1?'脚本原文':'Recipe 原文';get('hexLabel').hidden=kind!==1;
  original=row?.[1]||'';drafts=[];get('chunks').replaceChildren();dirty=false;note('');
  get('delete').hidden=kind===2;get('deleteRecipe').hidden=kind!==2;
  const draft=restoreDraft?pendingEdits.get(draftKey()):null;
  if(draft?.rows.length)batch(draft.rows.slice(),draft.chunk);
  else{
   draw(draft?.row||row||[product,'','','']);
   if(draft){dirty=true;updateSaveLabel();}
  }
  list();get('delete').disabled=get('deleteRecipe').disabled=!original;get('drop').disabled=get('rename').disabled=!product;
  dialog.querySelector('main').inert=!product;get('add').disabled=!product;get('templates').hidden=kind!==2;
  get('add').title=kind===1?'右键选择 Code 模板':'';
 }
 let chunk=0;
 function batch(rows,index=0){
  drafts=rows;chunk=index;original='';dirty=true;draw(rows[index]);get('delete').disabled=get('deleteRecipe').disabled=true;
  const box=get('chunks');box.replaceChildren();box.append('已识别 '+rows.length+' 项 ');
  rows.forEach((r,i)=>button(box,r[1],()=>{drafts[chunk]=current();chunk=i;draw(drafts[i]);[...box.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));},i===index));
  get('save').textContent='保存 '+rows.length+' 项';list();
 }
 function blocks(text){
  const lines=text.replace(/\r\n?/g,'\n').split('\n'),rows=[];let name='',begin=0,outside=false;
  for(const [i,line] of lines.entries()){
   const mark=line.trim().match(/^\/\/(END)?(CKH|CKV|VGH|VGL|VCOM|EQ)$/i);
   if(!mark){if(!name&&line.trim())outside=true;continue;}
   const key=mark[2].toUpperCase();
   if(mark[1]){
    if(name!==key)throw Error('第 '+(i+1)+' 行结束标记不匹配。');
    rows.push([product,key,'',lines.slice(begin,i+1).join('\n')]);name='';
   }else{if(name)throw Error(name+' 缺少结束标记。');name=key;begin=i;}
  }
  if(name)throw Error(name+' 缺少结束标记。');
  if(outside&&rows.length>1)throw Error('段外还有脚本，请先核对。');
  return outside?[]:rows;
 }
 function recipeRows(text){
  // Spreadsheet TSV allows quoted cells with embedded line breaks and doubled quotes.
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
   const c=text[i];
   if(c==='"'&&(quoted||!cell)){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
   else if(!quoted&&(c==='\t'||c==='\n')){row.push(cell);cell='';if(c==='\n'){rows.push(row);row=[];}}
   else cell+=c;
  }
  row.push(cell);rows.push(row);
  return !quoted&&rows.every(r=>r.length===2&&r.every(s=>s.trim()))?rows.map(([n,b])=>[product,n.trim(),'',b]):[];
 }
 body.onpaste=async e=>{
  const text=e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n').trim();
  try{const rows=kind===1?blocks(text):recipeRows(text);
   if(rows.length>1){e.preventDefault();if(!dirty||await ElecConfirm('用粘贴的内容替换当前草稿？'))batch(rows);}
  }catch(err){note(err.message);}
 };
 async function write(next,nextProduct=product){
  busy=true;dialog.querySelector('.pe-grid').inert=true;dialog.querySelector('.pe-project').inert=true;
  try{await api.save(next,nextProduct);tables=next;product=nextProduct;}
  finally{busy=false;dialog.querySelector('.pe-grid').inert=false;dialog.querySelector('.pe-project').inert=false;}
 }
 function openTemplates(){
  const standard=[
   ['', '亮度 Lv', '', 'DelayMs 300\nLv'],
   ['', '闪烁 Flicker', '', 'DelayMs 300\nFlicker'],
   ['', '纯色灰亮度', '', 'Pattern 00 00 7F 7F 7F\nDelayMs 300\nLv'],
   ['', '定位后测亮度', '', 'Position\nDelayMs 300\nLv']
  ];
  const modal=document.createElement('dialog');
  modal.className='project-editor pe-template-dialog';
  modal.innerHTML='<header><h2>从模板添加 Recipe</h2><button data-close>关闭</button></header><section><label>模板来源 <select></select></label><button data-all>全选可添加项</button><div class="pe-template-bindings"></div><div class="pe-template-list"></div></section><footer><span role="status"></span><button class="primary" data-apply>添加到当前项目</button></footer>';
  const find=selector=>modal.querySelector(selector);
  const source=find('select'),list=find('.pe-template-list'),bindings=find('.pe-template-bindings'),status=find('[role=status]'),apply=find('[data-apply]');
  const sources=[...new Set(tables[2].map(row=>row[0]))];
  source.append(new Option('基础测试',''),...sources.map(name=>new Option(name,name)));
  const names=new Set(items().map(row=>row[1]));
  const codes=tables[1].filter(row=>row[0]===product);
  const signatures=new Map();
  let choices=[],plan=new Map();
  function signatureFor(code){
   if(!signatures.has(code)){
    let signature='';
    try{
     const {blocks}=ElecCode.parse(code[3]);
     if(blocks.length){
      signature=JSON.stringify(blocks.map(block=>[block.name.toUpperCase(),[...block.parameters.keys()].sort()]).sort());
     }
    }catch{}
    signatures.set(code,signature);
   }
   return signatures.get(code);
  }
  function makePlan(rows){
   const available=tables[1].filter(code=>code[0]===source.value);
   const needed=new Set(rows.flatMap(row=>refs(row[2])));
   const reserved=new Set([...codes,...available].map(code=>code[1]));
   const result=new Map();
   for(const row of available){
    const name=row[1];
    if(codes.length&&!needed.has(name))continue;
    const signature=signatureFor(row);
    const matches=codes.filter(code=>signature?signatureFor(code)===signature:code[3]===row[3]);
    const collision=codes.some(code=>code[1]===name);
    let draftName=name;
    if(collision){
     draftName=name+'（待填写）';
     for(let number=2;reserved.has(draftName);number++)draftName=name+'（待填写 '+number+'）';
     reserved.add(draftName);
    }
    const skeleton=[product,draftName,'',ElecCode.codeSkeleton(row[3])];
    const ambiguous=matches.length>1||collision&&!matches.some(code=>code[1]===name);
    result.set(name,{matches,skeleton,ambiguous,target:ambiguous?null:matches[0]||skeleton});
   }
   return result;
  }
  function dependency(row){
   const original=row[3].split(/\r?\n/);
   const lines=original.map(line=>line.trim());
   const draftLines=lines.map(line=>/^ScopedScan(?:\s|$)/i.test(line)?ElecCode.draftStep(line):line);
   if(draftLines.some(line=>line===null))return {blocked:'内嵌扫描格式无效'};
   const resolved=[],mappings=[],missing=[],ambiguous=[];
   for(const name of refs(row[2])){
    const binding=plan.get(name);
    if(!binding){missing.push(name);continue;}
    if(!binding.target){ambiguous.push(name);continue;}
    resolved.push(binding.target);
    if(binding.target!==binding.skeleton&&binding.target[1]!==name)mappings.push(name+' → '+binding.target[1]);
   }
   const problems=[];
   if(missing.length)problems.push('来源项目缺少 Code：'+missing.join('、'));
   if(ambiguous.length)problems.push('请先选择 Code：'+ambiguous.join('、'));
   if(problems.length)return {blocked:problems.join('；')};
   const targetCodes=[...new Set(resolved)];
   const scanned=new Set(lines.flatMap(line=>{
    const legacy=line.match(/^(CKH|CKV|VGH|VGL|VCOM|EQ)\s+\S/i);
    if(legacy)return [legacy[1].toUpperCase()];
    return ElecCode.readLegacyScan(line)?.axes.filter(axis=>ElecCode.legacy.test(axis))||[];
   }));
   let script;
   try{script=api.combine(targetCodes);}
   catch(error){return {blocked:'目标项目 Code 无法合并：'+error.message};}
   if(scanned.size){
    let blocks;
    try{({blocks}=ElecCode.parse(script));}
    catch(error){return {blocked:'目标项目 Code 无法解析：'+error.message};}
    const unresolved=[...scanned].filter(key=>!blocks.some(block=>block.name.toUpperCase()===key&&block.parameters.has(key)));
    if(unresolved.length)return {blocked:'缺少扫描模块或参数：'+unresolved.join('、')};
   }
   const definitions=targetCodes.flatMap(code=>ElecCode.definitions(code[3],code[4],code[2]));
   return {references:targetCodes.map(code=>code[1]).join('; '),mappings,
    skeletons:targetCodes.filter(code=>!codes.includes(code)),
    recipe:draftLines.map((line,index)=>/^ScopedScan\s/.test(line)
     ?ElecCode.bindDraftStep(line,script,definitions):original[index]).join('\n')};
  }
  function update(){
   const count=choices.filter(choice=>choice.check.checked).length;
   apply.disabled=!count;
   status.textContent='当前项目：'+product+' · 已选 '+count+' 项';
  }
  function drawTemplates(rows){
   const previous=new Map(choices.map(choice=>[choice.row,[choice.name.value,choice.check.checked]]));
   choices=[];
   list.replaceChildren();
   for(const row of rows){
    const {blocked,references,mappings,skeletons,recipe}=dependency(row),duplicate=names.has(row[1]);
    const entry=document.createElement('div'),check=document.createElement('input'),label=document.createElement('label');
    const name=document.createElement('input'),info=document.createElement('small');
    check.type='checkbox';check.disabled=Boolean(blocked);check.checked=!blocked&&Boolean(previous.get(row)?.[1]);check.onchange=update;
    label.append(check,row[1]);
    name.value=previous.get(row)?.[0]??row[1];name.setAttribute('aria-label',row[1]+' 添加名称');name.disabled=Boolean(blocked);
    const binding=mappings?.length?'匹配 Code：'+mappings.join('、'):references?'引用 Code：'+references:'可直接添加';
    info.textContent=blocked||[(duplicate?'同名，改名后可添加':''),binding,
     skeletons?.length?'补建骨架：'+skeletons.map(code=>code[1]).join('、'):''].filter(Boolean).join(' · ');
    entry.append(label,info,name);list.append(entry);
    choices.push({row,check,name,references,skeletons,recipe});
   }
   update();
  }
  function chooseSource(){
   const rows=source.value?tables[2].filter(item=>item[0]===source.value):standard;
   choices=[];plan=makePlan(rows);bindings.replaceChildren();
   for(const [name,binding] of plan){
    if(!binding.ambiguous)continue;
    const label=document.createElement('label'),select=document.createElement('select');
    select.setAttribute('aria-label',name+' 关联 Code');
    select.append(new Option('请选择',''),...binding.matches.map((code,index)=>new Option('使用 '+code[1],String(index))),
     new Option('新建骨架 · '+binding.skeleton[1],'new'));
    select.onchange=()=>{
     binding.target=select.value==='new'?binding.skeleton:select.value===''?null:binding.matches[Number(select.value)];
     drawTemplates(rows);
    };
    label.append(name,select);bindings.append(label);
   }
   drawTemplates(rows);
  }
  source.onchange=chooseSource;
  find('[data-all]').onclick=()=>{
   choices.forEach(({check,name})=>{check.checked=!check.disabled&&!names.has(name.value.trim());});
   update();
  };
  find('[data-close]').onclick=()=>modal.close();
  modal.onclose=()=>modal.remove();
  apply.onclick=async()=>{
   if(busy)return;
   const next=structuredClone(tables),used=new Set(names),added=[],drafts=new Set();
   for(const {row,name,references,skeletons,recipe} of choices.filter(choice=>choice.check.checked&&!choice.check.disabled)){
    const value=name.value.trim();
    if(!value||/[;；\r\n]/.test(value)||used.has(value)){
     status.textContent='请填写有效且不重复的名称：'+(value||row[1]);name.focus();return;
    }
    used.add(value);added.push([product,value,references,recipe]);
    skeletons.forEach(code=>drafts.add(code));
   }
   if(!added.length)return;
   if(!codes.length)for(const {skeleton} of plan.values())drafts.add(skeleton);
   next[1].push(...drafts);
   next[2].push(...added);
   modal.inert=true;
   try{await write(next);modal.close();show(added[0]);note('已添加 '+added.length+' 个 Recipe'+(drafts.size?'，补建 '+drafts.size+' 条待填写的 Code':'')+'。');}
   catch(error){status.textContent=error.message;}
   finally{modal.inert=false;}
  };
  modal.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  chooseSource();
  document.body.append(modal);modal.showModal();
 }
 async function save(){
  const savedDraft=draftKey();
  const next=structuredClone(tables);
  if(drafts.length)drafts[chunk]=current();
  const rows=drafts.length?drafts:[current()],seen=new Set();
  for(const raw of rows){
   const r=[...raw];
   if(kind===2)r[3]=r[3].split('\n').map(ElecCode.compileSingleScan).join('\n');
   if(!r[1]||!r[3].trim()||/[;；\r\n]/.test(r[1]))throw Error('请填写有效名称和原文。');
   if(kind===1){
    blocks(r[3]);if(r[2]&&!/^[\dA-F]{1,2}$/.test(r[2]))throw Error('默认值请输入 00 到 FF，或留空。');
    r[3]=ElecCode.completeDraftCode(r[3]);
   }
   if(kind===2&&!projectsKeepingLastVcom.has(product)){
    const previous=r[1]===original?(items().find(row=>row[1]===original)?.[3]||''):'';
    const code=next[1].filter(row=>row[0]===product&&refs(r[2]).includes(row[1]));
    const existing=new Set(previous.split('\n').map(line=>line.trim()));
    if(r[3].split('\n').some(line=>!existing.has(line.trim())&&needsVcomFallback(line,code))&&!await confirmVcomFallback())return;
   }
   if(seen.has(r[1]))throw Error('本批次名称重复：'+r[1]+'，请逐项命名。');seen.add(r[1]);
   const idx=next[kind].findIndex(x=>x[0]===product&&x[1]===r[1]);
   if(idx>=0&&r[1]!==original){
    const type=kind===1?'Code':'Recipe';
    if(!await ElecConfirm('当前项目已有同名 '+type+'「'+r[1]+'」。继续保存会替换这份 '+type+'。是否继续？',
     {title:'发现同名 '+type,cancel:'返回编辑',submit:'替换并保存'}))return;
   }
   if(idx>=0)next[kind][idx]=r;else next[kind].push(r);
  }
  await write(next);pendingEdits.delete(savedDraft);show(items().find(r=>r[1]===[...seen][0]));note('已保存到 '+product);
 }
 async function remove(all){
  const next=structuredClone(tables);
  if(all){
   const count=i=>next[i].filter(r=>r[0]===product).length;
   if(!await ElecConfirm('删除 '+product+' 及其 '+count(1)+' 条 Code、'+count(2)+' 项 Recipe？'))return;
   await write(next.map(t=>t.filter(r=>r[0]!==product)), '');product=tables[0][0]?.[0]||'';
  }else{
   const used=kind===1?next[2].filter(r=>r[0]===product&&refs(r[2]).includes(original)):[];
   if(used.length){
    await ElecConfirm('「'+original+'」仍被以下 Recipe 引用：\n'+used.map(r=>r[1]).join('、')+
     '\n\n请先在这些 Recipe 中取消或更换引用，并保存 Recipe。',{title:'无法删除 Code',cancel:null,submit:'知道了'});
    return;
   }
   const deletion=kind===1?{title:'删除 Code',submit:'删除 Code',danger:true}:undefined;
   if(!await ElecConfirm('从 '+product+' 删除 '+original+'？',deletion))return;
   next[kind]=next[kind].filter(r=>r[0]!==product||r[1]!==original);await write(next);
  }
  show(items()[0]);
 }
 async function merge(){
  if(!await discard())return;
  const file=await native('project.pick',{});if(!file.projectJson)return;
  let incoming;try{incoming=api.decode(file.projectJson);}catch(e){throw Error('非有效的项目 Code / Recipe 配置，无法合并。'+e.message);}
  const next=structuredClone(tables),changes=[];
  for(const [p] of incoming[0]){
   if(!next[0].some(r=>r[0]===p)){next[0].push([...incoming[0].find(row=>row[0]===p)]);changes.push('新增产品 '+p);}
   const map=new Map();
   for(const k of [1,2])for(const source of incoming[k].filter(r=>r[0]===p)){
    const r=[...source];if(k===2)r[2]=refs(r[2]).map(ref=>map.get(ref)||ref).join('; ');
    const old=next[k].find(x=>x[0]===p&&x[1]===r[1]);
    if(old){
     if(JSON.stringify(old)===JSON.stringify(r))continue;
     const choice=await ElecPrompt('处理同名项目项','1',p+' / '+r[1]+' 内容不同。输入 1 保留本地，2 使用导入，或输入新名称保留两份。\n本地：'+old.slice(2).join('\n')+'\n导入：'+r.slice(2).join('\n'));
     if(choice===null)return;if(choice==='1')continue;
     if(choice==='2'){old.splice(0,old.length,...r);changes.push('更新 '+p+' / '+r[1]);continue;}
     const name=choice.trim();if(!name||/[;；\n]/.test(name)||next[k].some(x=>x[0]===p&&x[1]===name))throw Error('新名称为空或重复。');
     if(k===1)map.set(r[1],name);r[1]=name;
    }
    next[k].push(r);changes.push('新增 '+p+' / '+r[1]);
   }
  }
  if(!changes.length){note('两个配置内容相同，或已选择保留本地内容。');return;}
  if(!await ElecConfirm('确认将以下改动保存到当前配置？\n'+changes.join('\n')))return;
  await write(next,product||next[0][0]?.[0]||'');show(items()[0]);note('合并完成。');
 }
 select.onchange=()=>{
  if(busy||select.value===product)return;
  keepDraft();product=select.value;search.value='';show(items()[0],true);
 };
 for(const [id,k] of [['codes',1],['recipes',2]])action(id,()=>{
  if(kind===k)return;
  keepDraft();kind=k;search.value='';show(items()[0],true);
 });
 body.addEventListener('input',()=>{drawParameters();if(kind===2){resetStepClipboard();recipeSteps();}});
 get('hex').onchange=()=>{if(!ElecCode.isScoped(ElecCode.parse(body.value))){parameterDraft=[];drawParameters();}};
 action('moveStepUp',()=>moveStep(-1));
 action('moveStepDown',()=>moveStep(1));
 get('newStepType').onchange=event=>{
  const type=event.target.value;
  if(['multi','send','send-series'].includes(type)){
   event.target.value='';
   configureStep(type);
  }else if(type)configureOrdinaryStep(type);
  else showSelectedParameters();
 };
 action('tableView',()=>showRecipeView('table'));action('sourceView',()=>showRecipeView('source'));
 codePanel.addEventListener('input',markDirty);
 search.oninput=list;dialog.querySelector('main').oninput=markDirty;
 const newCode=get('add'),codeTemplateMenu=document.createElement('div');
 codeTemplateMenu.className='pe-step-context pe-code-template-menu';codeTemplateMenu.hidden=true;
 codeTemplateMenu.setAttribute('role','menu');codeTemplateMenu.setAttribute('aria-label','新建 Code 模板');
 async function startNewCode(template){
  if(original)keepDraft();
  else{
   if(!await discard())return;
   pendingEdits.delete(draftKey());
  }
  show();
  if(template){
   const head='//'+template;
   draw([product,template,'',head+'\n\n//END'+template]);
   markDirty();
   body.focus();body.setSelectionRange(head.length+1,head.length+1);
  }else if(kind===1)get('name').focus();
 }
 for(const name of ['VCOM','CKV','CKH','VGH','VGL','EQ','RGBBGR']){
  const item=document.createElement('button');
  item.type='button';item.textContent=name;item.setAttribute('role','menuitem');
  item.onclick=async()=>{
   codeTemplateMenu.hidden=true;
   if(busy)return;
   try{await startNewCode(name);}catch(error){note(error.message);}
  };
  codeTemplateMenu.append(item);
 }
 dialog.append(codeTemplateMenu);
 function openCodeTemplateMenu(){
  codeTemplateMenu.hidden=false;
  const buttonRect=newCode.getBoundingClientRect(), dialogRect=dialog.getBoundingClientRect();
  const left=buttonRect.left-dialogRect.left-dialog.clientLeft;
  const below=buttonRect.bottom-dialogRect.top-dialog.clientTop+4;
  const above=buttonRect.top-dialogRect.top-dialog.clientTop-codeTemplateMenu.offsetHeight-4;
  const top=below+codeTemplateMenu.offsetHeight<=dialog.clientHeight?below:above;
  codeTemplateMenu.style.left=Math.max(0,Math.min(left,dialog.clientWidth-codeTemplateMenu.offsetWidth))+'px';
  codeTemplateMenu.style.top=Math.max(0,top)+'px';
  codeTemplateMenu.firstElementChild.focus();
 }
 newCode.addEventListener('contextmenu',event=>{
  if(kind!==1||!product||busy)return;
  event.preventDefault();openCodeTemplateMenu();
 });
 newCode.addEventListener('keydown',event=>{
  if(kind!==1||!product||busy||!(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'))return;
  event.preventDefault();
  openCodeTemplateMenu();
 });
 codeTemplateMenu.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
   event.preventDefault();event.stopPropagation();codeTemplateMenu.hidden=true;newCode.focus();
  }else if(event.key==='ArrowUp'||event.key==='ArrowDown'){
   event.preventDefault();
   const items=[...codeTemplateMenu.children],index=items.indexOf(document.activeElement);
   items[(index+items.length+(event.key==='ArrowUp'?-1:1))%items.length].focus();
  }
 });
 dialog.addEventListener('pointerdown',event=>{if(!codeTemplateMenu.contains(event.target))codeTemplateMenu.hidden=true;});
 get('name').addEventListener('input',updateSaveLabel);
 action('add',()=>startNewCode());
 action('templates',async()=>{if(await discard())openTemplates();});
 action('create',async()=>{if(!await discard())return;const name=(await ElecPrompt('新产品名称'))?.trim();if(!name)return;
  if(tables[0].some(r=>r[0]===name))throw Error('产品名称已存在。');
  const next=structuredClone(tables);next[0].push([name]);await write(next,name);show();});
 action('rename',async()=>{
  get('rename').closest('details').open=false;
  if(!product)return;
  const entered=await ElecPrompt('重命名项目',product);
  if(entered===null)return;
  const name=entered.trim();
  if(!name||/[\r\n]/.test(name))throw Error('请输入有效的产品项目名称。');
  if(name===product)return;
  if(tables[0].some(row=>row[0]===name))throw Error('产品名称已存在。');
  if(!await discard())return;
  const next=tables.map(table=>table.map(row=>row[0]===product?[name,...row.slice(1)]:row));
  await write(next,name);
  show(items().find(row=>row[1]===original)||items()[0]);
  note('项目已重命名为 '+name);
 });
 get('uartCommands').hidden=!api.saveCommands;
 action('uartCommands',()=>{
  const row=tables[0].find(([name])=>name===product);
  if(!row)return;
  ElecUartCommands.manage('项目常用指令 · '+product,ElecUartCommands.readRows(row[1]??'[]'),async commands=>{
   const next=tables.map((table,index)=>index===0?table.map(item=>item[0]===row[0]?[product,JSON.stringify(commands)]:item):table);
   await api.saveCommands(next);
   tables=next;
  });
 });
 action('save',save);action('drop',()=>remove(true));action('delete',()=>remove(false));
 action('deleteRecipe',()=>remove(false));action('deleteSteps',deleteSelectedSteps);
 action('cancel',()=>{
  pendingEdits.delete(draftKey());
  show(items().find(r=>r[1]===original)||items()[0]);
 });
 action('format',()=>{body.value=kind===1?window.ElecFormatScript(body.value):body.value.split('\n').map(l=>l.trim().replace(/\s+/g,' ')).join('\n');numberLines();recipeSteps();markDirty();});
 action('openOther',async()=>{
  get('openOther').closest('details').open=false;
  if(!await confirmClose())return;
  busy=true;
  dialog.querySelector('.pe-grid').inert=true;
  dialog.querySelector('.pe-project').inert=true;
  try{
   const opened=await api.openOther();
   if(!opened)return;
   tables=opened.tables;product=opened.selected;projectsKeepingLastVcom.clear();pendingEdits.clear();
   dialog.querySelector('.pe-project small').textContent=opened.path;
   search.value='';show(items()[0]);
   note('已打开 '+opened.path);
  }finally{
   busy=false;
   dialog.querySelector('.pe-grid').inert=false;
   dialog.querySelector('.pe-project').inert=false;
  }
 });
 action('merge',merge);action('close',async()=>{if(await confirmClose())dialog.close();});
 dialog.oncancel=async e=>{e.preventDefault();if(!busy&&await confirmClose())dialog.close();};dialog.onclose=()=>dialog.remove();
 dialog.querySelector('small').textContent=api.path||'project-config.json';show(items()[0]);dialog.showModal();
};

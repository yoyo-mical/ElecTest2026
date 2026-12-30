'use strict';
(()=>{
 const sampleName='示例项目 · 图案灰阶';
 const sampleTest='黑框背景灰阶 · 3 点';
 const sample={script:'// 示例只扫描图案背景灰阶，不写入 GIP Code。',recipe:'MultiScan 300 Lv 01 GRAY 40;80;C0'};
 let catalog={},modules={},sequenceRunning=false,sequenceStopped=false,projectBusy=false;
 const catalogKey='electest.recipe.catalog.v1';
 let configRevision='';
 let productCommandRows=Object.create(null);
 const emptyProjectCommands=[];
 window.ElecProjectCommands=(name=product.value)=>productCommandRows[name]??emptyProjectCommands;
 const product=document.createElement('select');
 product.setAttribute('aria-label','产品项目');
 function listProducts(selected='',selectFirst=false){
  const names=Object.keys(catalog);
  product.replaceChildren(...names.map(name=>new Option(name)));
  product.value=Object.hasOwn(catalog,selected)?selected:selectFirst?(names[0]||''):'';
 }
 listProducts();
 function dropdown(label,{openDown=false}={}){
  const host=document.createElement('span'),button=document.createElement('button'),menu=document.createElement('div');
  host.className='project-dropdown';button.type='button';button.textContent=label;
  button.setAttribute('aria-expanded','false');menu.className='project-dropdown-menu';menu.hidden=true;
  host.append(button);document.getElementById('app').append(menu);
  function close(){menu.hidden=true;button.setAttribute('aria-expanded','false');}
  button.onclick=()=>{
   if(!menu.hidden){close();return;}
   menu.hidden=false;button.setAttribute('aria-expanded','true');
   const anchor=button.getBoundingClientRect(),box=menu.getBoundingClientRect();
   menu.style.left=Math.max(4,Math.min(anchor.left,innerWidth-box.width-4))+'px';
   const below=anchor.bottom+3;
   if(openDown){
    menu.style.top=below+'px';
    menu.style.maxHeight=Math.max(0,innerHeight-below-4)+'px';
    menu.style.boxSizing='border-box';
    menu.style.overflowY='auto';
   }else{
    menu.style.top=(anchor.bottom+box.height<=innerHeight?below:Math.max(4,anchor.top-box.height-3))+'px';
   }
  };
  addEventListener('resize',close);
  addEventListener('scroll',event=>{if(!menu.contains(event.target))close();},true);
  document.addEventListener('click',ev=>{if(!host.contains(ev.target)&&!menu.contains(ev.target))close();});
  host.onkeydown=menu.onkeydown=ev=>{if(ev.key==='Escape'&&!menu.hidden){ev.stopPropagation();close();button.focus();}};
  return {host,button,menu,close};
 }
 const top=document.createElement('div');top.className='lab-product';
 const picker=dropdown('选择产品项目'),search=document.createElement('input'),matches=document.createElement('div');
 picker.button.id='product-picker';search.type='search';search.placeholder='搜索产品名称';
 search.setAttribute('aria-label','搜索产品名称');picker.menu.classList.add('product-search-menu');
 picker.menu.append(search,matches);product.hidden=true;top.append(product,picker.host);
 function showMatches(){
  const tokens=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  matches.replaceChildren();
  for(const option of product.options){
   const label=option.textContent;
   if(!tokens.every(token=>label.toLowerCase().includes(token)))continue;
   const row=actionButton(matches,label,()=>{
    picker.close();picker.button.focus();
    if(option.value!==product.value){product.value=option.value;product.onchange();}
   });
   row.setAttribute('aria-pressed',String(option.selected));
  }
  if(!matches.children.length)matches.textContent='没有匹配的产品';
 }
 search.oninput=showMatches;
 search.onkeydown=e=>{if(!e.isComposing&&['Enter','ArrowDown'].includes(e.key)){
  e.preventDefault();const row=matches.querySelector('button');
  if(e.key==='Enter')row?.click();else row?.focus();
 }};
 const toggleProducts=picker.button.onclick;
 picker.button.onclick=()=>{if(picker.menu.hidden){search.value='';showMatches();}
  toggleProducts();if(!picker.menu.hidden)search.focus();
 };
 const projectMenu=dropdown('项目操作');
 const refresh=document.createElement('button');refresh.type='button';refresh.textContent='重新加载项目';
 refresh.onclick=()=>{projectMenu.close();loadProject(false);};
 function readTables(tables){
  const [products,codes,recipes]=tables;
  const entries=Object.create(null),parts=Object.create(null);
  for(const [raw] of products){
   const name=raw.trim();if(!name||Object.hasOwn(entries,name))throw Error('产品名称为空或重复：'+name);
   entries[name]=Object.create(null);parts[name]=Object.create(null);
  }
  for(const [raw,label,value,body,metadata] of codes){
   const name=raw.trim(),key=label.trim(),hex=value.trim().toUpperCase();
   if(!parts[name]||!key||Object.hasOwn(parts[name],key)||!body.trim()||(hex&&!/^[0-9A-F]{1,2}$/.test(hex)))throw Error('请核对 Code 表：'+name+' / '+key);
   parts[name][key]={body,hex,metadata:metadata||'',definitions:ElecCode.definitions(body,metadata,hex)};
  }
  for(const [raw,title,references,recipe] of recipes){
   const name=raw.trim(),key=title.trim(),refs=references.split(/[;；]/).map(x=>x.trim()).filter(Boolean);
   if(!entries[name]||!key||Object.hasOwn(entries[name],key)||!recipe.trim())throw Error('请核对 Recipe 表：'+name+' / '+key);
   for(const ref of refs)if(!Object.hasOwn(parts[name],ref))throw Error(key+' 引用了找不到的 Code：'+ref);
   const script=combinedCode(parts[name],refs);
   const definitions=refs.flatMap(ref=>parts[name][ref].definitions);
   const resolvedRecipe=recipe.replace(/\r\n?/g,'\n').split('\n').map(line=>{
    const resolved=ElecCode.bindDraftStep(line.trim(),script,definitions);
    return resolved===line.trim()?line:resolved;
   }).join('\n');
   entries[name][key]={refs,script,recipe:resolvedRecipe};
  }
  return {entries,parts,commands:Object.fromEntries(products.filter(row=>row[1]).map(([name,value])=>[name,ElecUartCommands.readRows(value)]))};
 }
 function decode(raw){
  const incoming=JSON.parse(raw);
  let entries,parts={},commands={};
  if(incoming?.version===1&&Array.isArray(incoming.tables)&&incoming.tables.length===3&&incoming.tables.every((t,i)=>Array.isArray(t)&&t.every(row=>Array.isArray(row)&&(row.length===(i?4:1)||i===0&&row.length===2||i===1&&row.length===5)&&row.every(v=>typeof v==="string")))){
   ({entries,parts,commands}=readTables(incoming.tables));
  }else if(incoming.version===undefined&&incoming.products&&typeof incoming.products==="object"&&!Array.isArray(incoming.products)&&Object.keys(incoming.products).length){
   entries=Object.create(null);parts=Object.create(null);
   for(const [name,tests] of Object.entries(incoming.products||{})){
    if(!name.trim()||!tests||typeof tests!=='object')throw Error('产品配置无效。');
    entries[name]=Object.create(null);parts[name]=Object.create(null);
    for(const [title,template] of Object.entries(tests)){
     if(!title.trim()||typeof template?.script!=='string'||typeof template.recipe!=='string'||!template.recipe.trim())throw Error('项目配置缺少 Code 或 Recipe：'+title);
     const refs=[];
     const blocks=template.script.matchAll(/^\s*\/\/(VGH|VGL|VCOM|CKV|CKH|EQ)[ \t]*\r?\n[\s\S]*?^\s*\/\/END\1[ \t]*$/gim);
     for(const block of blocks){
      const axis=block[1].toUpperCase(),body=block[0].trim();
      const existing=Object.keys(parts[name]).find(key=>parts[name][key].body===body);
      const key=existing||(Object.hasOwn(parts[name],axis)?axis+' · '+title:axis);
      parts[name][key]={body,hex:''};refs.push(key);
     }
     entries[name][title]={script:template.script,recipe:template.recipe,refs};
    }
   }
  }
  else throw Error('非项目 Code / Recipe 配置文件，无法打开或合并。');
  return {entries,parts,commands};
 }
 function serialize(entries=catalog,parts=modules,commands=productCommandRows){
  const tables=[[],[],[]];
  for(const name of Object.keys(entries)){
   tables[0].push(commands[name]?.length?[name,JSON.stringify(commands[name])]:[name]);
   for(const [key,item] of Object.entries(parts[name]||{}))tables[1].push(item.metadata?[name,key,item.hex,item.body,item.metadata]:[name,key,item.hex,item.body]);
   for(const [key,item] of Object.entries(entries[name]))tables[2].push([name,key,(item.refs||[]).join('; '),item.recipe]);
  }
  return tables;
 }
 let configPath='';
 function applyTables(tables,selected){
  const parsed=readTables(tables);catalog=parsed.entries;modules=parsed.parts;productCommandRows=Object.assign(Object.create(null),parsed.commands);
  listProducts(selected,false);loadTests();
 }
 async function persist(tables){
  readTables(tables);
  const text=JSON.stringify({version:1,tables},null,2);
  await native('project.write',{text});configRevision=text;
 }
 async function loadProject(quiet,operation='project.load',fromEditor=false){
  if(state?.busy||projectBusy||sequenceRunning)return;
  projectBusy=true;updateProjectButtons();
  try{
   const reply=await native(operation,{});
   if(!reply.path&&operation==='project.pick')return;
   let parsed;
   try{parsed=decode(reply.projectJson??'{"version":1,"tables":[[],[],[]]}');}
   catch(e){throw Error('非有效的项目 Code / Recipe 配置：'+e.message);}
   if(!quiet&&!await allowReplacement())return;
   if(reply.path)await native('project.activate',{path:reply.path});
   configPath=reply.path||'project-config.json';configRevision=reply.projectJson||'';
   catalog=parsed.entries;modules=parsed.parts;productCommandRows=Object.assign(Object.create(null),parsed.commands);
   try{const old=JSON.parse(localStorage.getItem(catalogKey));if(old?.revision===configRevision&&old.catalog)catalog=old.catalog;}catch{}
   listProducts(product.value,true);loadTests();notify('已加载 '+configPath);return true;
  }catch(e){if(fromEditor)throw e;notify('项目加载失败：'+e.message);}
  finally{projectBusy=false;updateProjectButtons();}
 }
 function editConfig(){
  projectMenu.close();
  window.openProjectEditor({tables:serialize(),selected:product.value,path:configPath,
   openOther:async()=>{
    if(await loadProject(false,'project.pick',true))return {tables:serialize(),selected:product.value,path:configPath};
   },
   combine:rows=>combinedCode(Object.fromEntries(rows.map(row=>[row[1],{body:row[3]}])),rows.map(row=>row[1])),
   decode:raw=>{const data=decode(raw);return serialize(data.entries,data.parts,data.commands);},
   saveCommands:async tables=>{
    await persist(tables);
    productCommandRows=Object.assign(Object.create(null),readTables(tables).commands);
    dispatchEvent(new Event("electest:uart-commands"));
   },
   save:async(tables,selected)=>{
    if(!await allowReplacement())throw Error('已取消替换工作台编辑内容。');
    await persist(tables);
    applyTables(tables,selected);
   }});
 }
 actionButton(projectMenu.menu,'编辑项目配置',editConfig);
 projectMenu.menu.append(refresh);top.append(projectMenu.host);
 document.querySelector('.top-right').prepend(top);
 const recipe=document.querySelector('#recipe');
 const workspace=recipe.querySelector('.recipe-workspace');
 const context=document.createElement('div');context.className='lab-context';
 context.innerHTML='<label>测试项目 <select id="lab-test" disabled></select></label>';
 const addStepMenu=dropdown('添加步骤',{openDown:true});
 context.append(addStepMenu.host);
 recipe.querySelector('.panel-header h2').after(context);
 const points=document.createElement('section');points.className='lab-points';
 points.innerHTML='<b>当前步骤测点表</b><div id="lab-result"></div>';
 const split=document.createElement('div');split.className='lab-split';split.tabIndex=0;split.setAttribute('role','separator');split.setAttribute('aria-label','调整测点表宽度');split.setAttribute('aria-orientation','vertical');
 workspace.append(split,points);
 const test=context.querySelector('#lab-test'),result=points.querySelector('#lab-result');
 const modes=recipe.querySelector('.recipe-modes'),arrangeTools=recipe.querySelector('.recipe-arrange-tools');
 new MutationObserver(()=>{
  if(recipe.classList.contains('expanded'))arrangeTools.append(modes);
 }).observe(recipe,{attributes:true,attributeFilter:['class']});
 function width(delta){
  const available=workspace.clientWidth;
  if(available)workspace.style.setProperty('--lab-points',Math.max(180,Math.min(available-280,points.offsetWidth+delta))+'px');
 }
 split.onpointerdown=e=>{if(e.button===0)split.setPointerCapture(e.pointerId);};
 split.onpointermove=e=>{if(split.hasPointerCapture(e.pointerId))width(-e.movementX);};
 split.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();width(e.key==='ArrowLeft'?20:-20);}};
 let loadedProduct='',loadedTest='',loadedScript='',loadedRecipe='';
 const gip=['CKH','VGH','VGL','VCOM','CKV','EQ'];
 const patterns={'纯色灰':'纯色灰阶','三分之一黑框':'背景灰阶','三分之一白框':'背景灰阶'};
 const isGray=axis=>axis.endsWith('灰阶');
 const editor=document.querySelector('#editor');
 const codeMenu=dropdown('项目 Code'),codePicker=codeMenu.button;
 codePicker.id='project-code-trigger';
 const codeToolbar=document.querySelector('#code .mini-toolbar');codeToolbar.prepend(codeMenu.host);
 const testsPicker=dropdown('选择测试项目');test.hidden=true;test.after(testsPicker.host);
 testsPicker.button.id='test-picker';
 let selectedTests=[];
 const toggleTests=testsPicker.button.onclick;
 testsPicker.button.onclick=()=>{
  if(testsPicker.menu.hidden){
   const list=document.createElement('div'),footer=document.createElement('footer');
   testsPicker.menu.replaceChildren(list,footer);
   Object.keys(productTests()).forEach(name=>addChoice(list,name,selectedTests.includes(name)));
   actionButton(footer,'全选',()=>toggleAllChoices(list));
   actionButton(footer,'载入',async()=>{
    const names=checkedNames(list);if(!names.length){notify('请勾选测试项目。');return;}
    if(!await requestTest(names[0]))return;
    selectedTests=names;updateProjectButtons();testsPicker.close();
    if(names.length>1)openSequence(names);
   });
  }
  toggleTests();
 };
 const productTests=()=>catalog[product.value]||(product.value===sampleName?{[sampleTest]:sample}:{});
 let activeRefs=[];
 function moduleAxes(body){
  return [...body.matchAll(/^\s*\/\/(VGH|VGL|VCOM|CKV|CKH|EQ)\s*$/gim)].map(match=>match[1].toUpperCase());
 }
 function combinedCode(parts,refs){
  const axes=new Set(),scripts=[];
  for(const ref of refs){
   const body=ElecCode.projectSource(ref,parts[ref].body);
   for(const axis of ElecCode.parse(body).blocks.map(b=>b.name.toUpperCase())){
    if(axes.has(axis))throw Error('同一脚本中 '+axis+' 只能选一个版本。');
    axes.add(axis);
   }
   scripts.push(body);
  }
  return scripts.join('\n');
 }
 function setScript(script,refs){
  activeRefs=refs||[];editor.value=script;dispatchEvent(new Event('electest-script-project-changed'));editor.dispatchEvent(new Event('input',{bubbles:true}));
 }
 window.ElecProjectParameters=()=>activeRefs.flatMap(key=>modules[product.value]?.[key]?.definitions||[]);
 window.ElecProjectDefaults=()=>{
  if(!activeRefs.length)return {};
  const table=modules[product.value]||{},defaults={};
  for(const axis of gip){
   const matches=activeRefs.filter(key=>Object.hasOwn(table,key)&&moduleAxes(table[key].body).includes(axis));
   const selected=matches.length===1?table[matches[0]]:null;
   if(selected?.hex)defaults[axis]=selected.hex;
  }
  return defaults;
 };
 function updateProjectButtons(){
  const locked=!!state?.busy||sequenceRunning||projectBusy;
  dispatchEvent(new Event('electest:uart-commands'));
  const productName=product.value||'选择产品项目';
  if(picker.button.textContent!==productName){
   picker.button.textContent=productName;
   picker.button.title=product.value;
  }
  picker.button.disabled=locked;
  testsPicker.button.textContent=test.value||'选择测试项目';testsPicker.button.disabled=locked||!Object.keys(productTests()).length;
  if(locked){picker.close();testsPicker.close();projectMenu.close();addStepMenu.close();codeMenu.close();}
  codePicker.disabled=locked;
  product.disabled=locked;test.disabled=locked||!product.value;projectMenu.button.disabled=locked;addStepMenu.button.disabled=locked;
 }
 function loadTests(){
  test.replaceChildren(new Option('选择测试项目',''),...Object.keys(productTests()).map(name=>new Option(name)));
  selectedTests=[];activeRefs=[];
  const names=Object.keys(productTests());
  if(names.length){
   const target=names.includes(loadedTest)?loadedTest:names[0];
   if(loadTest(target))return;
  }
  if(loadedProduct||product.value){
   loadedScript=loadedRecipe=loadedTest='';loadedProduct=product.value;
   setScript('',[]);renderRichText([]);recipeDirty=true;selectedLine=0;renderRecipe();
  }
  updateProjectButtons();
 }
 function allowReplacement(){
  return (editor.value===loadedScript&&recipeText()===loadedRecipe)||
   (!editor.value.trim()&&!recipeText().trim())||ElecConfirm('载入会替换当前 Code 和配方。',{title:'继续载入？',submit:'继续载入'});
 }
 product.onchange=async()=>{
  const target=product.value;product.value=loadedProduct;
  if(await allowReplacement()&&!state?.busy){product.value=target;loadTests();}
  else updateProjectButtons();
 };
 loadTests();
 async function requestTest(name){
  if(!name||state?.busy||!await allowReplacement())return false;
  return loadTest(name);
 }
 function loadTest(name){
  if(!name||state?.busy)return false;
  const template=productTests()[name];if(!template)return false;
  try{compileReadable([{text:template.recipe}]);}catch(e){notify(e.message);return false;}
  selectedTests=[name];selectedLine=0;loadedProduct=product.value;loadedTest=test.value=name;
  loadedScript=template.script;loadedRecipe=template.recipe;
  setScript(loadedScript,template.refs);
  renderRichText([{text:loadedRecipe}]);recipeDirty=true;
  updateProjectButtons();renderRecipe();
  if(document.querySelector('#text-mode').getAttribute('aria-pressed')!=='true')window.ElecNormalizeRecipe();
  else window.ElecShowReadableSingleScans();
  loadedRecipe=recipeText();
  const scanLine=loadedRecipe.split('\n').findIndex(line=>ElecCode.readLegacyScan(line));
  if(scanLine>=0){selectedLine=scanLine;renderRecipe();}
  return true;
 }
 test.onchange=async()=>{const name=test.value;test.value=loadedTest;await requestTest(name);updateProjectButtons();};
 function choose(title){
  const dialog=document.createElement('dialog');dialog.className='lab-choice';
  const heading=document.createElement('h2');heading.textContent=title;
  const list=document.createElement('div'),footer=document.createElement('footer');
  const cancel=document.createElement('button');cancel.textContent='取消';cancel.onclick=()=>dialog.close();
  footer.append(cancel);dialog.append(heading,list,footer);document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});return {dialog,list,footer};
 }
 function addChoice(list,name,checked=false){
  const row=document.createElement('div'),label=document.createElement('label'),box=document.createElement('input');
  box.type='checkbox';box.checked=checked;box.value=name;label.append(box,name);row.append(label);list.append(row);return row;
 }
 function actionButton(parent,text,fn){
  const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;parent.append(b);return b;
 }
 const checkedNames=list=>[...list.querySelectorAll('input:checked')].map(box=>box.value);
 function toggleAllChoices(list){
  const boxes=[...list.querySelectorAll('input[type=checkbox]')];
  const selectAll=boxes.some(box=>!box.checked);
  boxes.forEach(box=>{box.checked=selectAll;});
 }
 const openCodeMenu=codePicker.onclick;
 codePicker.onclick=()=>{
  if(codeMenu.menu.hidden){
   const {menu}=codeMenu;menu.replaceChildren();
   const list=document.createElement('div');menu.append(list);
   const names=Object.keys(modules[product.value]||{});
   if(!names.length){
    const message=document.createElement('p');
    message.textContent=product.value?'当前产品没有可单独载入的 Code。':'临时项目可直接在脚本编辑区输入或粘贴 Code。';
    list.append(message);openCodeMenu();return;
   }
   names.forEach(name=>addChoice(list,name,activeRefs.includes(name)));
   const footer=document.createElement('footer');menu.append(footer);
   actionButton(footer,'全选',()=>toggleAllChoices(list));
   actionButton(footer,'载入',()=>{
    const keys=checkedNames(list);if(!keys.length||state?.busy||sequenceRunning)return;
    try{setScript(combinedCode(modules[product.value],keys),keys);codeMenu.close();}catch(e){notify(e.message);}
   });
  }
  openCodeMenu();
 };
 function stopSequence(){if(sequenceRunning)sequenceStopped=true;}
 document.querySelector('#native-stop').addEventListener('click',stopSequence);
 function openSequence(selection){
  const key='electest.sequence.v1:'+product.value,available=Object.keys(productTests());
  let saved=[];try{saved=JSON.parse(localStorage.getItem(key)||'[]').filter(name=>available.includes(name));}catch{}
  if(Array.isArray(selection))saved=selection;
  const {dialog,list,footer}=choose('顺序测试');
  for(const name of new Set([...saved,...available])){
   const row=addChoice(list,name,saved.includes(name));
   const up=actionButton(row,'↑',()=>{if(row.previousElementSibling)row.before(row.previousElementSibling);});
   const down=actionButton(row,'↓',()=>{if(row.nextElementSibling)row.after(row.nextElementSibling);});
   up.setAttribute('aria-label',name+' 上移');down.setAttribute('aria-label',name+' 下移');
  }
  actionButton(footer,'全选',()=>list.querySelectorAll('input').forEach(x=>x.checked=true));
  actionButton(footer,'保存为完整测试',()=>{
   const names=checkedNames(list);if(!names.length){notify('请先选择测试。');return;}
   try{localStorage.setItem(key,JSON.stringify(names));notify('已保存完整测试顺序。');}catch(e){notify(e.message);}
  });
  actionButton(footer,'开始测试',async()=>{
   const names=checkedNames(list);if(!names.length){notify('请先选择测试。');return;}
   if(!state?.serialConnected||!state?.meterConnected){notify('请先连接串口和色度分析仪。');return;}
   dialog.close();if(!await requestTest(names[0]))return;
   sequenceRunning=true;sequenceStopped=false;updateProjectButtons();
   try{
    for(const [i,name] of names.entries()){
     if(sequenceStopped)break;
     if(!state?.serialConnected||!state?.meterConnected)throw Error('设备连接已断开。');
     if(i&&!loadTest(name))throw Error('无法载入测试：'+name);
     await command('recipe.run');
    }
    notify(sequenceStopped?'顺序测试已停止。':'顺序测试已完成。');
   }catch(e){notify('顺序测试停止：'+e.message);}
   finally{sequenceRunning=false;updateProjectButtons();}
  });
  dialog.showModal();
 }
 const patternCodes={'纯色灰':'00','三分之一黑框':'01','三分之一白框':'07'};
 const byteHex=n=>n.toString(16).toUpperCase().padStart(2,'0');
 function parsePointValue(axis,text){
  const gray=isGray(axis);
  const value=(gray?/^\d+$/:/^[0-9a-f]{1,2}$/i).test(text)?parseInt(text,gray?10:16):NaN;
  if(!Number.isInteger(value)||value>255)throw Error(axis+'：请输入有效的 '+(gray?'0–255 灰阶值':'00–FF 十六进制值')+'。');
  return value;
 }
 function replaceRecipeRanges(runs,changes){
  const result=[];
  function copy(start,end){
   let offset=0;
   for(const run of runs){
    const stop=offset+run.text.length;
    if(stop>start&&offset<end)result.push({...run,text:run.text.slice(Math.max(0,start-offset),end-offset)});
    offset=stop;
   }
  }
  let cursor=0;
  for(const change of changes){copy(cursor,change.start);result.push(...(change.runs??[{text:change.text}]));cursor=change.end;}
  copy(cursor,Infinity);
  return result;

 }
 function compileReadable(runs){
  const source=runs.map(run=>run.text).join('');
  const lines=source.split('\n'),changes=[];
  let offset=0;
  for(let i=0;i<lines.length;i++){
   const start=offset,line=lines[i].trim();
   offset+=lines[i].length+1;
   let single;
   try{single=ElecCode.compileSingleScan(line);}
   catch(error){throw Error('第 '+(i+1)+' 行：'+error.message);}
   if(single!==line){
    changes.push({start,end:offset-1,text:single,line:i,count:1});
    continue;
   }
   const named=line.match(/^Pattern (纯色灰|三分之一黑框|三分之一白框) (纯色灰阶|背景灰阶)=(\d+)$/);
   if(named){
    if(patterns[named[1]]!==named[2])throw Error('第 '+(i+1)+' 行图案参数不匹配。');
    const code=patternCodes[named[1]],v=byteHex(parsePointValue(named[2],named[3]));
    changes.push({start,end:offset-1,text:'Pattern '+(code==='00'?'00 00 '+v+' '+v+' '+v:'01 '+code+' '+v),line:i,count:1});
    continue;
   }
   if(line==='EndMultiScan')throw Error('第 '+(i+1)+' 行缺少对应的 MultiScan。');
   if(line!=='MultiScan 指定组合')continue;
   const first=i;
   const end=lines.findIndex((value,index)=>index>i&&value.trim()==='EndMultiScan');
   if(end<0)throw Error('第 '+(first+1)+' 行缺少 EndMultiScan。');
   const block=lines.slice(i+1,end).map(value=>value.trim()).filter(Boolean);
   const patternName=block[0]?.match(/^图案=(.+)$/)?.[1];
   const measurement=block[1]?.match(/^测量=(Lv|Flicker)$/)?.[1];
   const time=block[2]?.match(/^StepTime=(\d+)\s*ms$/)?.[1];
   if((patternName!=='-'&&!Object.hasOwn(patternCodes,patternName))||!measurement||time==null||Number(time)>1000000)
    throw Error('第 '+(first+1)+' 行后请依次填写图案、测量和 StepTime。');
   const axes=(block[3]||'').split(/[\s,，]+/).map(token=>{
    const match=token.match(/^(.+)\((HEX|DEC)\)$/);
    if(!match||!(match[2]==='HEX'?gip.includes(match[1]):patterns[patternName]===match[1]))
     throw Error('第 '+(first+1)+' 行扫描列无效：'+token);
    return match[1];
   });
   if(new Set(axes).size!==axes.length||axes.some(isGray)!==(patternName!=='-'))
    throw Error('第 '+(first+1)+' 行扫描列重复或与图案不匹配。');
   const points=block.slice(4);
   if(!points.length||points.length>4096)throw Error('扫描要求 1–4096 个测点。');
   const data=points.map((point,index)=>{
    const values=point.split(/[\s,，]+/);
    if(values.length!==axes.length)throw Error('第 '+(first+1)+' 步的测点 '+(index+1)+' 列数不一致。');
    return values.map((value,j)=>byteHex(parsePointValue(axes[j],value))).join('');
   });
   for(;i<end;i++)offset+=lines[i+1].length+1;
   changes.push({start,end:offset-1,text:['MultiScan',Number(time),measurement,patternCodes[patternName]||'-',axes.map(axis=>isGray(axis)?'GRAY':axis).join(','),data.join(';')].join(' '),line:first,count:end-first+1});
  }
  if(!changes.length)return null;
  return {runs:replaceRecipeRanges(runs,changes),lineAt(line){
   let skipped=0;
   for(const change of changes){
    if(line<change.line)break;
    if(line<change.line+change.count)return change.line-skipped;
    skipped+=change.count-1;
   }
   return line-skipped;
  }};
 }
 window.ElecNormalizeRecipe=()=>{
  const compiled=compileReadable(recipeRuns());
  if(!compiled)return;
  selectedLine=compiled.lineAt(selectedLine);
  renderRichText(compiled.runs);recipeDirty=true;
  rawSelection={selectionStart:recipeText().split('\n').slice(0,selectedLine).reduce((sum,line)=>sum+line.length+1,0),selectionLength:0};
 };
 window.ElecShowReadableSingleScans=()=>{
  const runs=recipeRuns(),lines=runs.map(run=>run.text).join('').split('\n'),changes=[];
  let start=0;
  for(const line of lines){
   const text=ElecCode.showSingleScan(line);
   if(text!==line)changes.push({start,end:start+line.length,text});
   start+=line.length+1;
  }
  if(changes.length){
   const dirty=recipeDirty;
   renderRichText(replaceRecipeRanges(runs,changes));
   recipeDirty=dirty;
  }
 };
 document.querySelector('#text-mode').addEventListener('click',window.ElecShowReadableSingleScans);
 const deleteStep=document.querySelector('#recipe [data-action=delete-row]');
 deleteStep.setAttribute('aria-label','删除选中步骤');
 deleteStep.title='删除选中步骤';
 actions['delete-row']=()=>{
  if(state?.busy||state?.runningRecipe)return;
  window.ElecNormalizeRecipe();
  const source=recipeText(),lines=source.split('\n'),removed=selectedLine;
  if(!source||removed<0||removed>=lines.length)return;
  const runs=recipeRuns();
  const changes=[];
  let offset=0;
  for(const [index,line] of lines.entries()){
   if(index===removed){
    changes.push({start:index===lines.length-1?Math.max(0,offset-1):offset,
     end:offset+line.length+(index<lines.length-1?1:0),text:''});
   }else{
    const jump=/^(\s*Goto[ \t]+)(\d+)(?=[ \t])/i.exec(line);
    if(jump){
     const target=Number(jump[2]);
     if(target===removed+1){notify('该步骤仍被 Goto 引用，请先修改跳转目标。');return;}
     if(target>removed+1)changes.push({start:offset+jump[1].length,end:offset+jump[0].length,text:String(target-1)});
    }
   }
   offset+=line.length+1;
  }
  renderRichText(replaceRecipeRanges(runs,changes));
  recipeDirty=true;
  const remaining=recipeText().split('\n');
  selectedLine=Math.min(removed,remaining.length-1);
  rawSelection={selectionStart:remaining.slice(0,selectedLine).reduce((sum,line)=>sum+line.length+1,0),selectionLength:0};
  renderRecipe();
 };
 const tableMode=document.querySelector('#table-mode');
 tableMode.addEventListener('click',event=>{
  try{window.ElecNormalizeRecipe();}
  catch(e){event.stopImmediatePropagation();notify(e.message);}
 },true);
 const steps=document.querySelector('#recipe-rows');
 const stepMenu=document.createElement('div');
 stepMenu.className='project-dropdown-menu';
 stepMenu.setAttribute('aria-label','Recipe 步骤操作');
 stepMenu.hidden=true;
 document.getElementById('app').append(stepMenu);
 let menuRecipe,menuLine;
 function closeStepMenu(){stepMenu.hidden=true;}
 let copiedStep=null;
 const jumpReference=line=>/^(\s*Goto[ \t]+)(\d+)(?=[ \t])/i.exec(line);
 const singleStep=document.querySelector("#recipe [data-action=step]");
 let nextPending=false,nextStopped=false,nextEnd=null;
 const nextStep=document.createElement('button');
 nextStep.type='button';
 nextStep.textContent='Next';
 nextStep.title='运行当前步骤，结束后选中下一步';
 singleStep.after(nextStep);
 function updateNextButton(){
  const source=recipeText();
  nextStep.disabled=nextPending||!!state?.runningRecipe||singleStep.disabled||
   !source.split('\n')[selectedLine]?.trim()||
   (nextEnd?.source===source&&nextEnd.index===selectedLine);
 }
 steps.addEventListener('click',()=>{
  nextEnd=null;
  updateNextButton();
 });
 document.querySelector('#recipe #native-stop').addEventListener('click',()=>{
  if(nextPending)nextStopped=true;
 },true);
 nextStep.onclick=safe(async()=>{
  if(nextStep.disabled||nextPending||state?.busy)return;
  window.ElecNormalizeRecipe();
  const source=recipeText(),index=selectedLine;
  const lines=source.split('\n');
  if(!lines[index]?.trim())return;
  nextPending=true;
  nextStopped=false;
  updateNextButton();
  try{
   await command('recipe.step');
   if(nextStopped||recipeText()!==source||selectedLine!==index)return;
   const next=lines.findIndex((line,i)=>i>index&&line.trim());
   if(next<0){
    nextEnd={source,index};
    return;
   }
   const row=steps.rows[next];
   row?.click();
   row?.scrollIntoView({block:'nearest'});
  }finally{
   nextPending=false;
   updateNextButton();
  }
 });
 function updateStepMenuButtons(){
  const locked=state?.busy||state?.runningRecipe;
  const source=recipeText(),line=source.split('\n')[selectedLine];
  const hasStep=!!line?.trim();
  copyStep.disabled=!!locked||!hasStep;
  runStep.disabled=copyStep.disabled||singleStep.disabled;
  removeStep.disabled=!!locked||!source||line===undefined||deleteStep.disabled;
  insertStep.disabled=!!locked||!copiedStep;
 }
 function toolbarStepAction(label,button){
  return actionButton(stepMenu,label,()=>{
   if(state?.busy||state?.runningRecipe||button.disabled)return;
   closeStepMenu();
   steps.rows[selectedLine]?.focus({preventScroll:true});
   button.click();
  });
 }
 const runStep=toolbarStepAction('运行此步骤',singleStep);
 const copyStep=actionButton(stepMenu,'复制步骤',()=>{
  if(copyStep.disabled)return;
  closeStepMenu();
  steps.rows[selectedLine]?.focus({preventScroll:true});
  const source=recipeText(),lines=source.split('\n'),line=lines[selectedLine];
  const start=lines.slice(0,selectedLine).reduce((offset,value)=>offset+value.length+1,0);
  const runs=replaceRecipeRanges(recipeRuns(),[
   {start:0,end:start,runs:[]},{start:start+line.length,end:source.length,runs:[]}
  ]);
  copiedStep={line,runs,source};
  updateStepMenuButtons();
  notify('已复制第 '+(selectedLine+1)+' 步。');
 });
 function insertRecipeSteps(source,lines,index,insertedRuns,count,runs=recipeRuns()){
  const changes=[];
  let offset=0;
  lines.forEach((line,i)=>{
   if(i===index)changes.push({start:offset,end:offset,runs:[...insertedRuns,{text:'\n'}]});
   const jump=jumpReference(line);
   if(jump&&Number(jump[2])>index)
    changes.push({start:offset+jump[1].length,end:offset+jump[0].length,text:String(Number(jump[2])+count)});
   offset+=line.length+1;
  });
  if(index===lines.length)changes.push({start:source.length,end:source.length,
   runs:[...(source?[{text:'\n'}]:[]),...insertedRuns]});
  renderRichText(replaceRecipeRanges(runs,changes));
  recipeDirty=true;
  selectedLine=index;
  rawSelection={selectionStart:recipeText().split('\n').slice(0,index).reduce((sum,line)=>sum+line.length+1,0),selectionLength:0};
  renderRecipe();
  steps.rows[index]?.focus({preventScroll:true});
  steps.rows[index]?.scrollIntoView({block:'nearest'});
 }
 const insertStep=actionButton(stepMenu,'插入已复制步骤',()=>{
  if(insertStep.disabled)return;
  closeStepMenu();
  steps.rows[selectedLine]?.focus({preventScroll:true});
  const source=recipeText(),lines=source?source.split('\n'):[];
  const index=Math.min(Math.max(0,selectedLine+1),lines.length);
  const copiedJump=jumpReference(copiedStep.line);
  const copiedRuns=copiedStep.runs;
  if(copiedJump){
   const target=Number(copiedJump[2]);
   if(source!==copiedStep.source||target<1||target>index||!lines[target-1]?.trim()){
    notify('无法保留复制的 Goto 跳转目标，请在目标步骤下方插入，或重新复制。');
    return;
   }
  }
  insertRecipeSteps(source,lines,index,copiedRuns,1);
  if(copiedJump)copiedStep.source=recipeText();
  notify('已插入第 '+(index+1)+' 步。');
 });
 insertStep.title='将已复制的步骤插入选中行下方';
 const removeStep=toolbarStepAction('删除步骤',deleteStep);
 steps.addEventListener('contextmenu',event=>{
  const row=event.target.closest('tr');
  if(row?.parentElement!==steps)return;
  event.preventDefault();
  if(state?.busy||state?.runningRecipe)return;
  row.click();
  updateStepMenuButtons();
  menuRecipe=recipeText();
  menuLine=selectedLine;
  stepMenu.hidden=false;
  stepMenu.style.left=Math.max(0,Math.min(event.clientX,innerWidth-stepMenu.offsetWidth))+'px';
  stepMenu.style.top=Math.max(0,Math.min(event.clientY,innerHeight-stepMenu.offsetHeight))+'px';
  stepMenu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
 });
 document.addEventListener('pointerdown',event=>{if(!stepMenu.contains(event.target))closeStepMenu();});
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!stepMenu.hidden){
   closeStepMenu();
   steps.rows[selectedLine]?.focus({preventScroll:true});
  }
 });
 addEventListener('resize',closeStepMenu);


 steps.addEventListener('dblclick',event=>{
  const row=event.target.closest('tr');
  if(row?.parentElement!==steps||state?.busy||state?.runningRecipe)return;
  const original=recipeText(),lines=original.split('\n'),index=row.sectionRowIndex;
  const line=lines[index]?.trim();
  if(!line)return;
  const start=lines.slice(0,index).reduce((offset,value)=>offset+value.length+1,0);
  function apply(text){
   if(state?.busy||state?.runningRecipe||recipeText()!==original){
    notify('配方已变更或正在运行，请关闭编辑窗口后重试。');
    return false;
   }
   renderRichText(replaceRecipeRanges(recipeRuns(),[{start,end:start+lines[index].length,text}]));
   recipeDirty=true;
   selectedLine=index;
   rawSelection={selectionStart:start,selectionLength:0};
   renderRecipe();
   return true;
  }
  const scoped=ElecCode.readStep(line);
  const serial=ElecCode.readSerialDownload(line);
  if(serial||scoped?.settings){
   window.openVariableScan({kind:serial||scoped.metric==='-'?'send':scoped.settings.kind||'multi',
    saved:scoped,serialHex:serial?.hex,serialTime:serial?.time,script:scoped?.settings?.script??$('#editor').value,definitions:scoped?.settings?.definitions??window.ElecProjectParameters(),product:product.value,
    timeUnit:recipeDisplayTimeUnit,save:apply});
   return;
  }
  const type=line.split(/\s+/)[0];
  openOrdinaryStep(type,lines,index,index,apply,line);
 });

 function openOrdinaryStep(type,lines,index,before,apply,line=''){
  const dialog=document.createElement('dialog');
  dialog.className='project-editor pe-discard-dialog recipe-step-dialog';
  dialog.setAttribute('aria-label',index===null?'添加步骤':'编辑第 '+(index+1)+' 步');
  dialog.innerHTML='<form method="dialog"><h3></h3><div class="recipe-step-fields"></div><p role="status"></p><footer><button>取消</button></footer></form>';
  dialog.querySelector('h3').textContent=dialog.getAttribute('aria-label');
  const fields=dialog.querySelector('.recipe-step-fields');
  const note=text=>{dialog.querySelector('[role=status]').textContent=text;};
  const commit=text=>{if(apply(text))dialog.close();};
  if(['Pattern','DownLoad','Read','Save','Goto','Lv','Flicker','DelayMs','Delay','Position','CKH','CKV','VGH','VGL','VCOM','Gamma'].includes(type)){
   renderRecipeStepFields({fields,type,lines,index,before,describeStep:value=>[value.trim().split(/\s+/)[0]],
    timeFactor:()=>recipeDisplayTimeUnit==='s'?1000:1,
    updateTimeField:(control,ms)=>updateRecipeStepTimeField(control,ms,recipeDisplayTimeUnit),note,applyStep:commit});
   if(!fields.querySelector('button'))dialog.querySelector('footer button').textContent='关闭';
  }else{
   const label=document.createElement('label'),input=document.createElement('input');
   input.value=line;label.append('步骤原文',input);fields.append(label);
   const save=document.createElement('button');
   save.type='button';save.className='primary';save.textContent='应用到当前步骤';
   save.onclick=()=>{if(input.value.trim())commit(input.value.trim());else note('请输入步骤原文。');};
   fields.append(save);
  }
  for(const button of fields.querySelectorAll('button'))button.type='button';
  dialog.onclose=()=>{dialog.remove();(steps.rows[selectedLine]||addStepMenu.button).focus({preventScroll:true});};
  document.body.append(dialog);dialog.showModal();
 }

 function addTemporaryStep(type){
  addStepMenu.close();
  addStepMenu.button.focus();
  if(state?.busy||state?.runningRecipe)return;
  const original=recipeText(),originalRuns=recipeRuns();
  let compiled;
  try{compiled=compileReadable(originalRuns);}
  catch(error){notify(error.message);return;}
  const runs=compiled?.runs??originalRuns;
  const source=runs.map(run=>run.text).join(''),lines=source?source.split('\n'):[];
  const selection=compiled?.lineAt(selectedLine)??selectedLine;
  const index=selection<0?lines.length:Math.min(selection+1,lines.length);
  const currentProduct=product.value,currentTest=test.value;
  function save(result){
   if(state?.busy||state?.runningRecipe||recipeText()!==original||product.value!==currentProduct||test.value!==currentTest){
    notify('配方已变更或正在运行，请关闭添加窗口后重试。');
    return false;
   }
   const added=Array.isArray(result)?result:[result];
   if(!added.length)return false;
   const text=added.join('\n');
   if(source.length+text.length+(source?1:0)>200000){
    notify('配方过长，请减少下发步骤。');
    return false;
   }
   insertRecipeSteps(source,lines,index,[{text}],added.length,runs);
   notify('已添加 '+added.length+' 个临时步骤。');
   return true;
  }
  if(['multi','send','send-series'].includes(type)){
   window.openVariableScan({kind:type,script:$('#editor').value,definitions:window.ElecProjectParameters(),
    product:currentProduct,timeUnit:recipeDisplayTimeUnit,save});
  }else{
   openOrdinaryStep(type,lines,null,index,save);
  }
 }
 for(const [type,label] of [
  ['multi','参数扫描'],['send','下发 Code'],['send-series','多步骤下发'],
  ['Pattern','Pattern · 图案'],['DownLoad','DownLoad · 原始下发'],
  ['Read','Read · 读取代码文件'],['Save','Save · 保存结果'],['Goto','Goto · 跳转'],
  ['Lv','Lv · 亮度'],['Position','Position · 移动位置'],['Flicker','Flicker · 闪烁'],['DelayMs','Delay · 延时']
 ]){
  actionButton(addStepMenu.menu,label,()=>addTemporaryStep(type));
 }

 let previewIndex=-1,previewText=null,activePoint=0;
 function previewPoints(){
  const running=state?.runningRecipe&&Number.isInteger(state.currentLine)&&state.currentLine>=0;
  const index=running?state.currentLine:selectedLine;
  const line=recipeText().split('\n')[index]||'';
  const point=running?Number(state.fields?.['recipe.scanPoint']||0):0;
  if(index!==previewIndex||line!==previewText){
   previewIndex=index;previewText=line;activePoint=0;
   const data=ElecCode.pointData(line);
   if(data){
    const table=document.createElement('table');
    const head=table.createTHead().insertRow();
    ['测点',...data.labels].forEach(label=>{const th=document.createElement('th');th.scope='col';th.textContent=label;head.append(th);});
    const tbody=table.createTBody();
    data.rows.forEach((values,i)=>{
     const row=tbody.insertRow();
     [i+1,...values].forEach(value=>row.insertCell().textContent=value);
    });
    result.replaceChildren(table);
   }else result.textContent=line?'此步骤没有扫描测点。':'请选择一个扫描步骤。';
  }
  if(point===activePoint)return;
  result.querySelector('.lab-running-point')?.classList.remove('lab-running-point');
  const row=result.querySelector('tbody')?.rows[point-1];
  row?.classList.add('lab-running-point');
  if(row&&points.offsetWidth)row.scrollIntoView({block:'nearest',inline:'nearest'});
  activePoint=point;
 }
 const render=renderRecipe;renderRecipe=function(){
  const source=recipeText();
  if(!stepMenu.hidden&&(state?.busy||state?.runningRecipe||source!==menuRecipe||selectedLine!==menuLine))closeStepMenu();
  render();updateNextButton();const lines=source.split('\n');
  const defaultVcomSummary=' · 恢复 Panel 默认 Vcom（未设则保留末点）';
  [...steps.rows].forEach((row,i)=>{
   const scoped=ElecCode.readStep(lines[i]);
   if(scoped&&Array.isArray(scoped.modules)&&Array.isArray(scoped.values)){
    const single=ElecCode.singleScanSummary(scoped);
    row.cells[1].textContent=single?single.name+' 单参数扫描':scoped.metric==='-'?'下发 Code':'参数扫描';
    row.cells[2].textContent=scoped.metric==='-'&&!scoped.needsCode?ElecCode.downloadSummary(scoped):single?.range??scoped.modules.join(' + ');
    row.cells[3].textContent=single?.spacing??(scoped.metric==='-'?'一次':scoped.values.length+' 点');
    row.cells[5].textContent=displayRecipeTime(scoped.time)+(scoped.metric==='-'?'':' · '+scoped.metric);
    if(scoped.applyBest){
     const count=scoped.settings?.axes?.filter(axis=>axis.selected).length;
     row.cells[5].textContent+=count>1?' · 下发 Flicker 最佳整组参数':' · 下发最佳 Vcom';
    }else if(scoped.metric==='Flicker'&&scoped.labels?.some(label=>/^VCOM\//i.test(label)))
     row.cells[5].textContent+=defaultVcomSummary;
    return;
   }
   const raw=ElecCode.readSerialDownload(lines[i]);
   if(raw){
    row.cells[1].textContent='下发 Code';
    row.cells[2].textContent=ElecCode.serialDownloadSummary(raw.hex);
    row.cells[3].textContent='一次';
    row.cells[5].textContent=displayRecipeTime(raw.time);
    return;
   }
   const serial=/^DownLoad[ \t]+(.+)$/i.exec(lines[i].trim());
   if(serial){
    row.cells[1].textContent='下发 Code';
    row.cells[2].textContent=ElecCode.serialDownloadSummary(serial[1]);
    return;
   }
   const scan=ElecCode.readLegacyScan(lines[i]);
   if(!scan){
    const legacy=/^\s*(VCOM|VGH|VGL|CKV|CKH)\s+\S+\s+\S+\s+\S+\s+\S+(?:\s+(\S+))?/i.exec(lines[i]);
    if(legacy){
     row.cells[1].textContent=legacy[1].toUpperCase()+' 单参数扫描';
     if(legacy[1].toUpperCase()==='VCOM')row.cells[5].textContent+=legacy[2]?.toLowerCase()==='true'?' · 下发最佳 Vcom':defaultVcomSummary;
    }
    return;
   }
   const single=ElecCode.singleScanSummary(scan);
   row.cells[1].textContent=single?single.name+' 单参数扫描':'多参数扫描';
   row.cells[2].textContent=[scan.axes.map(axis=>isGray(axis)?scan.pattern+' · '+axis:axis).join(' + '),
    ElecCode.singleScanCodeRange(scan),scan.mode,scan.rows.length+' 点'].filter(Boolean).join(' · ');
   if(single){row.cells[2].textContent=single.range;row.cells[3].textContent=single.spacing;}
   row.cells[2].textContent+=' · '+(scan.metric==='Lv'?'亮度':'Flicker');
   row.cells[5].textContent=displayRecipeTime(scan.delay);
   if(scan.metric==='Flicker'&&scan.axes.includes('VCOM'))row.cells[5].textContent+=defaultVcomSummary;
  });
  previewPoints();
 };
 steps.addEventListener('click',previewPoints);
 steps.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')previewPoints();});
 addEventListener('native-state',()=>{updateProjectButtons();previewPoints();updateNextButton();});
 previewPoints();
 addEventListener('native-state',function initial(){
  if(!state?.authorized)return;
  removeEventListener('native-state',initial);loadProject(true);
 });
})();

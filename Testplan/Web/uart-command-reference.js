'use strict';
(() => {
 const panel=document.getElementById('uart');
 const input=document.getElementById('send-data');
 const reference=document.createElement('aside');
 reference.className='uart-command-reference';
 reference.innerHTML=`<header><h3>常用指令</h3><span role="status"></span></header>
 <div class="uart-command-controls" role="group" aria-label="指令分类">
 <button type="button" data-category="fixed" aria-pressed="true">固定指令</button>
 <button type="button" data-category="project" aria-pressed="false">项目常用指令</button></div>
 <input type="search" aria-label="搜索串口指令" placeholder="搜索指令、说明或示例帧">
 <div class="uart-command-list" aria-label="指令列表"></div>
 <footer><button type="button">管理固定指令</button></footer>`;
 panel.querySelector('.body').append(reference);
 document.dispatchEvent(new Event('electest:uart-command-layout'));
 const search=reference.querySelector('input'),list=reference.querySelector('.uart-command-list');
 const status=reference.querySelector('[role=status]');
 const categories=reference.querySelectorAll('[data-category]'),manageFixed=reference.querySelector('footer button');
 let category='fixed';
 const storage='ElecTest2026.fixedUartCommands.v1';
 function readRows(value){
  const rows=JSON.parse(value);
  if(!Array.isArray(rows)||rows.some(row=>!Array.isArray(row)||row.length!==3||row.some(cell=>typeof cell!=='string')))
   throw Error('常用指令配置格式无效。');
  return rows;
 }
 function fixedRows(rows){
  return rows.filter(([, , frame])=>frame.trim())
   .sort(([first],[second])=>Number(second==='AA97')-Number(first==='AA97'));
 }
 let fixed=uartCommandRows;
 try{fixed=fixedRows(readRows(localStorage.getItem(storage)??JSON.stringify(fixed)));}catch{}
 function manage(title,commands,save){
  const modal=document.createElement('dialog');
  modal.className='project-editor pe-discard-dialog uart-command-manager';
  modal.setAttribute('aria-label',title);
  modal.innerHTML=`<form><h3></h3><label>指令 <select aria-label="选择要编辑的指令"></select></label>
  <label>名称 <input required aria-label="名称"></label><label>说明 <input aria-label="说明"></label>
  <label>HEX 指令 <textarea rows="4" required aria-label="HEX 指令"></textarea></label>
  <p role="status"></p><footer><button type="button" data-delete>删除</button><button type="button" data-close>关闭</button><button class="primary">保存指令</button></footer></form>`;
  modal.querySelector('h3').textContent=title;
  const form=modal.querySelector('form'),select=modal.querySelector('select');
  const [name,description]=modal.querySelectorAll('input'),hex=modal.querySelector('textarea');
  const remove=modal.querySelector('[data-delete]'),status=modal.querySelector('[role=status]');
  const controls=[...form.querySelectorAll('input, textarea, select, button')];
  function edit(){
   const row=select.value===''?null:commands[Number(select.value)];
   [name.value,description.value,hex.value]=row??['','',''];
   remove.disabled=!row;
  }
  function refresh(index=''){
   select.replaceChildren(new Option('新增指令',''),...commands.map(([code,description],index)=>new Option([code,description].filter(Boolean).join(' · '),index)));
   select.value=index;
   edit();
  }
  async function persist(next,index){
   controls.forEach(control=>control.disabled=true);
   try{await save(next);commands=next;refresh(index);status.textContent='已保存。';}
   catch(error){status.textContent=error.message;}
   finally{controls.forEach(control=>control.disabled=false);remove.disabled=select.value==='';}
  }
  select.onchange=edit;
  form.onsubmit=event=>{
   event.preventDefault();
   const code=name.value.trim(),frame=hex.value.trim();
   try{if(!code)throw Error('请输入名称。');ElecSerialInput.parse(frame,'HEX','none');}
   catch(error){status.textContent=error.message;return;}
   const next=commands.slice(),index=select.value===''?next.length:Number(select.value);
   next[index]=[code,description.value.trim(),frame];
   void persist(next,String(index));
  };
  remove.onclick=async()=>{
   const index=Number(select.value);
   if(await ElecConfirm('删除「'+commands[index][0]+'」？'))await persist(commands.filter((_,i)=>i!==index),'');
  };
  modal.querySelector('[data-close]').onclick=()=>modal.close();
  modal.onclose=()=>modal.remove();
  refresh();
  document.body.append(modal);modal.showModal();
 }
 window.ElecUartCommands={readRows,manage,fixed:()=>fixed};
 manageFixed.onclick=()=>manage('管理固定指令',fixed,next=>{
  const ordered=fixedRows(next);
  localStorage.setItem(storage,JSON.stringify(ordered));fixed=ordered;render();
 });
 let selected=null;
 const locked=()=>!!state?.busy||!!running;
 function fill(frame){
  if(locked()||!frame)return;
  const mode=panel.querySelector('input[name=encoding][value=HEX]');
  const ending=document.getElementById('send-ending');
  input.value=frame;
  mode.checked=true;
  mode.dispatchEvent(new Event('change',{bubbles:true}));
  ending.value='none';
  ending.dispatchEvent(new Event('change',{bubbles:true}));
  input.dispatchEvent(new Event('input',{bubbles:true}));
 }
 function select(command,button){
  selected=command;
  for(const item of list.children)item.setAttribute('aria-pressed',String(item===button));

 }
 const shortNames=new Map([
  ['AA72','初始化完成'],
  ['AA89','Gamma 校验']
 ]);
 function render(){
  const terms=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const commands=category==='fixed'?fixed:window.ElecProjectCommands?.()??[];
  const matches=commands.filter(([code,description,frame])=>{
   const text=[code,description,frame].join(' ').toLowerCase();
   return terms.every(term=>text.includes(term));
  });
  list.replaceChildren();
  for(const command of matches){
   const [code,description,frame]=command;
   const button=document.createElement('button');
   button.type='button';
   const label=document.createElement('strong'),name=document.createElement('span');
   label.textContent=code;name.textContent=category==='fixed'&&uartCommandRows.some(row=>row[0]===code&&row[1]===description)
    ?shortNames.get(code)??description:description;
   button.append(label,name);
   button.setAttribute('aria-pressed','false');
   button.onclick=()=>{
    select(command,button);
    fill(frame);
   };
   if(category==='fixed'){
    button.ondblclick=()=>{
     if(locked()||!frame)return;
     fill(frame);
     panel.querySelector('button[data-action="send"]').click();
    };
   }
   list.append(button);
   if(command===selected)select(command,button);
  }
  status.textContent=matches.length+' 条';
 }
 search.oninput=render;
 for(const button of categories)button.onclick=()=>{
  if(category===button.dataset.category)return;
  category=button.dataset.category;
  for(const item of categories)item.setAttribute('aria-pressed',String(item===button));
  selected=null;
  render();
 };
 let previousProjectCommands;
 addEventListener('electest:uart-commands',()=>{
  const commands=window.ElecProjectCommands?.();
  if(previousProjectCommands===commands)return;
  previousProjectCommands=commands;
  if(category==='project')render();
 });
 render();
})();

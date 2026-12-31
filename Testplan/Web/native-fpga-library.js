'use strict';
(()=>{
const panel=document.querySelector('#patterns');
const library=document.querySelector('#pattern-grid');
const categories=panel.querySelector('.pattern-categories');
categories.previousElementSibling?.querySelector('#pattern-count')?.parentElement.setAttribute('hidden','');
const controls=document.createElement('section');
controls.id='fpga-controls';
controls.innerHTML='<div class="fpga-library-heading"><b>PATTERN LIBRARY</b><small></small></div><div class="row"><select aria-label="图案分类"></select><input type="search" placeholder="搜索名称或 HEX 编号" aria-label="搜索图案"></div>';
categories.replaceWith(controls);
const layout=document.createElement('div');layout.className='fpga-layout';
const catalog=document.createElement('div');catalog.className='fpga-catalog';
controls.before(layout);layout.append(catalog);catalog.append(controls,library);
const select=controls.querySelector('select'),search=controls.querySelector('input');
const tabs=document.createElement('div');tabs.className='fpga-tabs';controls.append(tabs);
const organize=document.createElement('button');
organize.type='button';organize.textContent='整理图案';organize.hidden=true;
controls.querySelector('.fpga-library-heading').append(organize);
select.hidden=true;
const details=document.createElement('section');
details.id='fpga-details';
const adjustment=document.createElement('details');adjustment.open=true;adjustment.className='fpga-adjustment';
const summary=document.createElement('summary');summary.textContent='参数调整';adjustment.append(summary,details);
const splitter=document.createElement('div');
splitter.className='fpga-splitter';
splitter.tabIndex=0;
splitter.setAttribute('role','separator');
splitter.setAttribute('aria-orientation','vertical');
splitter.setAttribute('aria-label','调整图案库宽度');
catalog.after(splitter);
function resizeCatalog(width){
 const total=layout.clientWidth-12;
 const min=Math.min(260,total*.35),max=Math.max(min,total-320);
 const size=Math.min(max,Math.max(min,width));
 layout.style.setProperty('--fpga-catalog-width',size/total*100+'%');
 splitter.setAttribute('aria-valuenow',String(Math.round(size/total*100)));
}
splitter.onpointerdown=event=>{
 if(event.button!==0)return;
 event.preventDefault();
 splitter.setPointerCapture(event.pointerId);
};
splitter.onpointermove=event=>{
 if(splitter.hasPointerCapture(event.pointerId))resizeCatalog(event.clientX-layout.getBoundingClientRect().left);
};
splitter.onkeydown=event=>{
 if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
 event.preventDefault();
 resizeCatalog(catalog.clientWidth+(event.key==='ArrowLeft'?-20:20));
};
function arrange(){
 const expanded=panel.classList.contains('expanded');
 organize.hidden=!expanded;
 if(expanded)layout.append(adjustment);
 else layout.prepend(adjustment);
}
new MutationObserver(arrange).observe(panel,{attributes:true,attributeFilter:['class']});arrange();
for(const id of ["red","gray","back"])panel.querySelector("#"+id)?.closest("fieldset")?.setAttribute("hidden","");
const legacy=[...library.children];
const originalActions=legacy.map(card=>card.onclick);
const commonSingleValueCodes=new Set(patternDefinitions.map(def=>String(def[3]).split(',').filter(Boolean))
 .filter(([kind])=>kind==='1').map(([,code])=>code));
const flickerRows=fpgaRows.filter(row=>/^flicker\s*-/i.test(row.name)&&!commonSingleValueCodes.has(row.code));

const shortNames={red:'红',green:'绿',blue:'蓝',gray128:'灰'};
const labels={
 '00':['红 R','绿 G','蓝 B'],'20':['偶数行灰阶'],'45':['奇数行灰阶','偶数行灰阶'],
 '68':['红 R','绿 G','蓝 B'],'69':['红 R','绿 G','蓝 B'],'7E':['上段灰阶','中段灰阶','下段灰阶'],
 '6F':['首格灰阶','横向格数','纵向格数'],'5D':['左上角灰阶'],'6D':['白边宽度（行）','横向格数','纵向格数'],
 '5E':['背景灰阶',null],'5F':['背景灰阶',null],'60':['背景灰阶',null],
 'A2':['背景灰阶',null,null],'7F':['红段亮度','绿段亮度','蓝段亮度'],
 '90':['第一灰阶','第二灰阶'],'1E':['中间区域灰阶'],'1F':[null],
 '80':['中心窗 R','中心窗 G','中心窗 B'],'85':['红 R','绿 G','蓝 B'],
 '26':['起始灰阶','阶数',null],'28':['起始灰阶','阶数',null],
 '3A':['红 R','绿 G','蓝 B'],'3C':['红 R','绿 G','蓝 B'],'39':['红 R','绿 G','蓝 B'],'3B':['红 R','绿 G','蓝 B'],
 '8F':['中心点 R','中心点 G','中心点 B'],'91':['线条灰阶','背景灰阶',null],
 'A4':['白框灰阶','左右白框宽度','上下白框宽度'],'A1':['背景灰阶','左右边距','上下边距'],
 'A0':['离边界位置','水平参数','垂直参数']
};
for(const code of ['01','02','03','04','05','06','07','08','09','0A','0B','0C','58','59','4A','50','53','5B'])labels[code]=['背景灰阶'];
for(const code of ['15','16','17','18','19','1A','1B','1C','4B','4C','9C','9F','A7'])labels[code]=['图案灰阶'];
for(const code of ['64','65','66','67'])labels[code]=['外围图案灰阶','中心窗灰阶'];
const hex=n=>n.toString(16).toUpperCase().padStart(2,'0');
const normalizeFrame=frame=>frame.replace(/\s+/g,' ').toUpperCase();
function patternParameters(row){
 const frame=normalizeFrame(row.frame);
 const tokens=frame.split(' ');
 const valid=/^AA 02(?: [A-F0-9]{2})+ 0F 00 12 48$/.test(frame)&&tokens[3]===row.code&&(tokens.length-8)%2===0;
 const pending=row.yellow||!valid||['25','27','A3','1F','5A','A5','3E','42','C9','CA'].includes(row.code);
 const params=valid?tokens.slice(4,-4).filter((_,i)=>i%2===1).map(v=>parseInt(v,16)):[];
 const solid=row.code==='00',parameters=[];
 function number(label,value,max,apply){
  const parameter={label,value,max,apply};parameters.push(parameter);return parameter;
 }
 if(solid&&params.length===3){
  const channel={12:0,13:1,14:2}[row.row];
  if(channel===undefined)number('灰阶',params[0],255,(b,v)=>b.fill(v));
  ['R','G','B'].forEach((label,i)=>{
   number(label,params[i],255,(b,v)=>b[i]=v).scan=channel===undefined||channel===i;
  });
 }
 if(!pending){
  if(['6B','6C','81','84','A6','A8'].includes(row.code)&&params.length===3){
   const window=['6B','6C'].includes(row.code),mask=window?15:['81','84'].includes(row.code)?3:255;
   number('背景灰阶',params[0],255,(b,v)=>b[0]=v);
   if(window){const color=number('窗口颜色',(params[1]>>7)&1,1,(b,v)=>{b[1]=(b[1]&127)|(v<<7);});color.choices=['黑色','白色'];}
   number(window?(row.code==='6B'?'窗口垂直起点':'窗口水平起点'):row.code==='A6'?'行分界':row.code==='A8'?'列分界':row.code==='81'?'红框边长':'红框宽度',((params[1]&mask)<<8)|params[2],(mask<<8)|255,(b,v)=>{b[1]=(b[1]&~mask)|(v>>8);b[2]=v&255;});
  }else if(['51','73','4F'].includes(row.code)&&params.length===3){
   number('背景灰阶',params[0],255,(b,v)=>b[0]=v);
   for(const [label,index,shift] of [['上边线颜色',1,4],['下边线颜色',1,0],['左边线颜色',2,4],['右边线颜色',2,0]]){
    number(label+'（0–7）',(params[index]>>shift)&7,7,(b,v)=>b[index]=(b[index]&~(7<<shift))|(v<<shift));
   }
  }else if(!solid){
   const channel={103:0,104:1,105:2,108:0,109:1,110:2,113:0,118:0,119:1,120:2}[row.row];
   params.forEach((v,i)=>{
    const label=labels[row.code]?.[i];
    if(channel!==undefined){if(i===channel)number('灰阶',v,255,(b,n)=>b[i]=n);}
    else if(label)number(label,v,255,(b,n)=>b[i]=n);
   });
  }
 }
 const unverified=params.length>0&&!solid&&!['6B','6C','81','84','A6','A8','51','73','4F'].includes(row.code)&&params.length>(labels[row.code]?.length||0);
 if(unverified){parameters.length=0;}

 function makeFrame(bytes){
  return ['AA','02',...tokens.slice(2,-4).map((v,i)=>i>=2&&i%2?hex(bytes[(i-3)/2]):v),'0F','00','12','48'].join(' ');
 }
 return {frame,valid,pending,params,parameters,unverified,makeFrame};
}
const crosstalkWindows={
 '01':[[33.33,33.33,33.33,33.33]],'07':[[33.33,33.33,33.33,33.33]],
 '02':[[0,33.33,75,33.33],[75,33.33,0,33.33]],
 '08':[[0,33.33,75,33.33],[75,33.33,0,33.33]],
 '04':[[33.33,66.67,33.33,0],[33.33,0,33.33,66.67]],
 '0A':[[33.33,66.67,33.33,0],[33.33,0,33.33,66.67]],
 '5E':[[25,25,25,25]],'80':[[33.33,33.33,33.33,33.33]],
 '1E':[[33.33,41.67,33.33,41.67]]
};
function supportsAdjustment(row){
 return row.code==='00'||row.code==='20'||row.isDotPattern||Object.hasOwn(crosstalkWindows,row.code)||flickerRows.includes(row);
}
function drawCrosstalk(surface,code){
 for(const inset of crosstalkWindows[code]){
  const window=document.createElement('span');window.className='fpga-window-center';
  window.style.inset=inset.map(percent=>percent+'%').join(' ');
  surface.append(window);
 }
 if(code==='1E')surface.classList.add('fpga-crosstalk-x');
}
function colorCrosstalk(surface,code,bytes){
 const gray=value=>'rgb('+[value,value,value].join(',')+')';
 surface.style.setProperty('--gray',gray(code==='80'?127:bytes[0]));
 surface.style.setProperty('--window',code==='80'?'rgb('+bytes.join(',')+')':
  gray(code==='5E'?bytes[1]:['07','08','0A'].includes(code)?255:0));
}
let selectedId=null;
addEventListener('native-state',markSelected);
function show(entry){
 const row=entry.row;
 const source=entry.source||entry;
 details.replaceChildren();
 const title=entry.source||patternNames.has(entry.id)?entry.label:({'01':'三分之一黑框','07':'三分之一白框'})[row.code]||entry.label;
 summary.textContent='参数调整 · '+title;

 const preview=document.createElement('figure');preview.className='fpga-annotated';details.append(preview);
 if(Object.hasOwn(crosstalkWindows,row.code)){
  const drawing=document.createElement('div');drawing.className='fpga-window';
  drawCrosstalk(drawing,row.code);
  if(['01','07','5E'].includes(row.code))
   drawing.insertAdjacentHTML('beforeend','<span class="fpga-bg-label">↙ 背景灰阶</span><span class="fpga-fixed-label">中心窗 · 固定</span>');
  preview.append(drawing);
 }else if(row.code==='00'){const swatch=document.createElement('div');swatch.className='fpga-solid';preview.append(swatch);}else if(row.dotPreview||row.reloadPreview){
  const tile=document.createElement('div');
  tile.className='fpga-dot-preview';
  tile.setAttribute('role','img');
  tile.setAttribute('aria-label',row.name);
  tile.style.backgroundImage='url("'+row.tile+'")';
  const description=document.createElement('div');
  description.className='fpga-dot-description';
  if(row.reloadPreview){
   description.textContent=row.reloadPreview;
  }else if(row.code==='16'){
   description.textContent='奇数像素列点亮 R、B，偶数像素列点亮 G，所有行使用相同排列。';
  }else if(row.code==='17'){
   description.textContent='横向每 1 个像素、纵向每 1 行切换亮暗，同一像素的 R、G、B 同时亮或暗。';
  }else{
   const [,lines,dots]=row.tile.match(/([12])line([12])dot-tile[.]png$/);
   description.textContent='横向每 '+dots+' 个子像素、纵向每 '+lines+' 行切换亮暗。';
  }
  const caption=document.createElement('figcaption');
  caption.className='fpga-dot-description';
  caption.textContent='一个正方形像素由 R、G、B 三个子像素组成。';
  preview.append(description,tile,caption);
 }else if(row.image){const img=new Image();img.src=row.image;img.alt=row.name;preview.append(img);}else if(row.swatch){const swatch=document.createElement('div');swatch.className='fpga-solid';swatch.style.background=row.swatch;if(swatch.style.backgroundImage.startsWith('url('))swatch.style.backgroundSize='contain';preview.append(swatch);}
 const note=document.createElement('small');note.textContent=row.code==='80'?'背景色由设备固件设置，可调整中心窗 RGB。':row.note||'';note.hidden=!note.textContent||!!row.reloadPreview;details.append(note);
 const {frame,valid,pending,params,parameters,unverified,makeFrame}=patternParameters(row);
 const form=document.createElement('div');form.className='fpga-params';details.append(form);
 const out=document.createElement('code');details.append(out);
 const status=document.createElement('small');details.append(status);
 const controls=[];
 const solid=row.code==='00';
 let grayInput,useGray=false,saveButton;
 if(solid&&params.length===3){
  form.classList.add('fpga-solid-params');
  ['R','G','B'].forEach((label,i)=>number(label,params[i],255,(bytes,value)=>bytes[i]=value));
  const grayLabel=document.createElement('label');grayLabel.className='fpga-solid-gray';grayLabel.textContent='灰阶';
  const gray=document.createElement('input');gray.type='number';gray.min=0;gray.max=255;gray.step=1;gray.required=true;
  gray.setAttribute('aria-label','纯色灰阶');gray.value=params.every(value=>value===params[0])?params[0]:'';
  gray.placeholder='0–255';
  grayInput=gray;
  gray.oninput=()=>{useGray=true;update();};
  grayLabel.append(gray);form.append(grayLabel);
 }
 function number(label,value,max,apply){
  const el=document.createElement('label');el.textContent=label;
  const input=document.createElement('input');input.type='number';input.min=0;input.max=max;input.step=1;input.value=value;
  input.oninput=()=>{useGray=false;update();};input.onfocus=()=>preview.classList.add('parameter-focused');input.onblur=()=>preview.classList.remove('parameter-focused');el.append(input);form.append(el);controls.push({input,apply,max});
 }
 function adjustedBytes(gray=false){
  if(gray){
   const value=grayInput.valueAsNumber;
   return grayInput.value!==''&&grayInput.validity.valid?[value,value,value]:null;
  }
  const bytes=[...params];
  for(const {input,apply,max} of controls){
   const value=input.valueAsNumber;
   if(!Number.isInteger(value)||value<0||value>max)return null;
   apply(bytes,value);
  }
  return bytes;
 }
 function update(){
  const bytes=adjustedBytes(useGray);
  if(saveButton)saveButton.disabled=!bytes;
  if(!bytes){out.textContent='参数超出范围';return;}
  if(Object.hasOwn(crosstalkWindows,row.code))colorCrosstalk(preview,row.code,bytes);
  if(solid)preview.style.setProperty("--solid","rgb("+bytes.join(",")+")");
  out.textContent=valid?makeFrame(bytes):row.frame||'资料未提供可用示例帧';
 }
 if(!pending&&!solid){
  for(const parameter of parameters){
   const {label,value,max,apply,choices}=parameter;
   if(!choices){number(label,value,max,apply);continue;}
   const field=document.createElement('label');field.textContent=label;
   const color=document.createElement('select');color.append(...choices.map((name,i)=>new Option(name,String(i))));
   color.value=String(value);color.onchange=()=>{apply(params,Number(color.value));update();};field.append(color);form.append(field);
  }
 }
 status.textContent=pending||unverified?'待确认 · 查看资料示例':controls.length?'':'固定画面';
 const button=document.createElement('button');
 button.type='button';button.textContent='应用到设备';
 const allowedCustom=valid&&!pending&&!unverified&&supportsAdjustment(source.row);
 const canApply=allowedCustom||!!row.original;
 button.disabled=!canApply;
 if(!canApply)status.textContent='仅预览 · 指令待实机确认';
 async function sendFrame(commandFrame){
  const reply=await native('serial.send',{fields:{'serial.send':commandFrame,'serial.sendMode':'HEX','serial.ending':'none'}});
  applyState(reply.state,true);
  status.textContent='已发送';
 }
 async function applyPattern(gray=false){
  const bytes=adjustedBytes(gray);
  if(!bytes)return;
  const commandFrame=makeFrame(bytes);
  const edited=controls.length>0&&commandFrame!==frame;
  if(row.original&&!edited&&!gray){await row.original();return;}
  if(!allowedCustom){status.textContent='调整值仅供预览。请重新选择图案以应用原预设。';return;}
  await sendFrame(commandFrame);
 }
 button.onclick=safe(()=>{useGray=false;update();return applyPattern();});
 if(solid&&grayInput){
  button.textContent='应用 RGB';
  button.className='fpga-apply-rgb';
  form.append(button);
  const grayButton=document.createElement('button');grayButton.type='button';grayButton.textContent='应用 Gray';grayButton.className='fpga-apply-gray';
  grayButton.disabled=!canApply;
  grayButton.onclick=safe(async()=>{
   if(!grayInput.reportValidity()){notify('请输入 0–255 的整数灰阶。');return;}
   useGray=true;update();await applyPattern(true);
  });
  form.append(grayButton);
 }else details.append(button);
 if(allowedCustom&&controls.length){
  saveButton=document.createElement('button');saveButton.type='button';saveButton.className='fpga-save-pattern';
  saveButton.textContent='另存为图案';
  saveButton.onclick=()=>{
   const bytes=adjustedBytes(useGray);
   if(bytes)openSavePattern(source,makeFrame(bytes),entry.label);
  };
  if(solid&&grayInput)form.append(saveButton);
  else{
   const actions=document.createElement('div');
   actions.className='fpga-pattern-actions';
   button.replaceWith(actions);
   actions.append(button,saveButton);
  }
 }
 update();
 return async()=>{
  if(!state?.authorized||!state?.serialConnected)return;
  const paused=state.runningRecipe&&state.paused&&state.pauseRequested;
  if(row.original?(!state.busy||paused):(allowedCustom&&!state.busy)){
   try{await applyPattern();}catch(error){status.textContent=error.message;notify(error.message);}
  }
 };
}
const fullCardSwatches=new Set([
 'pictureBox28','pictureBox29','pictureBox31','pictureBox32',
 'pictureBox3','pictureBox4',
 'pictureBox18','pictureBox19','pictureBox20','pictureBox25','pictureBox26','pictureBox27',
 'pictureBox21','pictureBox22','pictureBox23','pictureBox24','pictureBox30'
]);
const commonCards=legacy.map((card,index)=>{
 const [label,,,rawTag,source,,tile]=patternDefinitions[index];
 const tag=String(rawTag).split(',').filter(Boolean);
 const usable=/^[0-3]$/.test(tag[0]);
 const name=({'1/3黑框':'Crosstalk 1/3 黑框','1/3白框':'Crosstalk 1/3 白框'})[label]||label;
 card.lastElementChild.textContent=name;
 const swatch=card.firstElementChild;
 if(swatch.style.backgroundImage.startsWith('url(')){
  swatch.style.backgroundSize=fullCardSwatches.has(source)?'100% 100%':'contain';
 }
 const row={name,code:tag[1]||'',frame:usable?'AA 02 '+tag.slice(1).map(value=>'00 '+value).join(' ')+' 0F 00 12 48':'',
  note:'',tile,dotPreview:!!tile,isDotPattern:tile?.endsWith('dot-tile.png'),swatch:patternDefinitions[index][2],original:usable?originalActions[index]:null,
  row:({'pictureBox5':12,'pictureBox6':13,'pictureBox7':14,'preset.r100':12,'preset.g100':13,'preset.b100':14})[source]};
 return {id:source,card,row,label:name,category:'常用'};
});
const reloadDescriptions={
 '15':'相邻像素列亮暗交替，所有行使用相同排列。',
 '3C':'相邻像素列亮暗交替，亮列显示指定颜色。',
 '39':'横向每 1 个像素、纵向每 1 行切换亮暗，亮格显示指定颜色。',
 '19':'横向每 1 个像素、纵向每 2 行切换亮暗。',
 '3A':'横向每 1 个像素、纵向每 2 行切换亮暗，亮格显示指定颜色。',
 '3E':'横向每 1 个像素、纵向每 2 行切换亮暗，亮格显示绿色。',
 '42':'横向每 1 个像素、纵向每 2 行切换亮暗，亮格显示蓝色。',
 '1B':'横向每 1 个像素、纵向每 4 行切换亮暗。',
 '1C':'横向每 1 个像素、纵向每 4 行交替点亮 R、B 或 G。',
 '3B':'横向每 1 个像素、纵向每 4 行切换亮暗，亮格显示指定颜色。',
 'A7':'横向每 2 个子像素、纵向每 4 行切换亮暗。'
};
const flickerCards=flickerRows.map(row=>{
 const reloadPreview=reloadDescriptions[row.code];
 const tile=reloadPreview?'pattern-presets/flicker-'+row.row+'-tile.png':null;
 if(tile)Object.assign(row,{tile,reloadPreview});
 const card=document.createElement('button');
 card.type='button';card.className='pattern-card';
 if(tile||row.image){
  const img=new Image();
  img.loading='lazy';img.src=tile||row.image;img.alt='';card.append(img);
 }
 const label=(row.code==='42'?'flicker - B 2 dot inversion':shortNames[row.name])||({'01':'Crosstalk 1/3 黑框','07':'Crosstalk 1/3 白框','20':'1×1 Bar','45':'1×1 Bar（双灰阶）'})[row.code]||row.name;
 const caption=document.createElement('span');
 caption.textContent=label;card.append(caption);
 return {id:'fpga:'+row.row,card,row,label,category:'Flicker 和重载'};
});
const cards=new Map();
 function scanPattern(entry){
  const {id,label,row}=entry;
  const {code,frame}=row;
  return {id,label,code,frame,row:row.row,yellow:row.yellow};
 }
 window.ElecScanPatterns=()=>[...cards.values()].map(scanPattern).filter(pattern=>window.ElecScanPatternParameters(pattern).parameters.length);
 window.ElecScanPatternParameters=pattern=>{
  const config=patternParameters(pattern);
  const parameters=config.pending||config.unverified?[]:config.parameters.filter(parameter=>parameter.scan!==false);
  const group=pattern.code==='00'?'纯色 / RGB':parameters.some(p=>p.label.includes('灰阶'))?
   (parameters.every(p=>p.label.includes('灰阶'))?'灰阶':'灰阶与其他参数'):
   (parameters.some(p=>/[RGB]/.test(p.label))?'RGB 通道':'其他参数');
  return {group,parameters,makeFrame(values){
   const bytes=[...config.params];
   for(const [label,value] of values){
    const parameter=parameters.find(item=>item.label===label);
    if(!parameter||!Number.isInteger(value)||value<0||value>parameter.max)throw Error('图案参数无效：'+label);
    parameter.apply(bytes,value);
   }
   return config.makeFrame(bytes).replace(/ /g,'');
  }};
 };

function registerCard(entry){
 cards.set(entry.id,entry);
 entry.card.dataset.patternId=entry.id;
 entry.card.lastElementChild.title=entry.label;
 entry.card.onclick=safe(()=>{
  selectedId=entry.id;markSelected();
  adjustment.scrollTop=0;
  return show(entry)();
 });
}
for(const entry of [...commonCards,...flickerCards])registerCard(entry);

const layoutKey='electest.pattern-catalog.v1';
function readStorage(){
 try{return JSON.parse(localStorage.getItem(layoutKey)||'null');}
 catch{return null;}
}
function loadPreset(preset){
 const oldDotIds={'fpga:107':'pictureBox12','fpga:112':'preset.2line1dot',
  'fpga:123':'preset.1line2dot','fpga:124':'preset.2line2dot'};
 const source=cards.get(oldDotIds[preset?.source]||preset?.source);
 if(!source||source.source||!supportsAdjustment(source.row)||!/^custom:[\da-f-]{36}$/.test(preset.id)||cards.has(preset.id)
  ||typeof preset.name!=='string'||!preset.name.trim()||preset.name.length>48||typeof preset.frame!=='string'||typeof preset.category!=='string')return false;
 const original=normalizeFrame(source.row.frame).split(' ');
 const tokens=preset.frame.split(' ');
 if(tokens.length!==original.length||!tokens.every((value,index)=>/^[A-F0-9]{2}$/.test(value)
  &&((index>=5&&index<tokens.length-4&&index%2===1)||value===original[index])))return false;
 const card=source.card.cloneNode(true);
 card.removeAttribute('data-source');
 card.removeAttribute('title');
 card.classList.remove('active');
 card.setAttribute('aria-label',preset.name);
 card.lastElementChild.textContent=preset.name;
 if(source.row.code==='00'||Object.hasOwn(crosstalkWindows,source.row.code)){
  const swatch=document.createElement('span');swatch.className='swatch';
  if(source.row.code==='00')swatch.style.backgroundColor='#'+[tokens[5],tokens[7],tokens[9]].join('');
  else {
   swatch.classList.add('fpga-custom-window');
   drawCrosstalk(swatch,source.row.code);
   colorCrosstalk(swatch,source.row.code,tokens.slice(4,-4).filter((_,index)=>index%2).map(value=>parseInt(value,16)));
  }
  card.replaceChildren(swatch,card.lastElementChild);
 }
 registerCard({id:preset.id,card,label:preset.name,category:preset.category,source,
  row:{...source.row,frame:preset.frame,original:null}});
 return true;
}
const stored=readStorage();
let presets=Array.isArray(stored?.presets)?stored.presets.filter(loadPreset):[];
let patternNames=new Map(Object.entries(stored?.names||{}).filter(([id,name])=>
 cards.has(id)&&!cards.get(id).source&&typeof name==='string'&&name.trim()&&name.length<=48));
function setCardName(id,name){
 const entry=cards.get(id);
 entry.label=name;
 entry.card.setAttribute('aria-label',name);
 entry.card.lastElementChild.textContent=name;
 entry.card.lastElementChild.title=name;
}
for(const [id,name] of patternNames)setCardName(id,name);
function writeCatalog(nextGroups,nextPresets=presets,nextNames=patternNames){
 localStorage.setItem(layoutKey,JSON.stringify({groups:nextGroups,presets:nextPresets,names:Object.fromEntries(nextNames)}));
}
function readCatalog(saved){
 const groups=[],seen=new Set();
 for(const group of saved){
  if(typeof group?.name!=='string'||!group.name.trim()||!Array.isArray(group.ids)||groups.some(item=>item.name===group.name))continue;
  const ids=[];
  for(const id of group.ids){
   if(cards.has(id)&&!seen.has(id)){ids.push(id);seen.add(id);}
  }
  groups.push({name:group.name,ids});
 }
 for(const entry of cards.values()){
  if(seen.has(entry.id))continue;
  let group=groups.find(item=>item.name===entry.category);
  if(!group){group={name:entry.category,ids:[]};groups.push(group);}
  // Place new Dot patterns beside the legacy Dotcheck slot in saved layouts.
  const dotIndex=entry.row.isDotPattern
   ?group.ids.findLastIndex(id=>cards.get(id).row.isDotPattern):-1;
  group.ids.splice(dotIndex<0?group.ids.length:dotIndex+1,0,entry.id);
 }
 return groups;
}
let groups=readCatalog(Array.isArray(stored)?stored:Array.isArray(stored?.groups)?stored.groups:[]);
function renderTabs(preferred){
 select.replaceChildren(...groups.map(group=>new Option(group.name)));
 if(groups.some(group=>group.name===preferred))select.value=preferred;
 tabs.replaceChildren(...groups.map(group=>{
  const tab=document.createElement('button');
  tab.type='button';tab.textContent=group.name;tab.title=group.name;
  tab.onclick=()=>{select.value=group.name;render();library.scrollTop=0;adjustment.scrollTop=0;};
  return tab;
 }));
}
function markSelected(){
 const paused=state?.runningRecipe&&state.paused&&state.pauseRequested;
 for(const card of library.children){
  card.classList.toggle('active',card.dataset.patternId===selectedId);
  card.disabled=!state?.authorized||!!state.busy&&!paused;
 }
}
function render(){
 for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab.textContent===select.value));
 const q=search.value.trim().toLowerCase().replace(/^0x/,'');
 const visible=(groups.find(group=>group.name===select.value)?.ids||[])
  .map(id=>cards.get(id)).filter(entry=>!q||(entry.row.code+' '+entry.row.name+' '+entry.label).toLowerCase().includes(q));
 library.replaceChildren(...visible.map(entry=>entry.card));
 controls.querySelector('small').textContent=visible.length+' 个图案';
 const selected=visible.find(entry=>entry.id===selectedId)||visible[0];
 selectedId=selected?.id??null;
 if(selected)show(selected);
 else{details.textContent='没有匹配的图案';summary.textContent='参数调整';}
 markSelected();
}
function openSavePattern(source,frame,label){
 const dialog=document.createElement('dialog');
 dialog.className='fpga-organizer fpga-save-dialog';
 dialog.setAttribute('aria-label','另存为图案');
 dialog.innerHTML='<form><header><h2>另存为图案</h2></header>'
  +'<label>图案名称 <input aria-label="图案名称" maxlength="48" required></label>'
  +'<label>保存到 <select aria-label="保存分类"></select></label>'
  +'<footer><output role="status"></output><button type="button">取消</button><button class="primary" type="submit">保存</button></footer></form>';
 const name=dialog.querySelector('input'),category=dialog.querySelector('select'),feedback=dialog.querySelector('output');
 name.value=label.slice(0,43)+' 自定义';
 category.replaceChildren(...groups.map(group=>new Option(group.name)));
 category.value=select.value;
 dialog.querySelector('form').onsubmit=event=>{
  event.preventDefault();
  const title=name.value.trim();
  if(!title){feedback.textContent='请输入图案名称。';name.focus();return;}
  const preset={id:'custom:'+crypto.randomUUID(),source:source.id,frame,name:title,category:category.value};
  const next=structuredClone(groups);
  next.find(group=>group.name===preset.category).ids.push(preset.id);
  if(!loadPreset(preset)){feedback.textContent='无法保存此图案的参数。';return;}
  try{writeCatalog(next,[...presets,preset]);}
  catch{
   cards.delete(preset.id);feedback.textContent='无法保存图案，请检查本地存储权限。';return;
  }
  presets.push(preset);groups=next;selectedId=preset.id;
  search.value='';renderTabs(preset.category);render();dialog.close();
  cards.get(preset.id).card.focus();
 };
 const trigger=document.activeElement;
 dialog.querySelector('button[type=button]').onclick=()=>dialog.close();
 dialog.onclose=()=>{dialog.remove();if(trigger?.isConnected)trigger.focus();};
 document.body.append(dialog);dialog.showModal();name.select();
}
function openOrganizer(){
 const draft=structuredClone(groups);
 const draftNames=new Map(patternNames);
 const draftPresets=new Map(presets.map(preset=>[preset.id,{...preset}]));
 let current=draft.find(group=>group.name===select.value)||draft[0];
 let picked=current.ids.includes(selectedId)?selectedId:current.ids[0]??null,dragged=null;
 const dialog=document.createElement('dialog');
 dialog.className='fpga-organizer';
 dialog.setAttribute('aria-label','整理图案');
 dialog.innerHTML='<header><h2>整理图案</h2><button data-cancel type="button">关闭</button></header>'
  +'<div class="fpga-organizer-tools"><label>分类 <select aria-label="整理分类"></select></label>'
  +'<button data-add type="button">新增分类</button><button data-rename type="button">分类重命名</button>'
  +'<button data-delete type="button">删除空分类</button></div>'
  +'<ol aria-label="图案顺序"></ol>'
  +'<div class="fpga-organizer-tools"><button data-up type="button">上移</button><button data-down type="button">下移</button>'
  +'<label>移动到 <select aria-label="目标分类"></select></label><button data-move type="button">移动</button>'
  +'<button data-rename-pattern type="button">重命名图案</button><button data-delete-pattern type="button">删除图案</button></div>'
  +'<footer><output role="status"></output><button data-cancel type="button">取消</button><button data-save class="primary" type="button">保存</button></footer>';
 const find=selector=>dialog.querySelector(selector);
 const category=find('[aria-label="整理分类"]'),target=find('[aria-label="目标分类"]'),list=find('ol');
 const feedback=message=>{find('output').textContent=message;};
 function refresh(){
  category.replaceChildren(...draft.map(group=>new Option(group.name)));
  category.value=current.name;
  const destination=target.value;
  target.replaceChildren(...draft.filter(group=>group!==current).map(group=>new Option(group.name)));
  if([...target.options].some(option=>option.value===destination))target.value=destination;
  list.replaceChildren(...current.ids.map(id=>{
   const name=draftPresets.get(id)?.name??draftNames.get(id)??cards.get(id).label;
   const item=document.createElement('li'),button=document.createElement('button');
   item.draggable=true;button.type='button';button.textContent=name;
   button.title=name;
   button.setAttribute('aria-pressed',String(id===picked));
   button.onclick=()=>{picked=id;refresh();list.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});};
   item.ondragstart=event=>{
    dragged=id;
    event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',id);
   };
   item.ondragend=()=>{dragged=null;};
   item.ondragover=event=>{if(dragged&&dragged!==id){event.preventDefault();event.dataTransfer.dropEffect='move';}};
   item.ondrop=event=>{
    event.preventDefault();
    const from=current.ids.indexOf(dragged),to=current.ids.indexOf(id);
    if(from>=0&&from!==to){
     [picked]=current.ids.splice(from,1);
     current.ids.splice(to,0,picked);
     refresh();
    }
    dragged=null;
   };
   item.append(button);return item;
  }));
  const index=current.ids.indexOf(picked);
  find('[data-up]').disabled=index<=0;
  find('[data-down]').disabled=index<0||index>=current.ids.length-1;
  find('[data-move]').disabled=index<0||!target.options.length;
  find('[data-delete]').disabled=!!current.ids.length||draft.length===1;
  find('[data-rename-pattern]').disabled=index<0;
  find('[data-delete-pattern]').disabled=!draftPresets.has(picked);
 }
 function switchCategory(group,selected=group.ids[0]??null){
  current=group;picked=selected;list.scrollTop=0;feedback('');refresh();
 }
 async function editName(create){
  const entered=await ElecPrompt(create?'新增图案分类':'重命名分类',create?'':current.name);
  if(entered===null)return;
  const name=entered.trim();
  if(!name||name.length>32||draft.some(group=>group.name===name&&(create||group!==current))){
   feedback('分类名称不能为空或重复，最多 32 个字符。');return;
  }
  if(create){
   const group={name,ids:[]};
   draft.push(group);switchCategory(group);
  }else{current.name=name;feedback('');refresh();}
 }
 function reorder(delta){
  const index=current.ids.indexOf(picked),next=index+delta;
  if(index<0||next<0||next>=current.ids.length)return;
  [current.ids[index],current.ids[next]]=[current.ids[next],current.ids[index]];
  refresh();list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
 }
 category.onchange=()=>switchCategory(draft.find(group=>group.name===category.value));
 find('[data-add]').onclick=()=>editName(true);
 find('[data-rename]').onclick=()=>editName(false);
 find('[data-rename-pattern]').onclick=async()=>{
  const id=picked,entry=cards.get(id),preset=draftPresets.get(id);
  if(!entry)return;
  const entered=await ElecPrompt('重命名图案',preset?.name??draftNames.get(id)??entry.label);
  if(entered===null)return;
  const name=entered.trim();
  if(!name||name.length>48){feedback('图案名称不能为空，最多 48 个字符。');return;}
  if(preset)preset.name=name;else draftNames.set(id,name);
  feedback('');refresh();
 };
 find('[data-delete-pattern]').onclick=async()=>{
  const id=picked,preset=draftPresets.get(id);
  if(!preset||!await ElecConfirm('保存整理结果后将删除「'+preset.name+'」。',{
   title:'删除图案',submit:'删除',danger:true
  }))return;
  const index=current.ids.indexOf(id);
  current.ids.splice(index,1);draftPresets.delete(id);
  picked=current.ids[index]??current.ids.at(-1)??null;
  feedback('');refresh();
 };
 find('[data-delete]').onclick=()=>{
  if(current.ids.length||draft.length<2)return;
  draft.splice(draft.indexOf(current),1);switchCategory(draft[0]);
 };
 find('[data-up]').onclick=()=>reorder(-1);
 find('[data-down]').onclick=()=>reorder(1);
 find('[data-move]').onclick=()=>{
  const destination=draft.find(group=>group.name===target.value);
  const index=current.ids.indexOf(picked);
  if(!destination||index<0)return;
  destination.ids.push(...current.ids.splice(index,1));
  switchCategory(destination,picked);
 };
 find('[data-save]').onclick=()=>{
  const nextPresets=draft.flatMap(group=>group.ids.filter(id=>draftPresets.has(id))
   .map(id=>({...draftPresets.get(id),category:group.name})));
  try{writeCatalog(draft,nextPresets,draftNames);}
  catch{feedback('无法保存图案整理结果，请检查本地存储权限。');return;}
  for(const preset of presets)if(!draftPresets.has(preset.id))cards.delete(preset.id);
  for(const {id,name,category} of nextPresets){
   const entry=cards.get(id);
   entry.category=category;
   setCardName(id,name);
  }
  patternNames=draftNames;
  for(const [id,name] of patternNames)setCardName(id,name);
  presets=nextPresets;
  groups=draft;renderTabs(current.name);render();dialog.close();
 };
 dialog.querySelectorAll('[data-cancel]').forEach(button=>button.onclick=()=>dialog.close());
 dialog.onclose=()=>{dialog.remove();organize.focus();};
 refresh();document.body.append(dialog);dialog.showModal();
}
organize.onclick=openOrganizer;
select.onchange=render;search.oninput=render;
renderTabs();
render();
})();

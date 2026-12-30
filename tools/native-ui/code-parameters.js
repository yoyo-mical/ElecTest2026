'use strict';
window.ElecCode = (() => {
 const legacy = /^(CKH|CKV|VGH|VGL|VCOM|EQ)$/i;
 const draftMarker='// 待填写 Code';
 const isDraftCode=source=>source.split(/\r?\n/).some(line=>line.trim()===draftMarker);
 const placeholder = /^(?:([0-9a-f])?\{\{([a-z][\w]*)\}\}|([a-z][\w]*))$/i;
 const hex = n => n.toString(16).toUpperCase().padStart(2,'0');
 function encode(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for(let offset=0;offset<bytes.length;offset+=8192)binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
  return btoa(binary);
 }
 const decode = value => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value), c => c.charCodeAt(0))));
 function parameterToken(token) {
  const match=placeholder.exec(token);
  return match&&(match[2]||!/^[0-9A-F]+$/i.test(token))?match:null;
 }
 function parse(source, definitions = []) {
  const lines = source.replace(/\/\*[\s\S]*?\*\//g,comment=>comment.replace(/[^\n]/g,'')).split(/\r?\n/);
  const blocks = [], outside = [];
  const ends = new Map(lines.map((line,index)=>[line.trim().toUpperCase(),index]));
  let block;
  for (const [index,line] of lines.entries()) {
   const marker = /^\/\/([\w\u3400-\u9fff][\w\u3400-\u9fff .-]*)$/.exec(line.trim());
   const end = block && marker?.[1].toUpperCase() === ('END'+block.name).toUpperCase();
   if (end) { block.end=index;blocks.push(block); block = null; continue; }
   if (marker && ends.get(('//END'+marker[1]).toUpperCase())>index) {
    if (block || blocks.some(b=>b.name.toUpperCase()===marker[1].toUpperCase())) throw Error('模块重复或嵌套：'+marker[1]);
    block = {name:marker[1], start:index, lines:[], parameters:new Map()};
    continue;
   }
   const raw = line.split('//')[0].trim();
   if (!raw) continue;
   if (!block) { outside.push({index,raw}); continue; }
   const tokens = raw.split(/\s+/);
   const parameters = tokens.map(token => {
    const match = parameterToken(token);
    if (!match) return null;
    const name = match[2]||match[3];
    const key = name.toUpperCase();
    if (!block.parameters.has(key)) {
     const config = definitions.find(d=>d.module.toUpperCase()===block.name.toUpperCase())?.values?.[key];
     block.parameters.set(key,{name,key,block:block.name,value:config?.value||'',options:config?.options||[]});
    }
    return {key,prefix:match[1]||'2'};
   });
   block.lines.push({index,tokens,parameters});
  }
  if (block) throw Error('模块缺少结束标记：'+block.name);
  return {blocks,outside};
 }
 function sourceHighlight(source, blocks) {
  if(!blocks){
   try{blocks=parse(source).blocks;}catch{blocks=[];}
  }
  const moduleLines=new Set(blocks.flatMap(block=>block.lines.map(line=>line.index)));
  const visible=source.replace(/\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)/g,comment=>comment.replace(/[^\r\n]/g,' ')).split(/\r?\n/);
  return (line,index)=>{
   const fragment=document.createDocumentFragment();
   let start=0;
   for(const token of visible[index].matchAll(/\S+/g)){
    const parameter=parameterToken(token[0]);
    if(!parameter||(!moduleLines.has(index)&&!parameter[2]&&!legacy.test(token[0])))continue;
    fragment.append(line.slice(start,token.index));
    start=token.index+token[0].length;
    const mark=document.createElement('mark');
    mark.className='script-parameter-token';
    mark.textContent=line.slice(token.index,start);
    fragment.append(mark);
   }
   fragment.append(line.slice(start));
   return fragment;
  };
 }
 function validate(parameter, value) {
  const text = String(value??'').trim().toUpperCase().padStart(2,'0');
  if (!/^[\dA-F]{1,2}$/i.test(String(value??'').trim()) || (parameter.options.length&&!parameter.options.includes(text)))
   throw Error(parameter.block+' / '+parameter.name+'：请填写有效的两位 HEX 值');
  return text;
 }
 function renderLine(line, replace) {
  return line.tokens.map((token,i)=>line.parameters[i] ? line.parameters[i].prefix+replace(line.parameters[i].key) : token).join(' ');
 }
 function definitions(body, metadata='', legacyDefault='') {
  const parsed = parse(body);
  const saved = metadata ? JSON.parse(metadata) : [];
  if(!Array.isArray(saved))throw Error('参数配置格式无效。');
  return parsed.blocks.map(block=>{
   const previous = saved.find(d=>d.module===block.name)?.values || {};
   const values = Object.fromEntries([...block.parameters].map(([key,p])=>{
    const config = previous[key] || {};
    const options = config.options || [];
    if(!Array.isArray(options)||options.some(v=>typeof v!=='string'||!/^[0-9A-F]{2}$/.test(v)))throw Error('档位应为两位 HEX。');
    const value = config.value ?? (parsed.blocks.length===1&&block.parameters.size===1?legacyDefault:'');
    return [key,{value:value?validate({...p,options},value):'',options}];
   }));
   return {module:block.name,values};
  });
 }
 function scanStep({axes,rows,time,metric,patternConfig,settings,applyBest}, parsed, implicit, fixed = []) {
  const selected = new Set([...axes.filter(a=>!a.gray).map(a=>a.block),...fixed]);
  const modules = parsed.blocks.filter(b=>selected.has(b.name));
  const parameters = [];
  if(modules.length!==selected.size)throw Error('配方引用的模块已不存在。');
  const template = modules.flatMap(block=>block.lines.map(line=>renderLine(line,key=>{
   const parameter = block.parameters.get(key);
   let at = parameters.findIndex(p=>p.parameter===parameter);
   if(at<0) {
    const axis = axes.findIndex(a=>!a.gray&&a.block===block.name&&a.name.toUpperCase()===key);
    at = parameters.push({parameter,axis,fixed:axis<0?validate(parameter,implicit?.[block.name]?.[key]??parameter.value):null})-1;
   }
   return '@'+at+'@';
  })));
  if(parameters.length>128)throw Error('每步最多 128 个参数。');
  const byteLength=template.reduce((sum,line)=>{
   const sample=line.replace(/@[0-9]+@/g,'00');
   if(!/^[0-9a-f]+(?: [0-9a-f]+)*$/i.test(sample)||(sample.length+1)%4)
    throw Error('模块包含无效指令，扫描要求完整的 16 位字。');
   return sum+(sample.length+1)/2;
  },0);
  if(byteLength>1024)throw Error('单点 Code 最多 512 字。');
  const patternAxes=axes.flatMap((axis,index)=>axis.gray?[{axis,index}]:[]);
  const values=rows.map(row=>parameters.map(p=>p.axis<0?p.fixed:validate(p.parameter,hex(row[p.axis]))).join(''));
  const data={modules:modules.map(m=>m.name),labels:parameters.map(p=>p.parameter.block+'/'+p.parameter.name),
   template,values,gray:'-',settings};
  if(patternAxes.length){
   data.patternLabels=patternAxes.map(({axis})=>axis.name);
   data.patternValues=rows.map(row=>patternAxes.map(({index})=>row[index]));
   data.patternFrames=rows.map(row=>patternConfig.makeFrame(patternAxes.map(({axis,index})=>[axis.patternField,row[index]])));
  }
  if(applyBest)data.applyBest=true;
  if (JSON.stringify(data).length>250000) throw Error('扫描数据过长，请缩小测点范围。');
  return 'ScopedScan '+time+' '+metric+' '+encode(data);
 }
 function downloadSummary(step){
  const modules=step.modules.join(' + ');
  const value=step.values[0];
  const parameters=typeof value==='string'?(step.labels??[]).flatMap((label,index)=>{
   const byte=value.slice(index*2,index*2+2);
   return /^[0-9a-f]{2}$/i.test(byte)?[label.split('/').at(-1)+' = '+byte.toUpperCase()]:[];
  }):[];
  const remark=step.settings?.remark;
  if(parameters.length===1&&parameters[0].startsWith(modules+' = '))return [parameters[0],remark].filter(Boolean).join(' · ');
  const detail=parameters.length?parameters.join('，'):(step.template??[]).join(' ');
  return [modules,detail,remark].filter(Boolean).join(' · ');
 }
 function readSerialDownload(line){
  const match=/^SerialHex[ \t]+(\d+)[ \t]+(.+)$/i.exec(line.trim());
  return match?{time:Number(match[1]),hex:match[2]}:null;
 }
 function serialDownloadSummary(value){
  const compact=value.replace(/\s+/g,'');
  return /^(?:[0-9a-f]{2})+$/i.test(compact)?compact.toUpperCase().match(/../g).join(' '):value;
 }
 function readStep(line) {
  const m=/^ScopedScan (\d+) (Lv|Flicker|-) ([A-Za-z0-9+/=]+)$/.exec(line||'');
  if(!m)return null;
  try {return {...decode(m[3]),time:Number(m[1]),metric:m[2]};} catch {return null;}
 }
 function draftStep(line){
  const scan=readStep(line);
  if(!Array.isArray(scan?.modules)||!scan.modules.every(name=>typeof name==='string'&&name)||
   !Array.isArray(scan.labels)||!scan.labels.every(label=>typeof label==='string'&&label.includes('/'))||
   !Array.isArray(scan.values)||!scan.values.length||!['-','00','01','07'].includes(scan.gray)||
   !scan.values.every(row=>typeof row==='string'&&/^[0-9A-F]*$/.test(row)&&row.length===2*(scan.labels.length+(scan.gray==='-'?0:1))))return null;
  const {time,metric,settings,...payload}=scan;
  const {script,definitions,...editable}=settings||{};
  return 'ScopedScan '+time+' '+metric+' '+encode({...payload,template:[],settings:editable,needsCode:true});
 }
 function bindDraftStep(line,script,definitions){
  const scan=readStep(line);
  if(!scan?.needsCode||isDraftCode(script)||!Array.isArray(scan.modules)||!Array.isArray(scan.labels))return line;
  const selected=new Set(scan.modules.map(name=>name.toUpperCase()));
  const blocks=parse(script,definitions).blocks.filter(block=>selected.has(block.name.toUpperCase()));
  if(blocks.length!==selected.size||blocks.some(block=>!block.lines.length))return line;
  const labels=scan.labels.map(label=>label.toUpperCase());
  const parameters=blocks.flatMap(block=>[...block.parameters.keys()].map(key=>block.name.toUpperCase()+'/'+key));
  if(parameters.length!==labels.length||parameters.some(key=>!labels.includes(key)))return line;
  const template=blocks.flatMap(block=>block.lines.map(instruction=>renderLine(instruction,
   key=>'@'+labels.indexOf(block.name.toUpperCase()+'/'+key)+'@')));
  if(template.some(line=>{
   const example=line.replace(/@[0-9]+@/g,'00');
   return !/^[0-9A-F]+(?: [0-9A-F]+)*$/i.test(example)||(example.length+1)%4!==0;
  })||template.reduce((size,line)=>size+line.replace(/@[0-9]+@/g,'00').length+1,0)>2048)return line;
  const {time,metric,needsCode,...payload}=scan;
  return 'ScopedScan '+time+' '+metric+' '+encode({...payload,template,settings:{...scan.settings,script,definitions}});
 }
 function readLegacyScan(line){
  const match=/^MultiScan (\d+) (Lv|Flicker) (00|01|07|-) ([A-Z,]+) ([\dA-F;]+)(?: ([A-Za-z0-9+/=]+))?$/.exec(line||'');
  if(!match)return null;
  const names=match[4].split(',');
  let saved={};
  try{saved=JSON.parse(atob(match[6]||''));}catch{}
  return {delay:match[1],metric:match[2],pattern:saved.pattern||({'01':'三分之一黑框','07':'三分之一白框'})[match[3]]||'纯色灰',
   axes:names.map(axis=>axis==='GRAY'?(match[3]==='00'?'纯色灰阶':'背景灰阶'):axis),
   mode:['同步步进','指定组合','自动遍历'][saved.mode]||'指定组合',
   rows:match[5].split(';').map(row=>(row.match(/../g)||[]).map(v=>parseInt(v,16)))};
 }
 function singleScanCodeRange(scan){
  if(!scan||scan.metric==='-')return '';
  if(Array.isArray(scan.rows)){
   if(scan.axes?.length!==1||!legacy.test(scan.axes[0]))return '';
   const first=scan.rows[0]?.[0],last=scan.rows.at(-1)?.[0];
   return [first,last].every(Number.isInteger)?hex(first)+' → '+hex(last):'';
  }
  if(scan.gray!=='-'||scan.patternFrames||!Array.isArray(scan.labels)||!Array.isArray(scan.values))return '';
  let column=0;
  if(Array.isArray(scan.settings?.axes)){
   const axes=scan.settings.axes.filter(axis=>axis?.selected&&!axis.gray);
   if(axes.length!==1)return '';
   const label=(axes[0].block+'/'+axes[0].name).toUpperCase();
   column=scan.labels.findIndex(name=>String(name).toUpperCase()===label);
   if(column<0)return '';
  }else if(scan.labels.length!==1)return '';
  const codeAt=row=>typeof row==='string'?row.slice(column*2,column*2+2).toUpperCase():'';
  const first=codeAt(scan.values[0]),last=codeAt(scan.values.at(-1));
  return [first,last].every(code=>/^[0-9A-F]{2}$/.test(code))?first+' → '+last:'';
 }
 function singleScanSummary(scan){
  const range=singleScanCodeRange(scan);
  if(!range)return null;
  const axis=scan.settings?.axes?.find(axis=>axis?.selected&&!axis.gray);
  const label=axis?axis.block+'/'+axis.name:scan.labels?.[0];
  const name=axis?.name??label?.split('/').at(-1)??scan.axes[0];
  const column=scan.labels?.findIndex(item=>item.toUpperCase()===label?.toUpperCase())??0;
  const points=scan.rows?.map(row=>row[0])??scan.values.map(row=>parseInt(row.slice(column*2,column*2+2),16));
  const step=points[1]-points[0];
  const spacing=Number.isInteger(step)&&step!==0&&points.slice(1).every((point,i)=>point-points[i]===step)
   ?'步长 '+Math.abs(step).toString(16).toUpperCase():points.length+' 点';
  return {name,range,spacing};
 }
 function pointData(line){
  const scoped=readStep(line.trim());
  if(scoped?.metric==='-')return null;
  if(Array.isArray(scoped?.labels)&&Array.isArray(scoped.values)){
   const gray=scoped.gray!=='-';
   return {labels:[...scoped.labels,...(gray?['灰阶']:scoped.patternLabels??[])],rows:scoped.values.map((value,index)=>[
    ...scoped.labels.map((_,i)=>value.slice(i*2,i*2+2)),
    ...(gray?[parseInt(value.slice(-2),16)]:scoped.patternValues?.[index]??[])
   ])};
  }
  const scan=readLegacyScan(line.trim());
  if(scan)return {labels:scan.axes,rows:scan.rows.map(row=>row.map((value,i)=>scan.axes[i].endsWith('灰阶')?value:hex(value)))};
  const [type,first,last,increment]=line.trim().split(/\s+/);
  const gamma=type==='Gamma';
  if(!gamma&&!['VCOM','VGH','VGL','CKH','CKV'].includes(type))return null;
  const start=gamma?0:parseInt(first,16),end=gamma?255:parseInt(last,16),step=parseInt(gamma?first:increment,16);
  if(![start,end,step].every(Number.isFinite)||step<=0||start<0||end<0||start>255||end>255||type==='VCOM'&&start>end)return null;
  const direction=start<=end?1:-1;
  return {labels:[gamma?'灰阶':type+'（HEX）'],rows:Array.from({length:1+Math.floor(Math.abs(end-start)/step)},(_,i)=>{
   const value=start+i*step*direction;
   return [gamma?value:hex(value)];
  })};
 }
 const singleScanSources=new Map(),singleScanIds=new Map();
 function showSingleScan(line){
  const raw=line.trim();
  const simple=/^(VCOM|VGH|VGL|CKV|CKH) ([\dA-F]{1,2}) ([\dA-F]{1,2}) ([\dA-F]{1,2}) (\d+)(?: (true|false))?$/i.exec(raw);
  if(simple){
   const [,name,start,end,step,time,best]=simple;
   const vcom=name.toUpperCase()==='VCOM';
   return `扫描 ${name.toUpperCase()} ${start.toUpperCase()} → ${end.toUpperCase()} 步长 ${step.toUpperCase()} 间隔 ${time}ms 测量 ${vcom?'Flicker '+(best?.toLowerCase()==='true'?'下发最佳':'恢复默认'):'Lv'}`;
  }
  const scoped=readStep(raw),scan=scoped||readLegacyScan(raw);
  const range=singleScanCodeRange(scan);
  if(!range)return line;
  const axis=scoped?.settings?.axes?.find(axis=>axis?.selected&&!axis.gray);
  const label=axis?axis.block+'/'+axis.name:scoped?.labels?.[0];
  const col=scoped?.labels.findIndex(item=>item.toUpperCase()===label?.toUpperCase())??0;
  const codes=scoped?scoped.values.map(row=>row.slice(col*2,col*2+2)):scan.rows.map(row=>hex(row[0]));
  const values=codes.map(code=>parseInt(code,16));
  const delta=values[1]-values[0];
  const uniform=delta&&values.slice(1).every((value,i)=>value-values[i]===delta);
  const name=label??scan.axes[0];
  const best=scan.metric==='Flicker'&&/^VCOM(?:\/|$)/i.test(name)?(scan.applyBest?' 下发最佳':' 恢复默认'):'';
  let id=singleScanIds.get(raw);
  if(!id){id=crypto.randomUUID().slice(-12);singleScanIds.set(raw,id);}
  const text=`扫描 ${name} ${uniform?range+' 步长 '+hex(Math.abs(delta)):'测点 '+codes.join(',')} 间隔 ${scan.time??scan.delay}ms 测量 ${scan.metric}${best} [配置 ${id}]`;
  singleScanSources.set(id,{raw,text,scoped,scan,col,name,codes});
  return text;
 }
 function compileSingleScan(line){
  const text=line.trim();
  if(!/^扫描(?:\s|$)/.test(text))return line;
  const match=/^扫描\s+(\S+)\s+(?:([\dA-F]{1,2})\s*→\s*([\dA-F]{1,2})\s+步长\s+([\dA-F]{1,2})|测点\s+([\dA-F]{1,2}(?:\s*,\s*[\dA-F]{1,2})*))\s+间隔\s+(\d+)\s*ms\s+测量\s+(Lv|Flicker)(?:\s+(下发最佳|恢复默认))?(?:\s+\[配置 ([\da-f]{12})\])?$/i.exec(text);
  if(!match)throw Error('单参数扫描格式无效。');
  const [,name,start,end,step,list,time,metricWord,writeback,id]=match;
  const metric=metricWord.toLowerCase()==='lv'?'Lv':'Flicker',best=writeback==='下发最佳';
  const amount=parseInt(step,16),first=parseInt(start,16),last=parseInt(end,16);
  if(!list&&!amount)throw Error('扫描步长必须大于 0。');
  if(!id){
   if(list||!/^(VCOM|VGH|VGL|CKV|CKH)$/i.test(name)||Number(time)>32767||
      (name.toUpperCase()==='VCOM')!==(metric==='Flicker')||(writeback&&metric!=='Flicker'))
    throw Error('此扫描需要原有配置，请从当前工作台的单参数扫描复制。');
   return [name,start,end,step].map(value=>value.toUpperCase()).concat(Number(time),name.toUpperCase()==='VCOM'?[String(best)]:[]).join(' ');
  }
  const entry=singleScanSources.get(id.toLowerCase());
  if(!entry||entry.name.toUpperCase()!==name.toUpperCase())throw Error('找不到此扫描的原配置，请在当前工作台重新复制该行。');
  if(text===entry.text)return entry.raw;
  if(Number(time)>1000000||(writeback&&(metric!=='Flicker'||!/^VCOM(?:\/|$)/i.test(name))))
   throw Error('检查扫描间隔和测量设置。');
  const codes=list?list.split(/\s*,\s*/).map(code=>hex(parseInt(code,16))):Array.from(
   {length:1+Math.floor(Math.abs(last-first)/amount)},(_,i)=>hex(first+i*Math.sign(last-first)*amount));
  if(codes.length>4096)throw Error('扫描最多支持 4096 个测点。');
  const {scoped,col,scan}=entry;
  if(!scoped){
   if(best)throw Error('此旧版组合扫描无法下发最佳值。');
   const tokens=entry.raw.split(/\s+/);
   tokens[1]=String(Number(time));tokens[2]=metric;tokens[5]=codes.join(';');
   return tokens.join(' ');
  }
  const {time:oldTime,metric:oldMetric,...data}=scoped;
  const changed=codes.join(',')!==entry.codes.join(',');
  if(changed){
   const fixed=scoped.values.map(row=>row.slice(0,col*2)+row.slice(col*2+2));
   if(fixed.some(value=>value!==fixed[0]))throw Error('该扫描还有随测点变化的固定参数，请在步骤表中修改测点。');
   const base=scoped.values[0];
   data.values=codes.map(code=>base.slice(0,col*2)+code+base.slice(col*2+2));
   const settings=data.settings;
   if(settings?.axes){
    const axes=settings.axes.map(axis=>axis.selected&&!axis.gray?{...axis,kind:'扫描',start:codes[0],end:codes.at(-1),step:hex(amount||1)}:axis);
    const columns=axes.filter(axis=>axis.selected&&!axis.gray);
    data.settings={...settings,axes,mode:'分段扫描',segments:[{axes,mode:'指定组合',combinations:codes.map(code=>columns.map(()=>code).join(' ')).join('\n')}]};
   }
  }
  data.applyBest=best;
  return 'ScopedScan '+Number(time)+' '+metric+' '+encode(data);
 }
 function projectSource(name, source) {
  if(parse(source).blocks.length)return source;
  const lines=source.trim().split(/\r?\n/);
  // Older project sheets put the preset title above its fixed instructions.
  if(lines[0].trim()===name)lines.shift();
  const commands=lines.map(line=>line.split('//')[0].trim()).filter(Boolean);
  if(!commands.length||!commands.every(line=>/^[\da-f]+(?:\s+[\da-f]+)*$/i.test(line)))return source;
  const marker=name.replace(/[^\w\u3400-\u9fff .-]/g,'_').trim()||'Code';
  return '//'+marker+'\n'+lines.join('\n')+'\n//END'+marker;
 }
 function isScoped(parsed) {
  return parsed.blocks.some(b=>!legacy.test(b.name)||[...b.parameters.values()].some(p=>!legacy.test(p.name)||p.options.length)||b.lines.some(l=>l.tokens.some(t=>t.includes('{{'))));
 }
 function codeSkeleton(source){
  return [draftMarker,...parse(source).blocks.flatMap(block=>[
   '//'+block.name,...[...block.parameters.values()].map(parameter=>'{{'+parameter.name+'}}'),'//END'+block.name
  ])].join('\n');
 }
 function completeDraftCode(source){
  if(!isDraftCode(source))return source;
  const {blocks,outside}=parse(source);
  const hasCommands=(lines)=>lines.every(line=>!/^\{\{\w+\}\}$/.test(line.tokens?.join(' ')??line.raw));
  if(!blocks.length&&!outside.length||!hasCommands(outside)||blocks.some(block=>!block.lines.length||!hasCommands(block.lines)))return source;
  return source.split('\n').filter(line=>line.trim()!==draftMarker).join('\n');
 }
 return {parse,sourceHighlight,projectSource,definitions,validate,renderLine,scanStep,downloadSummary,readSerialDownload,serialDownloadSummary,readStep,readLegacyScan,singleScanCodeRange,singleScanSummary,pointData,isScoped,legacy,hex,
  codeSkeleton,isDraftCode,completeDraftCode,draftStep,bindDraftStep,showSingleScan,compileSingleScan};
})();

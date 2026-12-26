"""Build the approved HTML35 interface with native-only device/data adapters."""
from pathlib import Path
import re,json,hashlib,shutil
root=Path(__file__).resolve().parents[1];approved=root/'ui/html35';source=approved/'index.html';out=root/'Testplan/Web';native=root/'tools/native-ui';s=source.read_text()
defs=json.loads(re.search(r'const defs=(\[.*?\]);let patternIndex',s,re.S)[1])
assert len(defs)==44
# Replace the legacy Dotcheck entry in place and keep its ID for saved catalogs.
dot_patterns=[
 ('1line1Dot','pictureBox12','18','7F'),
 ('1line2Dot','preset.1line2dot','9C','80'),
 ('2line1Dot','preset.2line1dot','1A','7F'),
 ('2line2Dot','preset.2line2dot','9F','80'),
]
dot_index=next(i for i,row in enumerate(defs) if row[4]=='pictureBox12')
defs[dot_index:dot_index+1]=[
 [name,'basic',f'url("pattern-presets/{name.lower()}.png") center / contain no-repeat',
  f'1,{code},{gray},,',pattern_id,'',f'pattern-presets/{name.lower()}-tile.png']
 for name,pattern_id,code,gray in dot_patterns
]
# Replace preview artwork while preserving the original hardware commands.
tiled_previews={'pictureBox11':'pixel-check-tile.png','pictureBox17':'flicker127-tile.png'}
for row in defs:
 if row[4] in tiled_previews:
  tile='pattern-presets/'+tiled_previews[row[4]]
  row[2]=f'url("{tile}") center / contain no-repeat'
  row.append(tile)
# Full-frame artwork based on the original checker counts and colour sequences.
clean_previews={
 'pictureBox14':'chess10x10.png',
 'pictureBox2':'color-bar-vertical.png',
 'pictureBox15':'color-bar-horizontal.png',
 'pictureBox1':'rgb-gradation.png',
 'pictureBox16':'color-gradation.png',
}
for row in defs:
 if row[4] in clean_previews:
  row[2]=f'url("pattern-presets/{clean_previews[row[4]]}") center / contain no-repeat'
 if row[3].startswith('0,00,'):
  row[2]='#'+''.join(row[3].split(',')[2:5])
# Hardware-tested 0x20 single-gray row bars, preserving approved library order/IDs.
for row in defs:
 if row[4] in ['pictureBox13','preset.bar127','preset.bar64']:
  gray={'pictureBox13':255,'preset.bar127':127,'preset.bar64':64}[row[4]]
  row[3]='1,20,'+format(gray,'02X')+',,'
  row[2]='repeating-linear-gradient(to bottom,#000 0px,#000 1px,rgb('+str(gray)+','+str(gray)+','+str(gray)+') 1px,rgb('+str(gray)+','+str(gray)+','+str(gray)+') 2px)'

# Remove every public runtime script, including all seeded measurement/executor code.
s=re.sub(r'<script\b[^>]*>.*?</script>','',s,flags=re.S)
s=s.replace('<html lang="zh-CN">','<html lang="zh-CN" data-theme="glass">')
s=re.sub(r'<header class="review">.*?</header>','',s,flags=re.S);s=re.sub(r'<div class="review-note">.*?</div>','',s,flags=re.S);s=re.sub(r'<footer class="help">.*?</footer>','',s,flags=re.S)
s=s.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; connect-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'">')
s=s.replace('<p class="section-label">CONNECTION / 串口设置</p>','')
s=s.replace('data-measure=','data-reading=')
for label,key in [('sx','sx'),('sy','sy'),('X','x'),('Y','y'),('Z','z'),('Flicker','jeita'),('F','fma')]:
 s=re.sub(r'(<div class="metric">)'+label+r' <b data-reading="[^"]*">.*?</b></div>',lambda m:m[1]+('JEITA · dB' if key=='jeita' else 'FMA · %' if key=='fma' else label)+' <b data-reading="'+key+'">—</b></div>',s)
s=re.sub(r'<div class="metric">dB <b data-reading="[^"]*">.*?</b></div>','',s)
s=re.sub(r'(<textarea id="send-data"[^>]*>).*?(</textarea>)',r'\1\2',s,flags=re.S)
for key in ['start-value','end-value','step-value']:s=s.replace('id="'+key+'" type="number"','id="'+key+'" type="text"')
s=re.sub(r'(<textarea class="editor"[^>]*>).*?(</textarea>)',r'\1\2',s,flags=re.S);s=re.sub(r'(<div id="raw-recipe"[^>]*>).*?(</div>)',r'\1\2',s,flags=re.S)
s=re.sub(r'(<select id="port">).*?(</select>)',r'\1\2',s,flags=re.S)
s=re.sub(r'<select id="chart-project".*?</select>','<span id="chart-project">等待当前测试</span>',s,flags=re.S)
s=s.replace('<th style="width:40px">#</th>','<th style="width:40px">序号</th>',1)
# Remove the desktop Recipe toolbar's format action.
s=s.replace('<button id="recipe-format" data-icon="format">格式刷</button>','',1)
# Keep the hidden legend node used by the shared SVG renderer.
s=s.replace('<input type="checkbox" checked>DownCOM','<input id="downcom" type="checkbox">DownCOM')
s=s.replace('<div class="logo" data-icon="bolt"></div>','<div class="logo"><img class="brand-app-icon" src="brand-icon.svg" alt="ElecTest2026"></div>')
s=s.replace('<div class="recipe-toolbar">','<div class="recipe-toolbar"><button id="bold-recipe" data-icon="format">加粗</button><button id="italic-recipe">斜体</button>')
s=re.sub(r'<input id="send-data"[^>]*>','<textarea id="send-data" rows="3" aria-label="串口发送内容" spellcheck="false"></textarea>',s)
s=s.replace('id="step-value" type="text" value="1"','id="step-value" type="text" value="1"')
s=re.sub(r'<div><div class="section-label">OUTPUT / 输出分辨率</div><div class="resolution">.*?</div></div>','',s,flags=re.S)
s=s.replace('id="pattern-apply-rgb"','id="apply-rgb"').replace('id="pattern-apply-gray"','id="apply-gray"')
s=re.sub(r'(<input[^>]*id="back"[^>]*>)',r'\1<button id="apply-back" type="button">应用 Back</button>',s)
s=s.replace('（演示）','').replace('(演示)','')
s=s.replace('<span>Back · 背景</span>','<span>Back · 参数</span>')
s=s.replace('交互演示','本机工作台').replace('无真实硬件','等待设备连接').replace('设计预览 · 无硬件连接','本机工作台').replace('演示数据','等待测量').replace('演示值','实测值').replace('ARMCode · 示例','ARMCode')
s=s.replace('<div class="top-right">','<div class="top-right"><label class="desktop-theme-label">主题<select id="theme" aria-label="界面主题"><option value="blue">经典深蓝</option><option value="dark">时尚暗黑</option><option value="warm">柔和暖白</option><option value="graphite">中性浅灰</option><option value="ocean">幽夜星蓝</option><option value="glass" selected>流光晶透</option></select></label>')
s=re.sub(r'<small id="pattern-count">.*?</small>',f'<small id="pattern-count">{len(defs)} 个图案</small>',s)
# Empty readings and scripts until a host state arrives.
s=re.sub(r'(<b data-reading="[^"]*">).*?(</b>)',r'\1—\2',s,flags=re.S)
s=re.sub(r'(<div class="measure-value" id="lv">).*?(</div>)',r'\1— —\2',s,flags=re.S)
s=s.replace('表格为独立演示，不覆盖原文','表格与原文使用同一配方').replace('<label><input type="checkbox" checked>DownLoad</label>','').replace('HTML体验站：六面板工作台、32个原图案、脚本与配方编辑。无需授权即可体验；连接和测量均为演示。','ElecTest2026 本机测试工作台')
s=s.replace('实测点（演示）','实测点').replace('演示脚本编辑器','ARM 脚本编辑器').replace('演示配方步骤','配方步骤')
s=s.replace('<head>', '<head>',1).replace('</head>','<link rel="stylesheet" href="desktop.css"><link rel="stylesheet" href="multi-scan.css"><link rel="stylesheet" href="fpga-library.css"></head>')
s=s.replace('RECEIVE / 数据接收','RECEIVE')
# Preserve failure-only recovery UI; successful startup never presents it.
auth='''<div id="auth-screen" role="dialog" hidden aria-modal="true"><div class="auth-card"><h1>ElecTest2026</h1><p id="auth-current-account"></p><label class="field"><span>授权文件路径</span><input id="license-path"></label><label><input type="checkbox" id="save-license">保存路径</label><button id="authorize">重新检查</button><p id="auth-error" role="status"></p><p id="auth-administrator"></p><p id="auth-contact"></p><button id="disconnect-locked">断开设备</button></div></div>'''
scripts=['patterns.js','native.js','native-kernel.js','native-renderer.js','panel-resize.js','serial-ascii.js','workspace-extras.js','native-workspace.js','panel-focus.js','script-sheet.js','native-results-sheet.js','native-results-chart.js','result-layout.js','workspace-density.js','cie1931-data.js','native-chromaticity.js','native-chromaticity-tools.js','chromaticity-split.js','uart-workspace-split.js','serial-input.js','native-serial-send-editor.js','native-uart-tools.js','uart-command-data.js','uart-command-reference.js','serial-journal-store.js','native-serial-journal.js','code-parameters.js','native-script-modules.js','recipe-workspace.js','native-recipe-fields.js','recipe-steppers.js','measurement-export-entry.js','appearance-review.js','interface-scale.js','measurement-manager.js','result-group-view.js','native-finish.js','native-recipe-patterns.js','native-review-updates.js','device-info.js','appearance-menu.js','workspace-dialog.js','project-editor.js','variable-scan.js','native-multi-scan.js','fpga-data.js','native-fpga-library.js']
s=s.replace('</body>',auth+''.join('<script src="'+f+'"></script>' for f in scripts)+'</body>')
# Output is generated cleanly; never silently retain stale executable JS.
for f in out.iterdir():
 if f.is_dir():shutil.rmtree(f)
 else:f.unlink()
for f in approved.iterdir():
 if f.suffix=='.css' or f.suffix=='.png' or f.name in ['cie-data-notice.txt']:
  shutil.copy2(f,out/f.name)
shutil.copytree(approved/'pattern-presets',out/'pattern-presets')
shutil.copytree(root/'tools/web-shared/fpga-images',out/'fpga-images')
manifest=json.loads((out/'pattern-presets/manifest.json').read_text())
dot_index=next(i for i,row in enumerate(manifest) if row['source']=='pictureBox12')
manifest[dot_index:dot_index+1]=[
 dict(label=name,source=pattern_id,tag=f'1,{code},{gray},,',
      status='original' if pattern_id=='pictureBox12' else 'preset',
      command=f'AA 02 00 {code} 00 {gray} 0F 00 12 48')
 for name,pattern_id,code,gray in dot_patterns
]
for row in manifest:
 if row['source'] in ['pictureBox13','preset.bar127','preset.bar64']:
  gray={'pictureBox13':'FF','preset.bar127':'7F','preset.bar64':'40'}[row['source']]
  row.update(tag='1,20,'+gray+',,',command='AA 02 00 20 00 '+gray+' 0F 00 12 48',evidence='FPGA manual pattern 32/20: odd rows black, even rows val; 7F confirmed on user hardware, FF/40 same documented rule pending hardware check.')
(out/'pattern-presets/manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
# Exact 1-pixel horizontal row previews; no interpolated/painter-generated patterns.
import struct,zlib
for name,gray in [('bar127',127),('bar64',64)]:
 width,height=180,120
 data=b''.join(b'\x00'+bytes([0 if y%2==0 else gray])*width*3 for y in range(height))
 def chunk(kind,payload):return struct.pack('>I',len(payload))+kind+payload+struct.pack('>I',zlib.crc32(kind+payload)&0xffffffff)
 (out/'pattern-presets'/(name+'.png')).write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',width,height,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(data))+chunk(b'IEND',b''))
import csv
with (out/'pattern-presets/commands.csv').open('w',newline='',encoding='utf-8-sig') as f:
 writer=csv.writer(f,lineterminator='\n');writer.writerow(['图案','状态','串口指令','来源','依据'])
 for row in manifest:writer.writerow([row['label'],row['status'],row.get('command',''),row['source'],row.get('evidence','')])

pure=['panel-resize.js','serial-ascii.js','panel-focus.js','script-sheet.js','result-layout.js','workspace-density.js','cie1931-data.js','chromaticity-split.js','uart-workspace-split.js','serial-input.js','serial-send-editor.js','serial-journal-store.js','recipe-workspace.js','recipe-steppers.js','measurement-export-entry.js','appearance-review.js','measurement-manager.js','result-group-view.js']
for f in pure:shutil.copy2(approved/f,out/f)
for f in native.iterdir():
 if f.is_file():shutil.copy2(f,out/f.name)
shutil.copy2(root/'Testplan/Branding/ElecTest2026.svg',out/'brand-icon.svg')
(out/'index.html').write_text(s)
(out/'patterns.js').write_text('"use strict";\nconst patternDefinitions='+json.dumps(defs,ensure_ascii=False,separators=(',',':'))+';\n')
# Embed the checked-in command workbook so the desktop can open it offline.
from zipfile import ZipFile
from xml.etree import ElementTree
workbook=root/'docs/hardware-reference/指令表-指令说明示例帧.xlsx'
with ZipFile(workbook) as archive:
 strings=[item.findall('.//{*}t') for item in ElementTree.fromstring(archive.read('xl/sharedStrings.xml'))]
 shared_text=[''.join(part.text or '' for part in item) for item in strings]
 sheet=ElementTree.fromstring(archive.read('xl/worksheets/sheet1.xml'))
commands=[]
for row in sheet.findall('.//{*}row'):
 cells={}
 for cell in row.findall('{*}c'):
  value=cell.findtext('{*}v')
  if value is not None:
   cells[cell.attrib['r'][0]]=shared_text[int(value)] if cell.get('t')=='s' else value
 if row.get('r')!='1' and cells.get('A') and cells.get('C','').strip():
  commands.append([cells.get(column,'') for column in 'ABC'])
commands.sort(key=lambda command: command[0] != 'AA97')
(out/'uart-command-data.js').write_text('const uartCommandRows = '+json.dumps(commands,ensure_ascii=False)+';\n',encoding='utf-8')
(out/'SOURCE.json').write_text(json.dumps({'source':'ui/html35/index.html','sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'htmlVersion':35,'nativeRevision':'desktop-r14_2-fix-20261127','htmlSourceCommit':'f04b6c1427e95640dbb71fbaa1851bb70064c2bd','runtimeScripts':scripts,'sharedUiSource':'ui/html35 + tools/native-ui','previewSimulationIncluded':False,'packagingAuthorized':True},indent=2)+'\n')
print('Generated native desktop interface from HTML35; no public simulation runtime included; packaging performed separately.')

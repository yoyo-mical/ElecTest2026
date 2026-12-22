"""Check template Code matching and saved references across project names."""
import json
import base64
from pathlib import Path
from playwright.sync_api import expect

fixture = Path(__file__).with_name('check-web-ui.py').resolve()
scope = {'__file__': str(fixture)}
exec(fixture.read_text().split('with sync_playwright() as p:', 1)[0], scope)
root = fixture.parents[1]
target = 'G6_STD_21.5_4IC'
source = 'G5.5_AEBU-STLA_14.46_Tpmux'
empty = '空项目'
scan_payload = base64.b64encode(json.dumps({
    'modules': ['VCOM'], 'labels': ['VCOM/VCOM'], 'template': ['100 2@0@'],
    'values': ['20', '21'], 'gray': '-', 'settings': {'script': '//VCOM\n100 VCOM\n//ENDVCOM'}
}).encode()).decode()
bundled = json.loads((root / 'Testplan/project-config.json').read_text(encoding='utf-8-sig'))['tables']
codes = [row for row in bundled[1] if row[0] == target]
tables = [[[target], [source], [empty]], [
    *codes,
    [source, 'vcom调整', '', '//VCOM\n100 VCOM\n//ENDVCOM'],
    [source, 'CKH调整', '', '//CKH\n101 CKH\n//ENDCKH'],
    [source, 'CKV调整', '', '//CKV\n102 CKV\n//ENDCKV'],
], [
    [target, 'Gamma', 'VCOM', 'VCOM 01 03 01 1'],
    [source, 'Gamma', 'vcom调整', 'VCOM 01 03 01 1\nGamma 01 1'],
    [source, '15vcom', 'vcom调整', 'VCOM 01 03 01 1'],
    [source, 'chargtime', 'vcom调整; CKH调整', 'VCOM 01 03 01 1\nCKH 01 03 01 1'],
    [source, '缺少 CKV', 'CKV调整', 'CKV 01 03 01 1'],
    [source, '内嵌扫描', 'vcom调整', 'ScopedScan 300 Flicker e30='],
    [source, '分段 Vcom', 'vcom调整', 'ScopedScan 300 Flicker '+scan_payload],
]]

with scope['sync_playwright']() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    page.route('https://electest.local/**', lambda route: route.fulfill(
        path=scope['assets'] / route.request.url.removeprefix('https://electest.local/').split('?')[0]))
    page.add_init_script(scope['bootstrap'])
    page.goto('https://electest.local/index.html')
    page.wait_for_function('testRequests.some(r => r.operation === "project.load")')

    def open_templates(config, selected=target):
        page.evaluate(r"""([selected, tables]) => openProjectEditor({
          selected, tables, path:'project-config.json',
          combine: rows=>rows.map(row=>ElecCode.projectSource(row[1],row[3])).join('\n'),
          save: next=>{window.savedTables=next;}
        })""", [selected, config])
        editor = page.locator('.project-editor:not(.pe-template-dialog)')
        editor.get_by_role('button', name='测试 Recipe').click()
        editor.get_by_role('button', name='从模板添加').click()
        dialog = page.get_by_role('dialog').filter(has=page.get_by_role('heading', name='从模板添加 Recipe'))
        dialog.get_by_role('combobox').select_option(source)
        return editor, dialog

    editor, dialog = open_templates(tables)
    expect(dialog.get_by_text('匹配 Code：vcom调整 → VCOM、CKH调整 → CKH', exact=True)).to_be_visible()
    expect(dialog.get_by_role('checkbox', name='缺少 CKV')).to_be_enabled()
    expect(dialog.get_by_role('checkbox', name='内嵌扫描')).to_be_disabled()
    dialog.get_by_role('textbox', name='Gamma 添加名称').fill('Gamma 模板')
    dialog.get_by_role('button', name='全选可添加项').click()
    assert dialog.get_by_role('checkbox', checked=True).count() == 5
    dialog.get_by_role('button', name='添加到当前项目').click()
    page.wait_for_function('!!window.savedTables')
    saved = page.evaluate('window.savedTables')
    assert saved[1][:-1] == tables[1]
    assert saved[1][-1] == [target, 'CKV调整', '', '// 待填写 Code\n//CKV\n{{CKV}}\n//ENDCKV']
    assert [(row[1], row[2]) for row in saved[2] if row[0] == target] == [
        ('Gamma', 'VCOM'), ('Gamma 模板', 'VCOM'), ('15vcom', 'VCOM'), ('chargtime', 'VCOM; CKH'),
        ('缺少 CKV', 'CKV调整'), ('分段 Vcom', 'VCOM')
    ]
    bound = next(row[3] for row in saved[2] if row[:2] == [target, '分段 Vcom'])
    assert page.evaluate('(line)=>ElecCode.readStep(line).values', bound) == ['20', '21']
    assert '100 2@0@' not in page.evaluate('(line)=>ElecCode.readStep(line).template', bound)

    editor.get_by_role('button', name='关闭', exact=True).click()
    duplicate = next(row for row in codes if row[1] == 'VCOM').copy()
    duplicate[1] = 'VCOM 第二版'
    tables[1].append(duplicate)
    tables[1].append([target, 'CKV调整', '', '//VGL\n102 VGL\n//ENDVGL'])
    editor, dialog = open_templates(tables)
    expect(dialog.get_by_role('checkbox', name='15vcom')).to_be_disabled()
    expect(dialog.get_by_role('checkbox', name='缺少 CKV')).to_be_disabled()
    dialog.get_by_role('combobox', name='vcom调整 关联 Code').select_option(label='使用 VCOM 第二版')
    dialog.get_by_role('combobox', name='CKV调整 关联 Code').select_option('new')
    dialog.get_by_role('checkbox', name='15vcom').check()
    dialog.get_by_role('checkbox', name='缺少 CKV').check()
    dialog.get_by_role('button', name='添加到当前项目').click()
    expect(dialog).to_be_hidden()
    saved = page.evaluate('window.savedTables')
    assert [target, '15vcom', 'VCOM 第二版', 'VCOM 01 03 01 1'] in saved[2]
    assert [target, 'CKV调整（待填写）', '', '// 待填写 Code\n//CKV\n{{CKV}}\n//ENDCKV'] in saved[1]
    assert [target, 'CKV调整', '', '//VGL\n102 VGL\n//ENDVGL'] in saved[1]
    editor.get_by_role('button', name='关闭', exact=True).click()

    editor, dialog = open_templates(tables, empty)
    dialog.get_by_role('checkbox', name='分段 Vcom').check()
    dialog.get_by_role('button', name='添加到当前项目').click()
    expect(dialog).to_be_hidden()
    saved = page.evaluate('window.savedTables')
    generated = [row for row in saved[1] if row[0] == empty]
    assert [row[1] for row in generated] == ['vcom调整', 'CKH调整', 'CKV调整']
    assert all(row[2] == '' and row[3].startswith('// 待填写 Code') for row in generated)
    assert generated[0][3] == '// 待填写 Code\n//VCOM\n{{VCOM}}\n//ENDVCOM'
    draft = next(row[3] for row in saved[2] if row[:2] == [empty, '分段 Vcom'])
    parsed = page.evaluate('(line)=>ElecCode.readStep(line)', draft)
    assert parsed['needsCode'] and parsed['template'] == [] and 'script' not in parsed['settings']
    rebound = page.evaluate("""line => ElecCode.readStep(ElecCode.bindDraftStep(line,'//VCOM\\n110 VCOM\\n//ENDVCOM',[]))""", draft)
    assert 'needsCode' not in rebound and rebound['template'] == ['110 2@0@'] and rebound['values'] == ['20', '21']
    blocked = page.evaluate("""async ([script, recipe]) => {
      document.querySelector('#editor').value=script;
      renderRichText([{text:recipe}]);
      const before = testRequests.filter(item=>item.operation==='recipe.run'||item.operation==='arm.download').length;
      const errors=[];
      for(const operation of ['recipe.run','arm.download']){
        try{await command(operation);}catch(error){errors.push(error.message);}
      }
      return errors.length===2 && errors.every(text=>text.includes('补齐')) &&
       before===testRequests.filter(item=>item.operation==='recipe.run'||item.operation==='arm.download').length;
    }""", [generated[0][3], draft])
    assert blocked
    editor.get_by_role('button', name='Code 库').click()
    editor.get_by_role('button', name='vcom调整', exact=True).click()
    original = editor.get_by_role('textbox', name='原文')
    original.fill(generated[0][3].replace('{{VCOM}}','110 VCOM'))
    editor.get_by_role('button', name='保存 Code', exact=True).click()
    expect(editor.get_by_role('status')).to_contain_text('已保存')
    assert page.evaluate('window.savedTables[1].find(row=>row[0]==="空项目"&&row[1]==="vcom调整")[3]') == '//VCOM\n110 VCOM\n//ENDVCOM'
    print('PASS aliases, missing Code scaffolds, explicit binding, empty project and target-bound embedded scans')

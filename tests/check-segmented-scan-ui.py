"""Verify segmented Recipe generation and save/reopen through the project editor."""
import argparse
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--screenshot', type=Path)
args = parser.parse_args()
fixture = Path(__file__).with_name('check-web-ui.py').resolve()
scope = {'__file__': str(fixture)}
(fixture.parents[1] / 'artifacts').mkdir(exist_ok=True)
exec(fixture.read_text().split('with sync_playwright() as p:', 1)[0], scope)

with scope['sync_playwright']() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1600, 'height': 1000})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('https://electest.local/**', lambda route: route.fulfill(
        path=scope['assets'] / route.request.url.removeprefix('https://electest.local/').split('?')[0]))
    page.add_init_script(scope['bootstrap'])
    page.goto('https://electest.local/index.html')
    page.wait_for_function('testRequests.some(r => r.operation === "project.load")')
    page.evaluate("""() => openProjectEditor({
      tables:[
        [['Vcom 示例']],
        [['Vcom 示例','调整代码','','//VCOM\\n102 Vcom1\\n103 Vcom2\\n//ENDVCOM'],
         ['Vcom 示例','混合模块','','//VCOM\\n102 Vcom1\\n103 OFFSET\\n//ENDVCOM\\n//CKH\\n104 VCOM_TEST\\n105 CKH\\n//ENDCKH\\n//VGH\\n106 VGH\\n//ENDVGH']],
        [['Vcom 示例','分段扫描示例','调整代码','']]
      ], selected:'Vcom 示例', combine: rows => rows.map(row => row[3]).join('\\n')
    })""")
    editor = page.locator('.project-editor').filter(has=page.get_by_role('heading', name='参数默认值', include_hidden=True))
    editor.get_by_role('button', name='混合模块', exact=True).click()
    assert editor.get_by_role('button', name='使用回读值').count() == 1
    assert editor.get_by_role('button', name='VCOM / VCOM1 使用回读值').is_visible()
    editor.get_by_role('button', name='调整代码', exact=True).click()
    readback = editor.get_by_role('button', name='VCOM / VCOM1 使用回读值')
    default = editor.get_by_role('textbox', name='VCOM / VCOM1 默认值')
    page.evaluate("testPush({bootInfo:{connected:true,fields:{vcom:'0x0123'}}})")
    readback.click()
    assert default.input_value() == ''
    page.evaluate("testPush({bootInfo:{connected:true,fields:{vcom:'0x00D1'}}})")
    readback.click()
    assert default.input_value() == 'D1'
    assert editor.get_by_role('textbox', name='VCOM / VCOM2 默认值').input_value() == ''
    default.fill('30')
    assert default.input_value() == '30'
    editor.get_by_role('button', name='取消', exact=True).click()
    editor.get_by_role('button', name='测试 Recipe').click()
    editor.get_by_label('添加步骤类型').select_option('multi')
    scan = page.locator('.variable-scan')
    scan.get_by_role('checkbox', name='选择整个 VCOM').check()
    scan.locator('#vs-metric').select_option('Flicker')

    first = scan.get_by_role('region', name='参数表 1', exact=True)
    first.get_by_label('Vcom1 start', exact=True).fill('01')
    first.get_by_label('Vcom1 end', exact=True).fill('10')
    first.get_by_label('Vcom2 方式').select_option('序列')
    first.get_by_label('Vcom2 序列').fill('01, 02')
    scan.get_by_role('button', name='＋ 添加参数表').click()
    second = scan.get_by_role('region', name='参数表 2', exact=True)
    assert second.get_by_label('Vcom1 end', exact=True).input_value() == '10'
    second.get_by_label('Vcom2 序列').fill('02, 01')

    def generate():
        scan.get_by_role('button', name='生成测点表').click()
        return scan.locator('#vs-points tbody tr').evaluate_all(
            '(rows) => rows.map(row => [...row.cells].slice(1).map(cell => cell.textContent).join(""))')

    ascending = [f'{value:02X}' for value in range(1, 0x11)]
    expected = [value + other for other in ['01', '02', '02', '01'] for value in ascending]
    assert generate() == expected

    second.get_by_role('button', name='上移 Vcom2').click()
    assert generate() == expected[:32] + [value + other for value in ascending for other in ['02', '01']]
    second.get_by_role('button', name='下移 Vcom2').click()
    scan.get_by_role('checkbox', name='扫描后下发最佳Vcom').check()
    scan.get_by_role('button', name='添加到配方').click()
    recipe = editor.locator('textarea[aria-label=原文]')
    saved = recipe.evaluate('(el) => ElecCode.readStep(el.value.trim())')
    assert saved['values'] == expected and saved['applyBest']
    editor.get_by_role('table', name='配方步骤', exact=True).locator('tbody tr').dblclick()
    assert second.get_by_label('Vcom2 序列').input_value() == '02, 01'
    assert generate() == expected

    second.get_by_label('Vcom2 方式').select_option('扫描')
    second.get_by_label('Vcom2 start', exact=True).fill('06')
    second.get_by_label('Vcom2 end', exact=True).fill('02')
    second.get_by_label('Vcom2 step', exact=True).fill('02')
    assert generate() == expected[:32] + [value + other for other in ['06', '04', '02'] for value in ascending]
    second.get_by_label('Vcom2 方式').select_option('固定')
    second.get_by_label('Vcom2 start', exact=True).fill('05')
    assert generate() == expected[:32] + [value + '05' for value in ascending]
    second.get_by_role('button', name='删除参数表 2').click()
    assert generate() == expected[:32]
    assert first.get_by_label('参数表 1 生成方式').locator('option').all_text_contents() == ['按行嵌套', '同步步进', '指定组合']
    assert first.get_by_label('Vcom1 方式').locator('option').all_text_contents() == ['扫描', '固定', '序列']
    assert not scan.get_by_role('columnheader', name='基准').count()
    assert first.get_by_role('columnheader', name='顺序').is_visible()

    scan.get_by_role('button', name='取消', exact=True).click()
    page.evaluate("""(old) => {
      old.settings.mode = '自动遍历';
      old.values = ['1020', '1022', '1120', '1122'];
      openVariableScan({kind:'multi', script:old.settings.script, saved:old, save:()=>{}});
    }""", saved)
    assert first.get_by_label('参数表 1 生成方式').input_value() == '指定组合'
    assert generate() == ['1020', '1022', '1120', '1122']
    scan.get_by_role('button', name='取消', exact=True).click()
    page.evaluate("""(old) => {
      old.settings.mode = '同步步进';
      old.settings.axes[0] = {...old.settings.axes[0], kind:'相对增减',
        base:'20', start:'-02', end:'02', step:'01'};
      old.settings.axes[1] = {...old.settings.axes[1], kind:'固定', start:'02'};
      openVariableScan({kind:'multi', script:old.settings.script, saved:old, save:()=>{}});
    }""", saved)
    assert scan.get_by_label('Vcom1 方式').input_value() == '扫描'
    assert generate() == ['1E02', '1F02', '2002', '2102', '2202']
    scan.get_by_role('button', name='取消', exact=True).click()
    editor.get_by_role('table', name='配方步骤', exact=True).locator('tbody tr').dblclick()
    first.get_by_label('参数表 1 生成方式').select_option('同步步进')
    first.get_by_label('Vcom1 end', exact=True).fill('02')
    second.get_by_label('Vcom1 end', exact=True).fill('02')
    second.get_by_label('Vcom2 序列').fill('01, 02')
    assert second.get_by_label('参数表 2 生成方式').input_value() == '按行嵌套'
    scan.get_by_role('button', name='＋ 添加参数表').click()
    third = scan.get_by_role('region', name='参数表 3', exact=True)
    third.get_by_label('参数表 3 生成方式').select_option('指定组合')
    third.get_by_label('参数表 3 指定组合').fill('05 09\n03')
    assert generate() == []
    assert '参数表 3：第 2 行应填写 2 个参数值，实际填写 1 个。' in scan.locator('#vs-status').inner_text()
    third.get_by_label('参数表 3 指定组合').fill('05 09\n03 07')
    mixed = ['0101', '0202', '0101', '0201', '0102', '0202', '0509', '0307']
    assert generate() == mixed
    first.get_by_role('button', name='上移 Vcom2').click()
    assert generate() == mixed
    assert not third.locator('.vs-row-order').count()
    assert third.locator('.vs-combination-columns').inner_text() == 'VCOM / Vcom1（HEX）、VCOM / Vcom2（HEX）'
    combinations = third.get_by_label('参数表 3 指定组合')
    if args.screenshot:
        args.screenshot.parent.mkdir(parents=True, exist_ok=True)
        scan.screenshot(path=str(args.screenshot))
    scan.get_by_role('button', name='保存修改').click()
    current = recipe.evaluate('(el) => ElecCode.readStep(el.value.trim())')
    assert current['values'] == mixed
    assert [segment['mode'] for segment in current['settings']['segments']] == ['同步步进', '按行嵌套', '指定组合']
    editor.get_by_role('table', name='配方步骤', exact=True).locator('tbody tr').dblclick()
    assert combinations.input_value() == '05 09\n03 07'
    assert generate() == mixed
    scan.get_by_role('checkbox', name='扫描后下发最佳Vcom').uncheck()
    scan.get_by_role('button', name='保存修改').click()
    warning = page.get_by_role('dialog', name='未设置默认 Vcom')
    assert '保留末点值' in warning.inner_text()
    warning.get_by_role('button', name='取消', exact=True).click()
    assert scan.is_visible() and recipe.evaluate('(el) => ElecCode.readStep(el.value.trim()).applyBest')
    scan.get_by_role('button', name='保存修改').click()
    warning.get_by_role('button', name='确定', exact=True).click()
    assert '恢复 Panel 默认 Vcom（未设则保留末点）' in editor.get_by_role('table', name='配方步骤', exact=True).locator('tbody tr').inner_text()
    editor.get_by_role('table', name='配方步骤', exact=True).locator('tbody tr').dblclick()
    scan.get_by_role('button', name='保存修改').click()
    scan.wait_for(state='hidden')
    assert not warning.is_visible()
    raw = recipe.input_value()
    page.evaluate("""(line) => {
      window.ElecProjectParameters=()=>[
        {module:'Vcom',values:{VCOM1:{value:'20'},VCOM2:{value:'3A'},VCOM3:{value:''}}},
        {module:'CKH',values:{CKH:{value:'21'}}}
      ];
      renderRichText([{text:line}]);
    }""", raw)
    assert '恢复 Panel 默认 Vcom（未设则保留末点）' in page.locator('#recipe-rows tr').first.inner_text()
    for operation in ['recipe.run', 'recipe.current', 'recipe.step']:
        page.evaluate('(op)=>command(op)', operation)
        assert page.evaluate('testRequests.at(-1).args.panelVcomDefaults') == {'VCOM/VCOM1': '20', 'VCOM/VCOM2': '3A'}
    assert not errors, errors
    print('PASS segmented scans, editable Vcom readback, editing confirmation and no repeat prompt')

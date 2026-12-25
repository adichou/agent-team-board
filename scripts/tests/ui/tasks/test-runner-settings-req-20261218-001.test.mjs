// REQ-20261218-001 测试运行器设置按技术栈显示 + Python 命令配置 / Python 运行器下线：
// 浏览器黑盒红灯用例（lite 链：真实页面 + 生产前后端，环境边界经 litenvi-node 用户命令替身
// 控制调用账本）。覆盖面：旧 pythonCommand 随保存清除、scheme / destination 保留（SC-01，
// SPEC-01 / SPEC-05）；复验遇 .py 跳过并说明、无任何命令（SC-02 复用修订后的
// test-runner-selection SC-TR-02，SPEC-02）；看板运行入口对 .py 拒绝且不执行（SC-03，
// SPEC-02）；设置读取接口返回技术栈识别结果（SC-04 ～ SC-06，SPEC-03 / SPEC-06）；设置页
// 字段按栈显隐与无栈提示（SC-07 / SC-08，SPEC-03 / SPEC-04 / SPEC-06）；界面文案中英同步
//（SC-09，SPEC-07）。
// 生产实现尚未完成，全部用例预期红灯（断言失败 / 响应不符），不属于环境装配问题。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;
const f_PY_ABS = '/mock/project/tests/regression_case.py';
const f_PY_FIXTURE = [
  'import unittest',
  '',
  '',
  'class RegressionCase(unittest.TestCase):',
  '    def test_alpha(self):',
  '        self.assertTrue(True)',
  '',
  "if __name__ == '__main__':",
  '    unittest.main()',
  '',
].join('\n');

// 命令替身：python3 / node 只记调用账本（本单下线 Python 执行，任何调用都算违例）；npm 兜底
// 即时成功，防旧实现透传真实 npm。
function f_setupCommandLedger({ pythonCalls = [], nodeCalls = [] } = {}) {
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      nodeCalls.push([...argv]);
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
  mgr.t_defineUserCommand('python3', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      pythonCalls.push([...argv]);
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
}

/** 场景：SC-01 旧 pythonCommand 迁移（SPEC-01 + SPEC-05）——项目曾保存 pythonCommand =
 * py3custom（及 scheme / destination 旧值），重新保存测试运行器分区其他字段。预期保存响应与
 * 重新读取的 testing 分区都不含 pythonCommand（旧值清除）；scheme / destination 隐藏保留字段
 * 原样保留；保存不报错。
 * 输入：【数据】种子含 pythonCommand 旧值的设置文件；【接口】重新保存 testing 分区（只提交
 * 现存字段）后读回。
 * 预期：保存响应与重新读取的分区都不含 pythonCommand；scheme / destination 原样保留；设置
 * 文件里的旧值清除（不只响应层删字段）。
 * 单号：REQ-20261218-001（SPEC-01 / SPEC-05）。 */
test('SC-01 旧pythonCommand随保存清除且隐藏字段保留', async function test_SC_01_旧pythonCommand随保存清除且隐藏字段保留(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      fs.mkdirSync('/mock/project/tests/ui', { recursive: true });
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        version: 1,
        testing: {
          testDirs: ['tests/ui'],
          scheme: 'CamMediaMan',
          destination: 'platform=iOS Simulator,name=iPhone 16',
          pythonCommand: 'py3custom',
        },
      }));
    },
  });
  // 输入：保存测试运行器分区（只提交现存字段，不含 pythonCommand）
  const saved = await f.environment.http.request('POST', `/api/tasks/settings${f_PROJECT_Q}`, {
    testing: { testDirs: ['tests/ui'], tsTestCommand: '' },
  });
  // 预期 1：保存成功（不报错）且返回的 testing 分区不含 pythonCommand（现状仍回 python3 → 红灯）
  assert.equal(saved.status, 200, `保存应成功：${JSON.stringify(saved.json)}`);
  const savedTesting = saved.json.settings?.testing || {};
  assert.ok(!('pythonCommand' in savedTesting), `testing 分区不应再返回 pythonCommand：${JSON.stringify(savedTesting)}`);
  // 预期 2：重新读取同样不含 pythonCommand；scheme / destination 原样保留
  const loaded = await f.environment.http.request('GET', `/api/tasks/settings${f_PROJECT_Q}`);
  const loadedTesting = loaded.json.settings?.testing || {};
  assert.ok(!('pythonCommand' in loadedTesting), `重新读取不应返回 pythonCommand：${JSON.stringify(loadedTesting)}`);
  assert.equal(loadedTesting.scheme, 'CamMediaMan', `隐藏字段 scheme 应保留：${JSON.stringify(loadedTesting)}`);
  assert.equal(loadedTesting.destination, 'platform=iOS Simulator,name=iPhone 16', `隐藏字段 destination 应保留：${JSON.stringify(loadedTesting)}`);
  // 预期 3：独立持久化事实——设置文件里的 pythonCommand 已清除（不只响应层删字段）
  const raw = f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/tasks/settings.json`);
  assert.ok(!raw.includes('py3custom'), `设置文件里的 pythonCommand 旧值应清除：${raw.slice(0, 300)}`);
});

/** 场景：SC-02 复验遇 .py 跳过并说明且无任何命令（SPEC-02 复验半边）——声明目录下的 .py 随
 * 本单涉及文件进入复验：按「没有对应运行器」跳过并写明文件，python3 零调用，核验不判失败。
 * 本用例复用 REQ-20261203-001 文件中随本单修订的 SC-TR-02（同场景、同断言口径），登记引用
 * 见条目 test-cases.md；此处不重复实现。
 * 单号：REQ-20261218-001（SPEC-02）。 */

/** 场景：SC-03 看板运行入口对 .py 拒绝且不执行（SPEC-02 运行入口半边）——对 .py 文件点单用例
 * 运行与「运行整个文件」都返回明确的不支持提示（提示口径「没有对应运行器」），python3 / node
 * 零调用。现状：单用例报「此脚本不支持单用例运行」、整文件真实执行 python3 → 红灯。
 * 输入：【接口】对 .py 文件分别调用单用例运行与「运行整个文件」入口。
 * 预期：两个入口都返回 400 并写明「没有对应运行器」；python3 / node 零调用（不执行任何命令）。
 * 单号：REQ-20261218-001（SPEC-02）。 */
test('SC-03 看板运行入口对py拒绝且不执行命令', async function test_SC_03_看板运行入口对py拒绝且不执行命令(t) {
  const pythonCalls = [];
  const nodeCalls = [];
  const f = await i_openBoard(t, {
    seed(fs) {
      fs.mkdirSync('/mock/project/tests', { recursive: true });
      fs.writeFileSync(f_PY_ABS, f_PY_FIXTURE);
    },
    setup() { f_setupCommandLedger({ pythonCalls, nodeCalls }); },
  });
  // 基线：触发前无任何命令调用
  assert.deepEqual(pythonCalls, [], '触发前不应有 python3 调用');
  // 输入 1：单用例运行入口
  const single = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, {
    path: 'tests/regression_case.py',
    method: 'RegressionCase::test_alpha',
  });
  // 输入 2：整文件运行入口
  const wholeFile = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, {
    path: 'tests/regression_case.py',
    method: 'RegressionCase::test_alpha',
    wholeFile: true,
  });
  // 预期 1：两个入口都拒绝并写明「没有对应运行器」（现状整文件返回 200 → 红灯）
  assert.equal(single.status, 400, `单用例运行应拒绝：${JSON.stringify(single.json)}`);
  assert.match(String(single.json.error), /没有对应运行器/, `单用例拒绝原因应写明没有对应运行器：${single.json.error}`);
  assert.equal(wholeFile.status, 400, `整文件运行应拒绝（Python 运行器已下线）：${JSON.stringify(wholeFile.json)}`);
  assert.match(String(wholeFile.json.error), /没有对应运行器/, `整文件拒绝原因应写明没有对应运行器：${wholeFile.json.error}`);
  // 预期 2：不执行任何命令
  assert.deepEqual(pythonCalls, [], `不应有 python3 调用：${JSON.stringify(pythonCalls)}`);
  assert.deepEqual(nodeCalls.filter((argv) => argv.some((a) => String(a).endsWith('.py'))), [], `node 不应运行 .py：${JSON.stringify(nodeCalls)}`);
});

/** 场景：SC-04 设置读取接口返回技术栈识别结果——TypeScript 项目（package.json 声明 typescript
 * 依赖）识别为 node + typescript。识别结果现算不落盘、随 GET /api/tasks/settings 一起返回。
 * 现状响应无 stacks 字段 → 红灯。
 * 输入：【数据】package.json 声明 typescript 依赖的项目；【接口】GET /api/tasks/settings。
 * 预期：响应带识别结果 stacks = ['node', 'typescript']。
 * 单号：REQ-20261218-001（SPEC-03）。 */
test('SC-04 设置读取返回TypeScript项目技术栈', async function test_SC_04_设置读取返回TypeScript项目技术栈(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      fs.writeFileSync('/mock/project/package.json', JSON.stringify({
        name: 'ts-app',
        dependencies: { typescript: '^5.0.0' },
      }));
    },
  });
  // 输入：读取任务设置
  const r = await f.environment.http.request('GET', `/api/tasks/settings${f_PROJECT_Q}`);
  assert.equal(r.status, 200, `读取应成功：${JSON.stringify(r.json).slice(0, 200)}`);
  // 预期：响应带识别结果 stacks = ['node', 'typescript']（现状无该字段 → 红灯）
  assert.deepEqual(r.json.stacks, ['node', 'typescript'], `应识别 node 与 typescript：${JSON.stringify(r.json.stacks)}`);
});

/** 场景：SC-05 SwiftPM 项目识别为 swift 栈——项目根有 Package.swift、无 package.json，识别
 * 结果 stacks = ['swift']，不因缺 package.json 而为空。现状响应无 stacks 字段 → 红灯。
 * 输入：【数据】项目根只有 Package.swift；【接口】GET /api/tasks/settings。
 * 预期：响应带识别结果 stacks = ['swift']。
 * 单号：REQ-20261218-001（SPEC-03）。 */
test('SC-05 设置读取返回Swift项目技术栈', async function test_SC_05_设置读取返回Swift项目技术栈(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      fs.writeFileSync('/mock/project/Package.swift', '// swift-tools-version:5.9\n');
    },
  });
  const r = await f.environment.http.request('GET', `/api/tasks/settings${f_PROJECT_Q}`);
  assert.equal(r.status, 200, `读取应成功：${JSON.stringify(r.json).slice(0, 200)}`);
  // 预期：响应带识别结果 stacks = ['swift']（现状无该字段 → 红灯）
  assert.deepEqual(r.json.stacks, ['swift'], `应识别 swift：${JSON.stringify(r.json.stacks)}`);
});

/** 场景：SC-06 无清单项目识别结果为空数组——项目根既无 package.json 也无 Package.swift /
 * Xcode 工程文件时 stacks = []，不报错、设置读取照常返回。现状响应无 stacks 字段 → 红灯。
 * 输入：【数据】无任何清单的项目；【接口】GET /api/tasks/settings。
 * 预期：stacks 为空数组、设置读取照常 200。
 * 单号：REQ-20261218-001（SPEC-06）。 */
test('SC-06 无清单项目技术栈识别为空', async function test_SC_06_无清单项目技术栈识别为空(t) {
  const f = await i_openBoard(t, {});
  const r = await f.environment.http.request('GET', `/api/tasks/settings${f_PROJECT_Q}`);
  assert.equal(r.status, 200, `读取应成功：${JSON.stringify(r.json).slice(0, 200)}`);
  // 预期：stacks 为空数组（现状无该字段 → 红灯）
  assert.deepEqual(r.json.stacks, [], `无清单项目应无识别栈：${JSON.stringify(r.json.stacks)}`);
});

/** 场景：SC-07 TypeScript 项目设置页字段显隐（SPEC-03 / SPEC-04）——识别到 node + typescript
 * 时「测试运行器」分区显示 TypeScript 测试命令，并有「已识别技术栈」提示；
 * Swift target、scheme、destination、Python 命令一律不渲染。现状六字段平铺 → 红灯。
 * 输入：【界面】TypeScript 项目打开设置「任务流程」分区的测试运行器区块。
 * 预期：显示 TypeScript 测试命令；技术栈提示行出现并点名 TypeScript；Swift
 * target、scheme、destination、Python 命令一律不渲染。
 * 单号：REQ-20261218-001（SPEC-03 / SPEC-04；2026-12-25 分析修订：REQ-20261221-004 移除
 * 「测试目录」输入框，字段显隐断言不再包含该输入框——测试目录改由「项目目录」管理）。 */
test('SC-07 TypeScript项目设置页只显示适用字段', async function test_SC_07_TypeScript项目设置页只显示适用字段(t) {
  const f = await i_openSettings(t, {
    panel: '任务流程',
    seed(fs) {
      fs.writeFileSync('/mock/project/package.json', JSON.stringify({
        name: 'ts-app',
        dependencies: { typescript: '^5.0.0' },
      }));
    },
  });
  const section = f.page.locator('section.test-runner-settings');
  await section.waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 1：适用字段显示（测试目录输入框随 REQ-20261221-004 移除，不再断言）
  assert.equal(await section.locator('#trtTsTestCommand').isVisible(), true, 'TypeScript 测试命令应显示');
  // 预期 2：技术栈提示行出现并点名 TypeScript（现状无提示行 → 红灯）
  await section.locator('#trtStackHint').waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
  const hint = await section.locator('#trtStackHint').textContent().catch(() => null);
  assert.ok(hint, '应渲染技术栈提示行（#trtStackHint）');
  assert.match(hint, /已识别技术栈/, `提示应写明已识别技术栈：${hint}`);
  assert.match(hint, /TypeScript/, `提示应点名 TypeScript：${hint}`);
  // 预期 3：不适用字段一律不渲染（现状平铺六字段 → 红灯）
  assert.equal(await section.locator('#trtSwiftTargets').count(), 0, 'Swift target 不应显示');
  assert.equal(await section.locator('#trtScheme').count(), 0, 'scheme 不应显示');
  assert.equal(await section.locator('#trtDestination').count(), 0, 'destination 不应显示');
  assert.equal(await section.locator('#trtPython').count(), 0, 'Python 命令不应显示');
});

/** 场景：SC-08 无识别技术栈项目的设置页空态（SPEC-06）——一个栈都没有时不显示其他运行器
 * 配置项，并显示「未识别到技术栈，其他配置项不适用」说明；保存仍可用。现状无提示行且字段
 * 全显 → 红灯。
 * 输入：【界面】无技术栈项目打开设置「任务流程」分区的测试运行器区块。
 * 预期：不显示 Swift target 与 TypeScript 命令；显示「未识别到技术栈，其他配置项不适用」说明。
 * 单号：REQ-20261218-001（SPEC-06；2026-12-25 分析修订：REQ-20261221-004 移除「测试目录」
 * 输入框，本用例不再断言该输入框的显隐）。 */
test('SC-08 无技术栈项目显示不适用提示', async function test_SC_08_无技术栈项目显示不适用提示(t) {
  const f = await i_openSettings(t, { panel: '任务流程' });
  const section = f.page.locator('section.test-runner-settings');
  await section.waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 1：不显示其他运行器配置项
  assert.equal(await section.locator('#trtSwiftTargets').count(), 0, 'Swift target 不应显示');
  assert.equal(await section.locator('#trtTsTestCommand').count(), 0, 'TypeScript 测试命令不应显示');
  // 预期 2：显示「未识别到技术栈，其他配置项不适用」说明（现状无提示行 → 红灯）
  await section.locator('#trtStackHint').waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
  const hint = await section.locator('#trtStackHint').textContent().catch(() => null);
  assert.ok(hint, '应渲染技术栈提示行（#trtStackHint）');
  assert.match(hint, /未识别到技术栈，其他配置项不适用/, `提示应写明未识别到技术栈：${hint}`);
});

/** 场景：SC-09 界面文案中英同步（SPEC-07）——翻译表不再含「Python 命令」键；新增的技术栈
 * 提示键「未识别到技术栈，其他配置项不适用」有非空英文翻译。现状「Python 命令」键仍在、新键
 * 缺失 → 红灯。
 * 输入：【接口】读取页面实际发布的翻译脚本（真实发布源，非工作区副本）。
 * 预期：翻译表不含「Python 命令」键；新提示键有非空英文翻译（中英同步）。
 * 单号：REQ-20261218-001（SPEC-07）。 */
test('SC-09 界面文案中英同步', async function test_SC_09_界面文案中英同步(t) {
  const f = await i_openBoard(t, {});
  // 输入：读取页面实际发布的翻译脚本（真实发布源，非工作区副本）
  const response = await f.page.request.get(new URL('/i18n.js', f.page.url()).href);
  assert.equal(response.status(), 200, 'i18n.js 应随页面发布');
  const src = await response.text();
  // 预期 1：下线字段的文案键移除
  assert.ok(!src.includes("'Python 命令'"), '翻译表不应再含「Python 命令」键');
  // 预期 2：新增提示键有非空英文翻译（中英同步）
  const m = src.match(/['"]未识别到技术栈，其他配置项不适用['"]\s*:\s*['"]([^'"]+)['"]/);
  assert.ok(m, '翻译表应含「未识别到技术栈，其他配置项不适用」的英文翻译');
  assert.ok(m[1].trim().length > 0, `英文翻译不应为空：${m[1]}`);
});

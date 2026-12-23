// REQ-20261216-009 TS 测试在 ATB 中的发现、定位展示、单条运行、确认复验与设置读回：浏览器黑盒
// 红灯用例（lite 链：真实页面 + 生产前后端，环境边界经 litenvi-node 用户命令替身控制 node 的调用
// 与退出码）。覆盖面（本文件 SC-01/02/04/05/06；SC-03 合回收口链路在 bin 分区
// ts-closeout-req-20261216-009.test.mjs）：code-ref-js 引用块指向 .ts 文件时引用卡定位展示源码并
// 出现「运行」按钮（SC-01，SPEC-01）；项目清单声明 tsx 时单条运行按 node --import tsx --test 形态
// 执行并按 TAP 判定（SC-02，SPEC-02）；确认复验对声明目录下的 .ts 文件消费显式声明的 TS 命令并
// 识别用例进度、不再跳过（SC-04，SPEC-04）；任务设置 tsTestCommand 保存读回（SC-05，SPEC-05）；
// 缺 tsx 时明确报错点名加载器与受影响文件、不执行命令（SC-06，SPEC-06）。
// 生产实现尚未完成，全部用例预期红灯（node:assert 断言失败），不属于环境装配问题。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';
import { i_SEL, i_drawerTab, i_openItem } from '../../lib/req-selectors.mjs';
import { i_CONFIRM_ID, i_confirmRecord, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';

const f_TS_FILE = 'tests/ui/home.test.ts';
const f_CASE_NAME = '首页展示首关和开始守关按钮';
const f_METHOD = 'testGameHome';
const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// idiom-defense 真实用例形状的最小 TS 夹具：extensionless 相对导入、interface 与类型标注等
// 真实 TypeScript 语法（现有 JS 解析器不认识，tsx 可加载）；文件内容不真实执行，node 在命令边界承接。
function f_tsHomeTest() {
  return [
    "import assert from 'node:assert/strict';",
    "import { test } from 'node:test';",
    "import { i_startPreview } from './support/preview';",
    '',
    'interface PreviewHandle {',
    '  port: number;',
    '  ready(): Promise<boolean>;',
    '  stop(): void;',
    '}',
    '',
    '// 启动预览命令，在真实浏览器中等待关卡首页完成渲染。',
    `test('${f_CASE_NAME}', async function ${f_METHOD}(t): Promise<void> {`,
    '  const preview: PreviewHandle = await i_startPreview(t);',
    '  try {',
    "    assert.ok(preview.port > 0, '预览端口应为正数');",
    "    assert.equal(await preview.ready(), true, '预览应就绪');",
    '  } finally {',
    '    preview.stop();',
    '  }',
    '});',
    '',
  ].join('\n');
}

// TS 导入目标夹具：与真实项目的 support/preview.ts 同形状（tsx 驱动的预览启动器）。
function f_tsPreviewSupport() {
  return [
    "import type { TestContext } from 'node:test';",
    '',
    'export interface StartedPreview {',
    '  port: number;',
    '  ready(): Promise<boolean>;',
    '  stop(): void;',
    '}',
    '',
    '// 启动本地预览服务（真实项目里由 tsx 驱动）。',
    'export async function i_startPreview(t: TestContext): Promise<StartedPreview> {',
    '  return { port: 4173, ready: async () => true, stop: () => undefined };',
    '}',
    '',
  ].join('\n');
}

// 播种受管 Node 项目：package.json（tsx 可选声明）+ tests/ui 下的 TS 测试与支持文件。
function f_seedProjectFiles(fs, { tsx }) {
  fs.mkdirSync(`${i_PROJECT_ROOT}/tests/ui/support`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TS_FILE}`, f_tsHomeTest());
  fs.writeFileSync(`${i_PROJECT_ROOT}/tests/ui/support/preview.ts`, f_tsPreviewSupport());
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({
    name: 'demo-ts',
    version: '1.0.0',
    type: 'module',
    ...(tsx ? { devDependencies: { tsx: '^4.19.0' } } : {}),
  }, null, 2)}\n`);
}

// 条目用例文档：一张 code-ref-js 卡指向 .ts 文件的具名用例（登记形态与 JS 用例同一围栏）。
const f_CASES_MD = [
  '# 测试用例',
  '',
  '### SPEC-01 TS 用例可定位展示',
  '',
  '##### SC-01 TS 引用卡',
  '',
  '```code-ref-js',
  JSON.stringify({ path: f_TS_FILE, method: f_METHOD }),
  '```',
  '',
].join('\n');

// node 命令替身：只拦截 node --test 调用（记录 argv、cwd 后按给定输出回包），其余 node 调用
// 回落内置虚拟命令；账本（argv、cwd）作运行器装配的独立观测面。
function f_stubNode(t, calls, { stdout = `ok 1 - ${f_CASE_NAME}\n`, status = 0 } = {}) {
  mgr.command('node').t_onRun((call) => {
    const { argv, options } = call;
    if (!argv.includes('--test')) return undefined; // 非 node --test 调用回落内置虚拟命令
    calls.push({ argv: [...argv], cwd: String(options?.cwd ?? '') });
    return { status, stdout, stderr: '' };
  });
  t.after(() => { mgr.command('node').t_onRun(null); });
}

/**
 * 场景：SC-01 code-ref-js 引用块指向 .ts 文件时，看板「测试用例」页签引用卡定位到具名用例并展示
 * 源码切片、出现「运行」按钮。输入：【文件】项目 tests/ui/home.test.ts（真实 TS 语法）与 package.json；
 * 【界面】条目「测试用例」页签打开登记的 TS 引用卡。
 * 预期：TS 引用卡定位到具名用例并展示源码切片与运行按钮（下列各项逐条成立）。
 * 预期 1：卡片渲染源码切片、不出现引用错误（现状解析报「扩展名与语言不符」→ 断言红灯）；
 * 预期 2：解析到具名用例后卡片出现「运行」按钮。
 * 单号：REQ-20261216-009（SPEC-01）。
 */
test('SC-01 TS 引用卡定位并展示源码切片', async function testTsCardResolvesAndRenders(t) {
  const item = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(fs) { f_seedProjectFiles(fs, { tsx: true }); },
  }));
  // 输入：打开条目「测试用例」页签，等引用解析落定（成功渲染切片或失败显示错误，二者必现其一）
  await i_openItem(f, item.id);
  await f.page.locator(i_drawerTab('cases')).click();
  await f.page.locator(`${i_SEL.docView} p.muted`, { hasText: '加载中…' }).waitFor({ state: 'detached' });
  const card = f.page.locator(`${i_SEL.docView} .coderef >> nth=0`);
  await card.locator('.cr-code, .cr-error').first().waitFor({ state: 'visible' });
  // 预期 1：TS 引用解析成功，卡片渲染源码切片而非引用错误（现状报「扩展名与语言不符」→ 红灯）
  assert.equal(await card.locator('.cr-code').count(), 1, 'TS 引用卡应渲染源码切片（现状解析失败显示引用错误）');
  assert.equal(await card.locator('.cr-error').count(), 0, 'TS 引用卡不应出现引用错误');
  // 预期 2：解析到具名用例后出现「运行」按钮（单条运行入口）
  assert.equal(await card.locator('.cr-run').count(), 1, 'TS 引用卡解析成功后应出现「运行」按钮');
});

/**
 * 场景：SC-02 项目清单声明 tsx 时，单条运行按 node --import tsx --test 形态真实执行并按 TAP 判定
 * 通过。输入：【接口】POST /api/testing/case-run 单跑 tests/ui/home.test.ts 的具名用例（页面「运行」
 * 同一接口）；【文件】package.json devDependencies 声明 tsx；【命令】node 替身回 TAP ok 行 + 退出码 0。
 * 预期：TS 单条运行按 node --import tsx --test 形态执行并按 TAP 判定（下列各项逐条成立）。
 * 预期 1：运行完成（现状按 JS 解析 400「扩展名与语言不符」→ 断言红灯）；预期 2：node 账本恰一次
 * 调用，argv 为 node --import tsx --test --test-name-pattern <精确表达式> <文件绝对路径>、cwd 为
 * 项目根；预期 3：通过判定与退出码按实际执行回传。
 * 单号：REQ-20261216-009（SPEC-02）。
 */
test('SC-02 TS 单条运行按默认推断带 tsx 执行', async function testTsSingleRunUsesInferredTsx(t) {
  const nodeCalls = [];
  const item = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(fs) { f_seedProjectFiles(fs, { tsx: true }); },
    setup() { f_stubNode(t, nodeCalls); },
  }));
  // 输入：单用例运行入口直调 .ts 用例（与页面「运行」同一接口）
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, { path: f_TS_FILE, method: f_METHOD });
  // 预期 1：运行完成（现状按 JS 解析直接拒绝 → 红灯）
  assert.equal(r.status, 200, `TS 用例应可运行：${JSON.stringify(r.json)}`);
  // 预期 2：清单声明 tsx 时按 node --import tsx --test 形态执行，保留过滤参数与文件路径，项目根执行
  assert.equal(r.json.passed, true, `清单声明 tsx 时单跑应通过：${JSON.stringify(r.json)}`);
  assert.equal(nodeCalls.length, 1, `应恰一次 node --test 调用：${JSON.stringify(nodeCalls)}`);
  assert.deepEqual(
    nodeCalls[0].argv,
    ['--import', 'tsx', '--test', '--test-name-pattern', `^${f_CASE_NAME}$`, `${i_PROJECT_ROOT}/${f_TS_FILE}`],
    `命令应为 node --import tsx --test 形态：${JSON.stringify(nodeCalls[0].argv)}`,
  );
  assert.equal(nodeCalls[0].cwd, i_PROJECT_ROOT, `应在项目根执行：${nodeCalls[0].cwd}`);
  // 预期 3：结果按实际执行记录，退出码如实回传
  assert.equal(r.json.exitCode, 0, `退出码应如实回传：${JSON.stringify(r.json)}`);
});

/**
 * 场景：SC-05 任务设置「测试运行器」分区新增 TypeScript 测试命令字段，保存后原样读回、既有分区
 * 字段不受影响。输入：【接口】POST /api/tasks/settings 保存带 tsTestCommand 的 testing 分区后 GET 读回。
 * 预期：TypeScript 测试命令声明保存后原样读回（下列各项逐条成立）。
 * 预期 1：保存响应回带该字段（现状未知字段被静默丢弃 → 断言红灯）；预期 2：重新读取原样返回
 * （真实落盘）；预期 3：既有分区字段不被丢弃。
 * 单号：REQ-20261216-009（SPEC-05）。REQ-20261218-001 修订：pythonCommand 随「删除 Python
 * 命令配置」从分区移除，保存载荷与期望读回形态都不再含该字段。
 */
test('SC-05 TypeScript 测试命令声明保存后原样读回', async function testTsTestCommandSettingRoundTrip(t) {
  const f = await i_openBoard(t, {});
  const testing = {
    testDirs: ['tests/ui'],
    swiftTargets: [],
    scheme: '',
    destination: '',
    tsTestCommand: 'node --import tsx --test',
  };
  // 输入：保存带 tsTestCommand 的测试运行器分区
  const saved = await f.environment.http.request('POST', `/api/tasks/settings${f_PROJECT_Q}`, { testing });
  assert.equal(saved.status, 200, `保存应成功：${JSON.stringify(saved.json)}`);
  // 预期 1：保存响应回带 testing 分区（含 tsTestCommand；现状未知字段被丢弃 → 红灯）
  assert.deepEqual(saved.json.settings?.testing, testing, `保存响应应回带 tsTestCommand：${JSON.stringify(saved.json.settings)}`);
  // 预期 2：重新读取原样返回（真实落盘，非仅回显请求体）
  const loaded = await f.environment.http.request('GET', `/api/tasks/settings${f_PROJECT_Q}`);
  assert.deepEqual(loaded.json.settings?.testing, testing, `声明应持久化并可读回：${JSON.stringify(loaded.json.settings)}`);
  // 预期 3：独立配置字段不被丢弃
  assert.equal(loaded.json.settings?.refine?.autoPlanAfterDone, false, '既有分区字段不得丢失');
});

/**
 * 场景：SC-04 确认复验对声明目录下的 .ts 文件消费显式声明的 TS 命令、识别用例进度，不再记为
 * 「跳过：没有对应运行器」。输入：【文件】项目 package.json 未声明 tsx、任务设置 testDirs 声明
 * tests/ui 且 tsTestCommand 声明 node --import tsx --test、TS 用例以含单号消息提交；【界面】确认页
 * 点「重新核验」；【命令】node 替身回 TAP ok 行 + 退出码 0。
 * 预期：确认复验对 TS 文件消费声明命令并识别用例进度（下列各项逐条成立）。
 * 预期 1：核验实际运行 TS 文件而非整体跳过（现状 .ts 无运行器被跳过 → 断言红灯）；预期 2：node
 * 组按声明命令形态在项目根执行该文件；预期 3：用例进度识别为 1 条全过、.ts 不进跳过清单。
 * 单号：REQ-20261216-009（SPEC-04）。
 */
test('SC-04 确认复验对 TS 文件消费声明命令并识别进度', async function testConfirmVerifyRunsTsFilesWithDeclaredCommand(t) {
  const nodeCalls = [];
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.mkdirSync('/mock/project/tests/ui', { recursive: true });
      fs.writeFileSync(`/mock/project/${f_TS_FILE}`, f_tsHomeTest());
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        version: 1,
        testing: { testDirs: ['tests/ui'], tsTestCommand: 'node --import tsx --test' },
      }));
    },
    setup(env) {
      // 以含单号消息提交本单 TS 用例（模拟收口 test 组提交，纳入本单涉及文件）
      env.fs.writeTextFile(`/mock/project/${f_TS_FILE}`, `${env.fs.readTextFile(`/mock/project/${f_TS_FILE}`)}\n// 收口提交版\n`);
      env.git.i_run(['add', '--', f_TS_FILE]);
      const committed = env.git.i_run(['commit', '-m', `test: 本单涉及用例 ${i_CONFIRM_ID}`]);
      assert.equal(committed.status, 0, `前置：TS 用例应以含单号消息成功提交：${committed.stderr || committed.stdout}`);
      f_stubNode(t, nodeCalls);
      // npm 兜底替身：防旧实现透传真实 npm
      mgr.t_defineUserCommand('npm', {
        i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
        i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
      });
    },
  });
  // 基线：触发前无核验结论、无任何 node 调用
  assert.equal(i_confirmRecord(f).verify, null, '触发前不应有核验结论');
  assert.deepEqual(nodeCalls, [], '触发前不应有 node 调用');
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => {
    const rows = f.requests('GET', `/api/confirms/${i_CONFIRM_ID}/task`);
    return rows.at(-1)?.serverResponse?.json?.task?.status ?? null;
  }, { timeout: 20_000, message: '重新核验应完成' }).toBe('done');
  const task = f.requests('GET', `/api/confirms/${i_CONFIRM_ID}/task`).at(-1)?.serverResponse?.json?.task ?? null;
  const verify = i_confirmRecord(f).verify;
  assert.equal(task?.result?.ok, true, `核验应通过：${JSON.stringify(task?.result).slice(0, 300)}`);
  // 预期 1：TS 文件实际运行而非整体跳过（现状 .ts 无对应运行器被跳过 → 红灯）
  assert.ok(verify?.test && !verify.test.skipped, `TS 文件应实际运行而非整体跳过：${JSON.stringify(verify)}`);
  // 预期 2：node 组按声明命令形态在项目根执行该 TS 文件
  const tsGroup = (verify.test.groups || []).find((g) => g.runner === 'node' && String(g.cmd).includes(f_TS_FILE));
  assert.ok(tsGroup, `应有运行 TS 文件的 node 组：${JSON.stringify(verify.test.groups)}`);
  assert.match(String(tsGroup.cmd), /--import tsx --test/, `TS 组命令应带声明的加载器参数：${tsGroup.cmd}`);
  assert.equal(nodeCalls.length, 1, `应恰一次 node 调用：${JSON.stringify(nodeCalls)}`);
  assert.deepEqual(nodeCalls[0].argv.slice(0, 3), ['--import', 'tsx', '--test'], `加载器参数应紧跟 node：${JSON.stringify(nodeCalls[0].argv)}`);
  assert.ok(nodeCalls[0].argv.some((a) => String(a).endsWith(f_TS_FILE)), `命令应携带 TS 文件：${JSON.stringify(nodeCalls[0].argv)}`);
  assert.equal(nodeCalls[0].cwd, i_PROJECT_ROOT, `应在项目根执行：${nodeCalls[0].cwd}`);
  // 预期 3：用例进度识别为 1 条全过，.ts 不进跳过清单
  assert.equal(verify.test.cases.total, 1, `应识别 1 条用例：${JSON.stringify(verify.test.cases)}`);
  assert.equal(verify.test.cases.pass, 1, `用例应全部通过：${JSON.stringify(verify.test.cases)}`);
  const skippedTs = (verify.test.skippedFiles || []).filter((s) => String(s.path).includes(f_TS_FILE));
  assert.deepEqual(skippedTs, [], `.ts 不应进跳过清单：${JSON.stringify(verify.test.skippedFiles)}`);
});

/**
 * 场景：SC-06 显式声明与清单推断都不可用（未声明 tsx）时，单条运行按「无法运行」明确报错，点名
 * 缺少 tsx 加载器与受影响文件，不执行任何命令。输入：【接口】POST /api/testing/case-run 单跑 .ts
 * 用例；【文件】package.json 不声明 tsx、任务设置不声明 TS 命令。
 * 预期：缺 tsx 加载器时明确报错且不执行命令（下列各项逐条成立）。
 * 预期 1：拒绝运行且错误点名 tsx 与受影响文件（现状报「扩展名与语言不符」→ 断言红灯）；预期 2：
 * 不执行任何命令、不判通过。
 * 单号：REQ-20261216-009（SPEC-06）。
 */
test('SC-06 缺 tsx 加载器时明确报错且不执行命令', async function testTsMissingLoaderReportsReason(t) {
  const nodeCalls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { docs: { 'test-cases.md': f_CASES_MD } })],
    seed(fs) { f_seedProjectFiles(fs, { tsx: false }); },
    setup() { f_stubNode(t, nodeCalls); },
  }));
  // 输入：单跑清单未声明 tsx 的项目的 .ts 用例
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, { path: f_TS_FILE, method: f_METHOD });
  // 预期 1：按「无法运行」明确报错，点名缺少 tsx 加载器与受影响文件（现状报「扩展名与语言不符」→ 红灯）
  assert.equal(r.status, 400, `缺加载器应拒绝运行：${JSON.stringify(r.json)}`);
  assert.match(String(r.json.error), /tsx/, `错误应点名缺少 tsx 加载器：${r.json.error}`);
  assert.ok(String(r.json.error).includes(f_TS_FILE), `错误应点名受影响文件 ${f_TS_FILE}：${r.json.error}`);
  // 预期 2：不执行任何命令、不判通过
  assert.deepEqual(nodeCalls, [], `缺加载器不应执行命令：${JSON.stringify(nodeCalls)}`);
  assert.equal(r.json.passed, undefined, `缺加载器不得判通过：${JSON.stringify(r.json)}`);
});

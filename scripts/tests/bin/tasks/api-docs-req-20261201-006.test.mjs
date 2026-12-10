// 文档与翻译增加 API 文档检测（REQ-20261201-006）命令行黑盒用例：人工终端执行完整 atb apidocs 命令，
// 环境边界全部经 litenvi-node 门面（文件走 lite-fs 内存卷，子进程走 lite-child_process 虚拟命令集）。
// 项目数据（package.json、入口文件、bin 命令、版本计划）一律经 seed 写进 /mock/project（初始条件），
// 初稿内容一律经真实命令 atb apidocs start / show 产生，不手写初稿、不 Mock 任何自研业务函数。
// 覆盖面：检测（export / bin 子目录）、API-export 初稿收录范围与 JSDoc 标注、API-bin 初稿与 help 失败、
// 空态与非 Node 跳过、启动门禁（合并中 / 单例 / 未检测到）、回执校验与收尾、中断。
// 本单分析阶段（业务未实现）：以下用例当前必须真实红灯——atb apidocs 尚不存在，
// 断言落在 node:assert 的决定性断言上（未知命令退出码非 0 → assert 失败）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_createHumanTerminal, i_MOCK_PROJECT_ROOT, i_resetHookWorld } from '../../lib/mock-agent.mjs';

const f_ID = 'BLD-20261201-001';
const f_ROOT = i_MOCK_PROJECT_ROOT;
// SPEC-04 规定的初稿落盘位置：版本计划的运行目录（runtime 不进 Git）
const f_DRAFT_DIR = path.join(f_ROOT, 'agent-team-board', 'runtime', 'builds', 'versions', f_ID, 'api-docs');

/** 输入：seed 后的人工终端（每个用例先 i_resetHookWorld 重建内存卷再装配）。 */
function f_terminal() {
  return i_createHumanTerminal({ projectRoot: f_ROOT });
}

/** 输入：播种一份 Node 项目——package.json、JS 入口（可选）、两个 bin 命令
 *（demo 的 --help 正常输出用法与参数；demo-bad 的 --help 以退出码 1 失败）、两个检测子目录。
 * exportDir 为 false 时不建 scripts/tests/export（「仅检测出 bin」前置用，REQ-20261201-006 分析修订）。 */
function f_seedNodeProject({ pkg, entry, exportDir = true } = {}) {
  fs.mkdirSync(path.join(f_ROOT, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(f_ROOT, 'package.json'), JSON.stringify(pkg));
  if (entry) fs.writeFileSync(path.join(f_ROOT, 'lib', 'index.mjs'), entry);
  if (exportDir) fs.mkdirSync(path.join(f_ROOT, 'scripts', 'tests', 'export'), { recursive: true });
  fs.mkdirSync(path.join(f_ROOT, 'scripts', 'tests', 'bin'), { recursive: true });
  fs.mkdirSync(path.join(f_ROOT, 'bin'), { recursive: true });
  fs.writeFileSync(
    path.join(f_ROOT, 'bin', 'demo'),
    '#!/usr/bin/env node\nif (process.argv.includes("--help")) { console.log("用法：demo <名字>\\n参数：名字 要打招呼的人\\n报错：名字为空时以退出码 2 结束"); process.exit(0); }\nconsole.log("hello");\n',
  );
  fs.writeFileSync(path.join(f_ROOT, 'bin', 'demo-bad'), '#!/usr/bin/env node\nif (process.argv.includes("--help")) process.exit(1);\nconsole.log("bad");\n');
}

/** 输入：播种版本计划记录（status 可覆写为 merging 等门禁场景）。 */
function f_seedVersion({ status = 'draft' } = {}) {
  const dir = path.join(f_ROOT, 'agent-team-board', 'runtime', 'builds', 'versions', f_ID);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'version.json'),
    JSON.stringify({ id: f_ID, name: 'v1.0', description: '原始版本说明', status, items: [], langs: ['cn'] }),
  );
}

/** 输入：检测出 JS 接口 + 命令行接口的完整世界——exports 指向 lib/index.mjs，
 * 入口文件含四个代表性导出：无 JSDoc 的公开函数、带 @param/@returns/@throws 的公开函数、
 * t_ 测试专用函数、pkg_ 包内专用与 f_ 文件私有函数（后两个不收录）。 */
function f_seedBothWorld({ status = 'draft' } = {}) {
  f_seedVersion({ status });
  f_seedNodeProject({
    pkg: { name: 'demo', version: '1.0.0', bin: { demo: 'bin/demo', 'demo-bad': 'bin/demo-bad' }, exports: { '.': './lib/index.mjs' } },
    entry: [
      '// 外部：校验规格映射。',
      'export function verifyMapping(readme, cases) { return Boolean(readme && cases); }',
      '/** 求两数之和。',
      ' * @param {number} a 加数。',
      ' * @param {number} b 被加数。',
      ' * @returns {number} 两数之和。',
      ' * @throws {Error} a 不是数字时抛出。',
      ' */',
      'export function add(a, b) { if (typeof a !== "number") throw new Error("a 必须是数字"); return a + b; }',
      '// 测试专用：注入测试世界。',
      'export function t_injectWorld(world) { return world; }',
      '// 内部：包内协作助手。',
      'export function pkg_helper() { return 1; }',
      '// 私有：文件内部密钥。',
      'export function f_secret() { return 2; }',
      '',
    ].join('\n'),
  });
}

/**
 * 场景：检测出 export 与 bin 两个子目录时，atb apidocs start 生成两份初稿并返回查漏补缺提示词；重复启动被拒。
 * 输入：【文件】exports 指向 lib/index.mjs + bin 两条命令 + scripts/tests/export、scripts/tests/bin + 版本计划；
 *      【命令行】atb apidocs start --id（两次）、atb apidocs show。
 * 预期：start 返回 api- 前缀 runId 与提示词（含两份初稿路径、比对范围、issue/done/fail 回执命令原文、只读对比约束）；
 *      show 能读到 API-export.md 与 API-bin.md 两份初稿全文；两份初稿落在版本运行目录 api-docs/ 下；
 *      第二次 start 失败并提示「已有进行中的 API 文档查漏补缺」。
 * 单号：REQ-20261201-006 SPEC-01、SPEC-02、SPEC-03、SPEC-05、SPEC-05-1。
 */
test('SC-API-01 start 生成两份初稿并返回查漏补缺提示词', async function test_SC_API_01_start生成两份初稿并返回查漏补缺提示词() {
  i_resetHookWorld();
  f_seedBothWorld();
  const term = f_terminal();
  // 输入：atb apidocs start --id <计划号> --json
  const started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  // 预期 1：启动成功，runId 形如 api-YYYYMMDD-HHMMSS-xxxx
  assert.equal(started.code, 0, `apidocs start 应成功：${started.err || started.out}`);
  const payload = JSON.parse(started.out);
  assert.match(payload.runId, /^api-\d{8}-\d{6}-[0-9a-f]{4,}$/, `runId 应为 api- 前缀（实际：${payload.runId}）`);
  // 预期 2：提示词含两份初稿文件、比对范围、三条回执命令原文与只读对比约束
  for (const piece of ['API-export.md', 'API-bin.md', '比对范围', 'atb apidocs issue <执行编号> --file <API-export.md|API-bin.md> --type <缺失|多余> --symbol "<接口名或命令名>" --new "<修改方案>" --note "<说明>"', 'atb apidocs done <执行编号> --summary "<一两句要点>"', 'atb apidocs fail <执行编号> --reason "<短句原因>"', '只读对比：不改初稿、不改源码、不提交任何文件']) {
    assert.ok(payload.prompt.includes(piece), `提示词应含「${piece}」`);
  }
  // 预期 3：show 能读到两份初稿全文，初稿落在版本运行目录 api-docs/ 下
  const shown = await term.run(['apidocs', 'show', payload.runId, '--json']);
  assert.equal(shown.code, 0, `apidocs show 应成功：${shown.err || shown.out}`);
  const view = JSON.parse(shown.out);
  assert.ok(view.drafts['API-export.md'] && view.drafts['API-export.md'].length > 0, 'show 应给出 API-export.md 初稿全文');
  assert.ok(view.drafts['API-bin.md'] && view.drafts['API-bin.md'].length > 0, 'show 应给出 API-bin.md 初稿全文');
  assert.equal(fs.existsSync(path.join(f_DRAFT_DIR, 'API-export.md')), true, 'API-export.md 初稿应写在版本运行目录 api-docs/ 下');
  assert.equal(fs.existsSync(path.join(f_DRAFT_DIR, 'API-bin.md')), true, 'API-bin.md 初稿应写在版本运行目录 api-docs/ 下');
  // 输入：同一版本再次 start
  const dup = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  // 预期 4：重复启动失败并说明单例原因
  assert.notEqual(dup.code, 0, '已有进行中的查漏补缺轮时不应再启动');
  assert.match(`${dup.out}${dup.err}`, /已有进行中的 API 文档查漏补缺/, '重复启动的拒绝原因应说明已有进行中的轮次');
});

/**
 * 场景：API-export.md 初稿只收录入口文件里无前缀与 t_ 前缀的导出，pkg_ / f_ 不出现；测试专用单独成组；
 * 有 JSDoc 的条目带参数、返回与报错说明，没写的标「缺参数说明」；初稿不落在项目根。
 * 输入：【文件】exports 指向含五种代表性导出的 lib/index.mjs；【命令行】start + show。
 * 预期：初稿含 verifyMapping（缺参数说明标注）、add（参数 a/b、返回「两数之和」、报错「a 必须是数字」）、
 *      t_injectWorld 且「测试专用」成组；不含 pkg_helper 与 f_secret；项目根没有 API-export.md 文件。
 * 单号：REQ-20261201-006 SPEC-02、SPEC-04。
 */
test('SC-API-02 export 初稿收录范围与 JSDoc 标注', async function test_SC_API_02_export初稿收录范围与JSDoc标注() {
  i_resetHookWorld();
  f_seedBothWorld();
  const term = f_terminal();
  // 输入：start 后读初稿
  const started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(started.code, 0, `apidocs start 应成功：${started.err || started.out}`);
  const shown = await term.run(['apidocs', 'show', JSON.parse(started.out).runId, '--json']);
  assert.equal(shown.code, 0, `apidocs show 应成功：${shown.err || shown.out}`);
  const draft = JSON.parse(shown.out).drafts['API-export.md'];
  // 预期 1：无 JSDoc 的公开函数收录并标注缺参数说明
  assert.ok(draft.includes('verifyMapping'), '公开函数 verifyMapping 应收录');
  assert.ok(draft.includes('缺参数说明'), '未写 JSDoc 的条目应标「缺参数说明」');
  // 预期 2：带 JSDoc 的条目含入参、出参与报错说明
  assert.ok(draft.includes('add'), '公开函数 add 应收录');
  assert.ok(draft.includes('a') && draft.includes('b'), '入参 a、b 应写明');
  assert.ok(draft.includes('两数之和'), '出参说明（@returns）应写明');
  assert.ok(draft.includes('a 必须是数字'), '报错说明（@throws）应写明');
  // 预期 3：t_ 前缀收录且「测试专用」单独成组
  assert.ok(draft.includes('t_injectWorld'), 't_ 前缀的测试专用导出应收录');
  assert.ok(draft.includes('测试专用'), '测试专用条目应单独成组标明');
  // 预期 4：pkg_ / f_ 不收录
  assert.equal(draft.includes('pkg_helper'), false, 'pkg_ 包内专用不应收录');
  assert.equal(draft.includes('f_secret'), false, 'f_ 文件私有不应收录');
  // 预期 5：初稿不落在项目根（底稿不是发布文档）
  assert.equal(fs.existsSync(path.join(f_ROOT, 'API-export.md')), false, '项目根不应出现 API-export.md');
});

/**
 * 场景：只检测出 bin 子目录时只生成 API-bin.md 初稿；help 正常的命令写明用法、参数与报错说明，
 * help 失败的命令只标注该命令「未获取到 help（原因）」，不中断整体。
 * 输入：【文件】bin 两条命令（demo 正常 / demo-bad 退出码 1）、scripts/tests/bin、无 export 子目录；
 *      【命令行】start + show。
 * 预期：show 只有 API-bin.md 一份初稿；初稿含 demo 的「用法：demo <名字>」、参数「要打招呼的人」与报错说明；
 *      demo-bad 一节含「未获取到 help」与原因；demo 一节不受影响。
 * 单号：REQ-20261201-006 SPEC-03、SPEC-03-1。
 */
test('SC-API-03 bin 初稿与单个命令 help 失败', async function test_SC_API_03_bin初稿与单个命令help失败() {
  i_resetHookWorld();
  f_seedVersion();
  f_seedNodeProject({ pkg: { name: 'demo', version: '1.0.0', bin: { demo: 'bin/demo', 'demo-bad': 'bin/demo-bad' } }, exportDir: false });
  const term = f_terminal();
  // 输入：start 后读初稿
  const started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(started.code, 0, `apidocs start 应成功：${started.err || started.out}`);
  const view = JSON.parse((await term.run(['apidocs', 'show', JSON.parse(started.out).runId, '--json'])).out);
  // 预期 1：只检测出 bin → 只有 API-bin.md 一份初稿
  assert.equal(Object.keys(view.drafts).includes('API-export.md'), false, '没有 export 子目录时不应生成 API-export.md');
  const draft = view.drafts['API-bin.md'];
  assert.ok(draft && draft.length > 0, 'show 应给出 API-bin.md 初稿全文');
  // 预期 2：help 正常的命令写明用法、参数、报错说明
  assert.ok(draft.includes('demo'), '命令名 demo 应写明');
  assert.ok(draft.includes('用法：demo <名字>'), 'usage 原文应写进初稿');
  assert.ok(draft.includes('要打招呼的人'), '参数说明应写明');
  assert.ok(draft.includes('名字为空时以退出码 2 结束'), '报错说明应写明');
  // 预期 3：help 失败的命令标注原因，不中断
  assert.ok(draft.includes('未获取到 help'), 'help 失败的命令应标「未获取到 help」');
  assert.ok(draft.includes('demo-bad'), '失败命令的命令名仍应出现');
});

/**
 * 场景：空态（两个子目录都没有）、非 Node 项目（无 package.json）、合并中、非法回执与收尾后回执都被拒绝；中断后 show 显示 failed。
 * 输入：【命令行】四个世界里的 start；正常世界 start 后 issue（非 API 文件 / 非法 type / 缺 symbol / 缺 new / 合法两条）、
 *      done 后再 issue、新一轮 start + fail + show。
 * 预期：空态与非 Node 的 start 失败并分别提示「未检测到…」「非 Node 项目」；合并中启动失败；
 *      三种非法回执失败且分别点名 --file / --type / --symbol 与 --new；合法回执成功；
 *      done 后再回执失败且含「已收尾」；fail 后 show 的 phase 为 failed。
 * 单号：REQ-20261201-006 SPEC-01-1、SPEC-10、SPEC-05-1、SPEC-06-1。
 */
test('SC-API-04 空态非Node门禁与回执校验', async function test_SC_API_04空态非Node门禁与回执校验() {
  // 输入：世界一——有 package.json、无 export / bin 子目录
  i_resetHookWorld();
  f_seedVersion();
  // 只写 package.json、不建 scripts/tests/export 与 scripts/tests/bin（f_seedNodeProject 会把两个子目录一并建出来，不能用）
  fs.writeFileSync(path.join(f_ROOT, 'package.json'), JSON.stringify({ name: 'demo', version: '1.0.0' }));
  let term = f_terminal();
  let refused = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  // 预期 1：空态 start 失败并说明未检测到
  assert.notEqual(refused.code, 0, '两个子目录都没有时不应启动');
  assert.match(`${refused.out}${refused.err}`, /未检测到 scripts\/tests\/export 与 scripts\/tests\/bin/, '空态拒绝原因应说明未检测到子目录');

  // 输入：世界二——项目根没有 package.json（非 Node）
  i_resetHookWorld();
  f_seedVersion();
  fs.mkdirSync(path.join(f_ROOT, 'scripts', 'tests', 'bin'), { recursive: true });
  term = f_terminal();
  refused = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  // 预期 2：非 Node 项目跳过并注明
  assert.notEqual(refused.code, 0, '非 Node 项目不应启动接口文档检测');
  assert.match(`${refused.out}${refused.err}`, /非 Node 项目/, '非 Node 拒绝原因应注明「非 Node 项目」');

  // 输入：世界三——版本合并中
  i_resetHookWorld();
  f_seedBothWorld({ status: 'merging' });
  term = f_terminal();
  refused = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  // 预期 3：合并中启动失败
  assert.notEqual(refused.code, 0, '版本合并中不应启动');
  assert.match(`${refused.out}${refused.err}`, /合并中/, '合并中的拒绝原因应说明合并中');

  // 输入：世界四——正常世界，校验回执
  i_resetHookWorld();
  f_seedBothWorld();
  term = f_terminal();
  const started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(started.code, 0, `apidocs start 应成功：${started.err || started.out}`);
  const runId = JSON.parse(started.out).runId;
  const badFile = await term.run(['apidocs', 'issue', runId, '--file', 'README.md', '--type', '缺失', '--symbol', 'x', '--new', 'y']);
  const badType = await term.run(['apidocs', 'issue', runId, '--file', 'API-export.md', '--type', '随便', '--symbol', 'x', '--new', 'y']);
  const noSymbol = await term.run(['apidocs', 'issue', runId, '--file', 'API-export.md', '--type', '缺失', '--new', 'y']);
  const noNew = await term.run(['apidocs', 'issue', runId, '--file', 'API-export.md', '--type', '缺失', '--symbol', 'x']);
  // 预期 4：三种非法回执分别点名 --file / --type / --symbol 与 --new
  assert.notEqual(badFile.code, 0, '非接口文档文件不应被回执');
  assert.match(`${badFile.out}${badFile.err}`, /--file/, '--file 非法的拒绝原因应点名 --file');
  assert.notEqual(badType.code, 0, '非法 type 不应被回执');
  assert.match(`${badType.out}${badType.err}`, /--type/, 'type 非法的拒绝原因应点名 --type');
  assert.notEqual(noSymbol.code, 0, '缺 --symbol 不应被回执');
  assert.match(`${noSymbol.out}${noSymbol.err}`, /--symbol/, '缺 --symbol 的拒绝原因应点名 --symbol');
  assert.notEqual(noNew.code, 0, '缺 --new 不应被回执');
  assert.match(`${noNew.out}${noNew.err}`, /--new/, '缺 --new 的拒绝原因应点名 --new');
  // 输入：两条合法回执（缺失 + 多余）后 done
  const ok1 = await term.run(['apidocs', 'issue', runId, '--file', 'API-export.md', '--type', '缺失', '--symbol', 'i_readAnalysisDocumentsAt', '--new', '补一节：读取条目分析文档', '--note', '整个函数未收录']);
  const ok2 = await term.run(['apidocs', 'issue', runId, '--file', 'API-export.md', '--type', '多余', '--symbol', 'i_oldEntry', '--new', '删掉该条目整节', '--note', '代码里已删除']);
  assert.equal(ok1.code, 0, `合法缺失回执应成功：${ok1.err || ok1.out}`);
  assert.equal(ok2.code, 0, `合法多余回执应成功：${ok2.err || ok2.out}`);
  const done = await term.run(['apidocs', 'done', runId, '--summary', '发现 2 处差异']);
  assert.equal(done.code, 0, `done 应成功：${done.err || done.out}`);
  // 输入：收尾后再回执
  const late = await term.run(['apidocs', 'issue', runId, '--file', 'API-export.md', '--type', '缺失', '--symbol', 'x', '--new', 'y']);
  // 预期 5：收尾后不能再回执
  assert.notEqual(late.code, 0, '收尾后不应再接受回执');
  assert.match(`${late.out}${late.err}`, /已收尾/, '收尾后回执的拒绝原因应说明已收尾');
  // 输入：新一轮 start + fail 中断
  const again = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(again.code, 0, `新一轮 start 应成功：${again.err || again.out}`);
  const nextRunId = JSON.parse(again.out).runId;
  assert.notEqual(nextRunId, runId, '新一轮应有新的 runId');
  await term.run(['apidocs', 'fail', nextRunId, '--reason', '读取入口文件失败']);
  const failed = JSON.parse((await term.run(['apidocs', 'show', nextRunId, '--json'])).out);
  // 预期 6：中断后 show 显示 failed 与原因
  assert.equal(failed.phase, 'failed', 'fail 后运行应为 failed');
  assert.match(String(failed.reason || ''), /读取入口文件失败/, '中断原因应随 show 透出');
});

/**
 * 场景：JS 入口按 exports → main 定位的三种形态与两类异常标注——exports 字符串直接使用、
 * exports 缺失时回退 main、两者都缺时初稿标注无 JS 入口、入口文件不存在时标注解析失败且不中断。
 * 输入：【文件】四个世界——exports 字符串 / 只有 main / 都没有 / exports 指向不存在的文件；
 *      【命令行】各世界 atb apidocs start + show。
 * 预期：字符串 exports 与 main 回退都按所指文件生成条目（函数名与入口相对路径出现）；
 *      都没有时初稿含「package.json 未配置 exports / main」；入口文件不存在时 start 仍成功，
 *      初稿含「入口文件解析失败」与文件名，流程不中断。
 * 单号：REQ-20261201-006 SPEC-02。
 */
test('SC-API-11 export 入口解析形态与失败标注', async function test_SC_API_11_export入口解析形态与失败标注() {
  // 输入：世界一——exports 为字符串形态
  i_resetHookWorld();
  f_seedVersion();
  f_seedNodeProject({ pkg: { name: 'demo', version: '1.0.0', exports: './lib/str-entry.mjs' } });
  fs.writeFileSync(path.join(f_ROOT, 'lib', 'str-entry.mjs'), '// 外部：字符串入口导出。\nexport function strOnly(x) { return x; }\n');
  let term = f_terminal();
  let started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(started.code, 0, `exports 字符串世界 start 应成功：${started.err || started.out}`);
  let draft = JSON.parse((await term.run(['apidocs', 'show', JSON.parse(started.out).runId, '--json'])).out).drafts['API-export.md'];
  // 预期 1：字符串 exports 直接作为入口使用，条目收录
  assert.ok(draft.includes('str-entry.mjs') && draft.includes('strOnly'), `字符串 exports 应按所指文件生成条目（实际：${draft.slice(0, 400)}）`);

  // 输入：世界二——没有 exports、只有 main
  i_resetHookWorld();
  f_seedVersion();
  f_seedNodeProject({ pkg: { name: 'demo', version: '1.0.0', main: './lib/main-entry.mjs' } });
  fs.writeFileSync(path.join(f_ROOT, 'lib', 'main-entry.mjs'), '// 外部：主入口导出。\nexport function mainOnly(y) { return y; }\n');
  term = f_terminal();
  started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(started.code, 0, `main 回退世界 start 应成功：${started.err || started.out}`);
  draft = JSON.parse((await term.run(['apidocs', 'show', JSON.parse(started.out).runId, '--json'])).out).drafts['API-export.md'];
  // 预期 2：exports 缺失时回退 main 指向的文件
  assert.ok(draft.includes('main-entry.mjs') && draft.includes('mainOnly'), `main 回退应按 main 所指文件生成条目（实际：${draft.slice(0, 400)}）`);

  // 输入：世界三——exports 与 main 都没有（export 子目录存在，检测通过）
  i_resetHookWorld();
  f_seedVersion();
  f_seedNodeProject({ pkg: { name: 'demo', version: '1.0.0' } });
  term = f_terminal();
  started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(started.code, 0, `无 JS 入口世界 start 应成功：${started.err || started.out}`);
  draft = JSON.parse((await term.run(['apidocs', 'show', JSON.parse(started.out).runId, '--json'])).out).drafts['API-export.md'];
  // 预期 3：两者都缺视为无 JS 入口，初稿标注而非拒绝
  assert.ok(draft.includes('package.json 未配置 exports / main'), `无 JS 入口时初稿应标注（实际：${draft.slice(0, 400)}）`);

  // 输入：世界四——exports 指向不存在的文件
  i_resetHookWorld();
  f_seedVersion();
  f_seedNodeProject({ pkg: { name: 'demo', version: '1.0.0', exports: { '.': './lib/missing.mjs' } } });
  term = f_terminal();
  started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  // 预期 4：入口文件不存在不中断整体流程，初稿标注解析失败与文件名
  assert.equal(started.code, 0, `入口文件不存在时 start 不应失败：${started.err || started.out}`);
  draft = JSON.parse((await term.run(['apidocs', 'show', JSON.parse(started.out).runId, '--json'])).out).drafts['API-export.md'];
  assert.ok(draft.includes('入口文件解析失败') && draft.includes('missing.mjs'), `入口解析失败应标注原因与文件（实际：${draft.slice(0, 400)}）`);
});

/**
 * 场景：bin 目录存在但 package.json 没配 bin 时初稿标注未配置；bin 为字符串形态时按包名作为命令名生成条目。
 * 输入：【文件】两个世界——无 bin 配置 / bin 为字符串；【命令行】各世界 start + show。
 * 预期：无 bin 配置时 start 成功、初稿含「package.json 未配置 bin」；字符串 bin 按包名（pkg.name）作命令名，
 *      help 输出（用法原文）照常结构化收录。
 * 单号：REQ-20261201-006 SPEC-03。
 */
test('SC-API-12 bin 未配置标注与字符串形态', async function test_SC_API_12_bin未配置标注与字符串形态() {
  // 输入：世界一——scripts/tests/bin 存在但 package.json 没配 bin
  i_resetHookWorld();
  f_seedVersion();
  f_seedNodeProject({ pkg: { name: 'demo', version: '1.0.0' }, exportDir: false });
  let term = f_terminal();
  let started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(started.code, 0, `未配置 bin 世界 start 应成功：${started.err || started.out}`);
  const view = JSON.parse((await term.run(['apidocs', 'show', JSON.parse(started.out).runId, '--json'])).out);
  const draft = view.drafts['API-bin.md'];
  // 预期 1：初稿标注「package.json 未配置 bin」而非拒绝
  assert.ok(draft && draft.length > 0, '未配置 bin 时仍应有 API-bin.md 初稿');
  assert.ok(draft.includes('package.json 未配置 bin'), `未配置 bin 时初稿应标注（实际：${draft.slice(0, 400)}）`);

  // 输入：世界二——bin 为字符串形态
  i_resetHookWorld();
  f_seedVersion();
  f_seedNodeProject({ pkg: { name: 'clidemo', version: '1.0.0', bin: 'bin/demo' }, exportDir: false });
  term = f_terminal();
  started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(started.code, 0, `bin 字符串世界 start 应成功：${started.err || started.out}`);
  const binDraft = JSON.parse((await term.run(['apidocs', 'show', JSON.parse(started.out).runId, '--json'])).out).drafts['API-bin.md'];
  // 预期 2：字符串 bin 按包名作命令名，help 原文照常收录
  assert.ok(binDraft.includes('clidemo'), `字符串 bin 应以包名为命令名（实际：${binDraft.slice(0, 400)}）`);
  assert.ok(binDraft.includes('用法：demo <名字>'), '字符串 bin 的 help 用法原文应写进初稿');
});

/**
 * 场景：中断后已回执的差异保留在原轮；新一轮 start 不带入上一轮的差异与决断（全新空轮）。
 * 输入：【文件】完整世界；【命令行】start → issue 一条 → fail 中断 → show 旧轮 → start 新轮 → show 新轮 → done。
 * 预期：fail 后旧轮 show 的 phase 为 failed、issues 仍含已回执那条；新一轮 show 的 phase 为 running、
 *      issues 为空表（旧结论不带入）；新一轮可正常回执收尾。
 * 单号：REQ-20261201-006 SPEC-05-1。
 */
test('SC-API-13 中断后差异保留与新一轮不带入旧结论', async function test_SC_API_13_中断后差异保留与新一轮不带入旧结论() {
  i_resetHookWorld();
  f_seedBothWorld();
  const term = f_terminal();
  // 输入：第一轮回执一条后中断
  const started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(started.code, 0, `start 应成功：${started.err || started.out}`);
  const firstRunId = JSON.parse(started.out).runId;
  const issued = await term.run(['apidocs', 'issue', firstRunId, '--file', 'API-export.md', '--type', '缺失', '--symbol', 'verifyMapping', '--new', '补：入参 readme、cases 说明', '--note', '入参未写明']);
  assert.equal(issued.code, 0, `回执应成功：${issued.err || issued.out}`);
  const failed = await term.run(['apidocs', 'fail', firstRunId, '--reason', '读取入口文件失败']);
  assert.equal(failed.code, 0, `fail 应成功：${failed.err || failed.out}`);
  // 预期 1：中断后旧轮的差异保留（不因中断丢失）
  const oldView = JSON.parse((await term.run(['apidocs', 'show', firstRunId, '--json'])).out);
  assert.equal(oldView.phase, 'failed', '旧轮应为 failed');
  assert.equal(oldView.issues.length, 1, '中断后已回执的差异应保留');
  assert.equal(oldView.issues[0].symbol, 'verifyMapping', '保留的差异应是已回执那条');
  // 输入：开新一轮并读新轮 show
  const again = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(again.code, 0, `新一轮 start 应成功：${again.err || again.out}`);
  const secondRunId = JSON.parse(again.out).runId;
  assert.notEqual(secondRunId, firstRunId, '新一轮应有新的 runId');
  const newView = JSON.parse((await term.run(['apidocs', 'show', secondRunId, '--json'])).out);
  // 预期 2：新一轮是空轮——旧差异与决断不带入
  assert.equal(newView.phase, 'running', '新一轮应为 running');
  assert.equal(newView.issues.length, 0, `新一轮不应带入旧结论（实际：${JSON.stringify(newView.issues)}）`);
  // 输入：新一轮正常回执并收尾
  const ok = await term.run(['apidocs', 'issue', secondRunId, '--file', 'API-bin.md', '--type', '多余', '--symbol', 'demo-bad', '--new', '删掉该命令一节', '--note', '命令已下线']);
  assert.equal(ok.code, 0, `新一轮回执应成功：${ok.err || ok.out}`);
  const done = await term.run(['apidocs', 'done', secondRunId, '--summary', '发现 1 处差异']);
  assert.equal(done.code, 0, `新一轮 done 应成功：${done.err || done.out}`);
});

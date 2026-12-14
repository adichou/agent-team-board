// 发布前 main 全量测试的失败用例重跑（REQ-20261214-007）浏览器功能用例：真实页面与生产前后端，
// 环境边界使用 litenvi-node（lite 链内存 Git 与内存卷；npm 首轮全量测试在命令边界打桩，重跑的
// node --test 经 mgr 命令注册表打桩——与定时任务重跑用例族同款装配）。覆盖面：首轮失败后只对失败
// 用例按文件分组重跑、重跑与首轮同一隔离工作树（SC-01）；最多两轮、两轮仍失败按既有失败口径提 Bug
// 并更新为最新错误（SC-02）；重跑取不到结果按仍失败并保留首轮错误、注记写明未取得结果（SC-03）；
// 重跑进行中页面可见轮次与文件进度、重跑期间 main 有新提交时发布作废（SC-04）；总预算在重跑期间
// 耗尽按超时口径收尾、重跑子进程以独立进程组启动（SC-05）。断言保留在用例本体；helper 只做装配、
// 操作与读取，返回独立观测事实。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_CONFIG_FILE, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_NAMES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_FILES = Object.fromEntries(f_NAMES.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_REVIEWED = Object.fromEntries(Object.entries(f_FILES).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_VERSION = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_REVIEWED }, docs: { commitHash: '01'.repeat(20), files: f_FILES, scopeFp: 'test-scope', scopeStale: false } };
const f_MAIN_MANIFEST = { name: 'release-demo', version: '1.2.3', private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } };

// 失败用例与首轮错误信息（名字不带正则特殊字符，便于按 `^用例名$` 断言重跑参数）。
const f_CASE_A = 'SC-R01 负载敏感用例';
const f_FILE_A = 'tests/release.test.mjs';
const f_MSG_FIRST = 'Expected values to be strictly equal: 首轮 1 实际 2';

// 首轮全量 TAP：1 条失败（真实形状：带 location 与 error，解析出的失败文件即 f_FILE_A）。
const f_TAP_FIRST_FAIL = [
  '> release-demo@1.2.3 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  'ok 1 - 用例 1',
  `not ok 2 - ${f_CASE_A}`,
  '  ---',
  '  duration_ms: 12.50',
  "  type: 'test'",
  `  location: './${f_FILE_A}:20:3'`,
  "  failureType: 'testCodeFailure'",
  `  error: '${f_MSG_FIRST}'`,
  '  ...',
  '1..2',
  '# tests 2',
  '# suites 0',
  '# pass 1',
  '# fail 1',
  '# duration_ms 4100.4',
].join('\n');

// 重跑 TAP 三种形态：转通过 / 仍失败（带新一轮错误信息）/ 取不到该用例结果（无 ok 与 not ok 行）。
const f_TAP_RERUN_OK = [
  'TAP version 13',
  `ok 1 - ${f_CASE_A}`,
  '1..1',
  '# tests 1',
  '# pass 1',
  '# fail 0',
].join('\n');
const f_TAP_RERUN_FAIL = (message) => [
  'TAP version 13',
  `not ok 1 - ${f_CASE_A}`,
  '  ---',
  '  duration_ms: 40.20',
  "  type: 'test'",
  `  location: './${f_FILE_A}:20:3'`,
  "  failureType: 'testCodeFailure'",
  `  error: '${message}'`,
  '  ...',
  '1..1',
  '# tests 1',
  '# pass 0',
  '# fail 1',
].join('\n');
const f_TAP_RERUN_EMPTY = [
  'TAP version 13',
  '1..0',
  '# tests 0',
  '# pass 0',
  '# fail 0',
].join('\n');

// 装配：九份发布文档与 main 清单真实提交进 main，dev 指向同一提交并检出；git 命令边界挂可推送的
// 测试远端（通过态用例要走到推送与发布确认）。config 透传发布配置（SC-05 用 mainTestTimeoutMs）。
let remote;
async function f_openPublish(t, { config = null } = {}) {
  const f = await i_openBuild(t, { git: false, versions: [f_VERSION], seed(fs) {
    if (config) fs.writeFileSync(i_CONFIG_FILE, JSON.stringify(config));
    for (const name of f_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(f_MAIN_MANIFEST, null, 2)}\n`);
  }, async setup(env) {
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_NAMES, 'package.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_log()[0].hash;
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]'), '发布步骤应提供「发布」入口').toBeVisible();
  return f;
}

// 环境脚本：npm 命令边界——安装依赖恒成功，首轮全量测试返回给定结果（result 可改写）。
function f_scriptNpm(t, { status, stdout }) {
  const script = { result: { status, stdout, stderr: '' } };
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(async (call) => {
    const [action, name] = call.argv;
    if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
    if (action === 'test' || (action === 'run' && name === 'test')) return script.result;
    return undefined;
  });
  return script;
}

// 环境脚本：失败用例重跑的 node --test 替身（按 --test-name-pattern 识别，非重跑命令交回内置）。
// result 为固定结果或按调用序号取结果（SC-02 用序号区分两轮的错误信息）；hang 挂起不返回（SC-05
// 总预算超时场景）；hold 为外部闸门（SC-04 在重跑挂住期间做 main 变更）。
function f_scriptNodeRerun(t, script = {}) {
  const state = { seq: 0, ...script };
  const node = mgr.command('node');
  t.after(() => node.t_onRun(null));
  node.t_onRun(async (call) => {
    if (!call.argv.includes('--test-name-pattern')) return undefined;
    state.seq += 1;
    const r = typeof state.result === 'function' ? state.result(state.seq) : state.result;
    if (state.hang) await new Promise(() => {});
    if (state.hold) await state.hold;
    return { status: r.status ?? 0, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  });
  return state;
}

// 读取：命令账本里的调用（按发生顺序），用于独立核对重跑参数、工作目录与先后关系。
function f_calls(pattern) {
  return liteChildProcess.t_calls().filter((call) => pattern(call));
}
const f_isWorktreeAdd = (call) => call.command === 'git' && call.args.includes('worktree') && call.args.includes('add');
const f_isWorktreeRemove = (call) => call.command === 'git' && call.args.includes('worktree') && call.args.includes('remove');
const f_isInstall = (call) => call.command === 'npm' && ['install', 'ci'].includes(call.args[0]);
const f_isTest = (call) => call.command === 'npm' && (call.args[0] === 'test' || (call.args[0] === 'run' && call.args[1] === 'test'));
const f_isRerun = (call) => call.command === 'node' && call.args.includes('--test-name-pattern');
// worktree add 的目标目录：add 之后第一个不以 - 开头的参数。
const f_worktreePath = (call) => call.args[call.args.indexOf('add') + 1];

// 读取：自动提的 Bug（状态文件 + README 正文）。
function f_bugs(f) {
  const dir = `${i_BOARD_ROOT}/runtime/status`;
  return f.environment.fs.listDir(dir).filter((name) => name.startsWith('BUG-') && name.endsWith('.json')).map((name) => {
    const id = name.slice(0, -5);
    return { id, state: JSON.parse(f.environment.fs.readTextFile(`${dir}/${name}`)), readme: f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/bugs/${id}/README.md`) };
  });
}

// 操作：点击「发布」并等待二次确认弹窗就绪。
async function f_toConfirm(f) {
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo'), '检查通过后应进入二次确认').toHaveText('确认发布');
}

// 等待就绪信号：发布启动请求已有服务端回包，且发布主按钮离开「发布中…」禁用态（显示
// 已发布，或恢复可点）。只用于等待流程落定，结果由各用例的断言判断。
async function f_waitSettled(f) {
  await expect.poll(async () => {
    const responded = f.environment.http.requests.some((r) => r.method === 'POST' && r.path.endsWith('/start') && r.serverResponse);
    if (!responded) return false;
    const button = f.page.locator('[data-rel-publish]');
    return (await button.innerText()) === '已发布' || !(await button.isDisabled());
  }, { timeout: 20000, message: '发布流程应落定' }).toBe(true);
}

// 等待信号：全量测试流程出现首个可观测点——重跑子进程已发起（重跑进行中），或发布流程已整体
// 落定（当前实现首轮失败即终止、无重跑）。两种实现形态都能落定，后续由断言点名区分。
async function f_waitRerunOrSettled(f) {
  await expect.poll(async () => f_calls(f_isRerun).length > 0
    || f.environment.http.requests.some((r) => r.method === 'POST' && r.path.endsWith('/start') && r.serverResponse),
  { timeout: 20000, message: '应发起失败用例重跑或结束发布流程' }).toBe(true);
}

// 操作：在 main 上追加一个提交（模拟他人重跑期间向 main 合入），完成后切回 dev。
function f_commitOnMain(f) {
  const git = f.environment.git;
  assert.equal(git.i_run(['switch', 'main']).status, 0, '夹具应能切到 main 追加提交');
  f.environment.fs.writeTextFile(`${i_PROJECT_ROOT}/late.txt`, '重跑期间合入 main 的提交\n');
  assert.equal(git.i_run(['add', '--', 'late.txt']).status, 0, 'main 追加提交应暂存');
  assert.equal(git.i_run(['commit', '-m', 'fix: 重跑期间合入 main']).status, 0, 'main 追加提交应创建');
  assert.equal(git.i_run(['switch', 'dev']).status, 0, '追加后应切回 dev');
}

/**
 * 场景：首轮全量测试 1 个用例失败，重跑该文件里这条用例转通过——发布按通过继续，留痕可见。
 * 输入：【界面】点「发布」→ 确认发布；【命令】首轮 npm test 返回 1 条 not ok（含文件位置），
 * 重跑 node --test 替身返回该用例通过。
 * 预期：发布成功置为已发布；只重跑失败用例（首轮 npm test 恰一次、重跑恰一次，参数为 `^用例名$`
 * 精确正则与失败文件路径）；重跑与首轮同一份隔离工作树，顺序为建树→装依赖→首轮→重跑→清理；
 * 通过行带重跑留痕（用例名、第 1 轮转通过、首轮错误信息）；不提 Bug。
 * 单号：REQ-20261214-007（SPEC-01 / SPEC-02 / SPEC-03 / SPEC-06 / SPEC-08）
 */
test('SC-01 重跑转通过后发布成功且重跑留痕可见', async function testRerunPassPublishesWithTrace(t) {
  // 输入：进入发布步，首轮失败 TAP + 重跑通过替身，确认发布。
  const f = await f_openPublish(t);
  f_scriptNpm(t, { status: 1, stdout: f_TAP_FIRST_FAIL });
  f_scriptNodeRerun(t, { result: { status: 0, stdout: f_TAP_RERUN_OK } });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 1：重跑通过后发布按通过继续——置为已发布（红灯：当前首轮失败即终止发布）。
  const publishButton = f.page.locator('[data-rel-publish]');
  await expect.poll(async () => publishButton.innerText(), { timeout: 20000, message: '发布流程应落定到终态' }).not.toMatch(/发布中/);
  assert.equal(await publishButton.innerText(), '已发布', `重跑转通过后应置为已发布（实际：${await publishButton.innerText()}）`);
  assert.ok(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, '重跑转通过后版本应落盘已发布');
  // 预期 2：只重跑失败用例——首轮 npm test 恰一次，重跑恰一次，参数为精确用例名正则与失败文件。
  assert.equal(f_calls(f_isTest).length, 1, `首轮全量测试应恰好执行一次：${JSON.stringify(f_calls(f_isTest).map((c) => c.args))}`);
  const reruns = f_calls(f_isRerun);
  assert.equal(reruns.length, 1, `失败用例重跑应恰好发起一次（实际 ${reruns.length}）：${JSON.stringify(reruns.map((c) => c.args))}`);
  assert.ok(reruns[0].args.includes('--test-name-pattern'), `重跑应用例名匹配模式（--test-name-pattern）：${JSON.stringify(reruns[0].args)}`);
  assert.ok(reruns[0].args.includes(`^${f_CASE_A}$`), `重跑正则应精确匹配失败用例名 ^${f_CASE_A}$：${JSON.stringify(reruns[0].args)}`);
  assert.ok(reruns[0].args.some((a) => String(a).endsWith(f_FILE_A)), `重跑应针对失败用例所在文件 ${f_FILE_A}：${JSON.stringify(reruns[0].args)}`);
  // 预期 3：重跑与首轮同一份隔离工作树；顺序为建树→装依赖→首轮→重跑→清理；清理后不残留。
  const add = f_calls(f_isWorktreeAdd)[0];
  const wtPath = f_worktreePath(add);
  assert.equal(reruns[0].options.cwd, wtPath, `重跑应在首轮的隔离工作树内执行（期望 ${wtPath}，实际 ${reruns[0].options?.cwd}）`);
  const sequence = liteChildProcess.t_calls().map((call) => [f_isWorktreeAdd, f_isInstall, f_isTest, f_isRerun, f_isWorktreeRemove].findIndex((is) => is(call))).filter((i) => i >= 0);
  assert.deepEqual(sequence, [0, 1, 2, 3, 4], `应按 建树→安装→首轮→重跑→清理 顺序执行（实际顺序编号：${sequence.join(',')}）`);
  assert.equal(f.environment.fs.exists(wtPath), false, '发布结束后隔离工作树目录应清理');
  // 预期 4：通过行带重跑留痕——重跑轮次、用例名、轮次与首轮错误信息（不得当作首轮就通过）。
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /main 全量测试[\s\S]{0,60}通过/, `结果行应按通过收尾：${text}`);
  assert.match(text, /重跑 1 轮后 1 个用例转通过/, `通过行应写明重跑转通过：${text}`);
  assert.ok(text.includes(f_CASE_A), `转通过留痕应含用例名 ${f_CASE_A}：${text}`);
  assert.match(text, /第 1 轮转通过/, `转通过留痕应写明第几轮转通过：${text}`);
  assert.ok(text.includes(f_MSG_FIRST), `转通过留痕应含首轮错误信息「${f_MSG_FIRST}」：${text}`);
  // 预期 5：重跑通过不是失败，不提 Bug。
  assert.deepEqual(f_bugs(f).map((b) => b.id), [], `重跑通过不得提 Bug（实际 ${JSON.stringify(f_bugs(f).map((b) => b.id))}）`);
});

/**
 * 场景：重跑两轮后用例仍失败——按既有失败口径收尾，错误信息更新为最新一轮，留痕写明轮次。
 * 输入：【界面】点「发布」→ 确认发布；【命令】首轮 npm test 返回 1 条 not ok，重跑替身两轮都返回
 * 同名 not ok（第 1 / 第 2 轮各自带新的错误信息）。
 * 预期：发布停止、版本未发布、自动提 1 条 Bug（名单为仍失败用例）；首轮全量只跑一次、重跑恰好
 * 两轮（转通过的口径下不该出现第三轮，仍失败同样止于两轮）；失败行注记「重跑 2 轮后仍失败 1 个
 * 用例」，失败详情显示最新一轮错误信息；隔离工作树清理。
 * 单号：REQ-20261214-007（SPEC-02 / SPEC-04 / SPEC-06）
 */
test('SC-02 重跑两轮仍失败按失败口径提 Bug 并更新为最新错误', async function testRerunStillFailsAfterTwoRounds(t) {
  // 输入：进入发布步，首轮失败 + 两轮重跑都失败（按轮次给新错误信息）。
  const f = await f_openPublish(t);
  f_scriptNpm(t, { status: 1, stdout: f_TAP_FIRST_FAIL });
  f_scriptNodeRerun(t, { result: (seq) => ({ status: 1, stdout: f_TAP_RERUN_FAIL(`第 ${seq} 轮重跑错误：负载下仍不稳定`) }) });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 1：按失败收尾——版本保持未发布、已提 Bug。
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /main 全量测试[\s\S]{0,60}失败/, `仍失败应按失败收尾：${text}`);
  assert.match(text, /已提 BUG-/, `仍失败应自动提 Bug 并显示编号：${text}`);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '两轮仍失败不得置为已发布');
  // 预期 2：首轮全量只跑一次、重跑恰好两轮（两轮上限）。
  assert.equal(f_calls(f_isTest).length, 1, `首轮全量测试应恰好执行一次：${JSON.stringify(f_calls(f_isTest).map((c) => c.args))}`);
  assert.equal(f_calls(f_isRerun).length, 2, `重跑应恰好两轮（实际 ${f_calls(f_isRerun).length}）：${JSON.stringify(f_calls(f_isRerun).map((c) => c.args))}`);
  // 预期 3：留痕——失败行注记重跑轮次，失败详情为最新一轮错误信息。
  assert.match(text, /重跑 2 轮后仍失败 1 个用例/, `失败行应注记重跑轮次与仍失败数量：${text}`);
  assert.ok(text.includes('第 2 轮重跑错误：负载下仍不稳定'), `失败详情应显示最新一轮（第 2 轮）错误信息：${text}`);
  // 预期 4：自动 Bug 名单为仍失败用例（标题与正文沿用既有口径）。
  const bugs = f_bugs(f);
  assert.equal(bugs.length, 1, `应恰好提 1 条 Bug（实际 ${bugs.length}）`);
  // Bug README 首行是看板统一生成的 Markdown 标题「# <编号> <标题>」。
  assert.equal(bugs[0].readme.split('\n')[0], `# ${bugs[0].id} 发布前 main 全量测试失败（v1.2.3，1 个用例）`, 'Bug 标题应写明版本号与仍失败用例数');
  assert.ok(bugs[0].readme.includes(f_CASE_A), `Bug 正文应含仍失败用例名：${bugs[0].readme}`);
  // 预期 5：隔离工作树清理。
  assert.equal(f.environment.fs.exists(f_worktreePath(f_calls(f_isWorktreeAdd)[0])), false, '失败后隔离工作树目录应清理');
});

/**
 * 场景：重跑取不到结果——重跑输出里没有该用例的 ok / not ok 行。
 * 输入：【界面】点「发布」→ 确认发布；【命令】首轮 npm test 返回 1 条 not ok，重跑替身两轮都返回
 * 不含该用例结果的输出（退出码 0 但零用例）。
 * 预期：相关用例按仍失败处理（发布停止、提 Bug），保留首轮错误信息不丢；结果注记写明「重跑未取得
 * 结果」与轮次；首轮全量只跑一次、重跑两轮；隔离工作树清理。
 * 单号：REQ-20261214-007（SPEC-05）
 */
test('SC-03 重跑未取得结果按仍失败并保留首轮错误', async function testRerunMissingResultsKeepsFirstFailure(t) {
  // 输入：进入发布步，首轮失败 + 重跑两轮都取不到该用例结果。
  const f = await f_openPublish(t);
  f_scriptNpm(t, { status: 1, stdout: f_TAP_FIRST_FAIL });
  f_scriptNodeRerun(t, { result: { status: 0, stdout: f_TAP_RERUN_EMPTY } });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 1：重跑两轮都执行过（红灯：当前实现不发生重跑）。
  assert.equal(f_calls(f_isTest).length, 1, `首轮全量测试应恰好执行一次：${JSON.stringify(f_calls(f_isTest).map((c) => c.args))}`);
  assert.equal(f_calls(f_isRerun).length, 2, `重跑应恰好两轮（实际 ${f_calls(f_isRerun).length}）：${JSON.stringify(f_calls(f_isRerun).map((c) => c.args))}`);
  // 预期 2：按仍失败收尾并提 Bug。
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /main 全量测试[\s\S]{0,60}失败/, `未取得结果应按仍失败收尾：${text}`);
  assert.match(text, /已提 BUG-/, `仍失败应自动提 Bug：${text}`);
  // 预期 3：注记写明重跑未取得结果与轮次。
  assert.match(text, /重跑未取得结果/, `结果应含「重跑未取得结果」注记：${text}`);
  assert.match(text, /第 1 轮[\s\S]{0,80}未取得结果/, `注记应写明是第几轮未取得结果：${text}`);
  // 预期 4：首轮错误信息保留（页面与 Bug 正文都不得丢失首轮现场）。
  assert.ok(text.includes(f_MSG_FIRST), `仍失败用例应保留首轮错误信息「${f_MSG_FIRST}」：${text}`);
  const bugs = f_bugs(f);
  assert.equal(bugs.length, 1, `应恰好提 1 条 Bug（实际 ${bugs.length}）`);
  assert.ok(bugs[0].readme.includes(f_CASE_A) && bugs[0].readme.includes(f_MSG_FIRST), `Bug 正文应含用例名与首轮错误：${bugs[0].readme}`);
  // 预期 5：隔离工作树清理。
  assert.equal(f.environment.fs.exists(f_worktreePath(f_calls(f_isWorktreeAdd)[0])), false, '失败后隔离工作树目录应清理');
});

/**
 * 场景：重跑进行中页面可见轮次与文件进度；重跑期间 main 有新提交时发布作废。
 * 输入：【界面】点「发布」→ 确认发布；【命令】首轮失败，重跑替身挂起等外部放行；【Git】重跑挂住
 * 期间在 main 追加提交；放行（重跑转通过）。
 * 预期：重跑进行中发布页显示「正在重跑 · 第 1 轮 · 文件 1/1」进度；放行后虽重跑转通过，但发布作废——
 * 作废规则覆盖重跑窗口（提示重新点发布、版本未发布、不提 Bug）；首轮与重跑各恰一次；工作树清理。
 * 单号：REQ-20261214-007（SPEC-07 / SPEC-08）
 */
test('SC-04 重跑进度页面可见且重跑期间 main 变更作废发布', async function testRerunProgressVisibleAndVoidsOnMainMove(t) {
  // 输入：进入发布步，首轮失败，重跑替身挂起待放行，确认发布。
  const f = await f_openPublish(t);
  f_scriptNpm(t, { status: 1, stdout: f_TAP_FIRST_FAIL });
  const rerun = f_scriptNodeRerun(t, { result: { status: 0, stdout: f_TAP_RERUN_OK } });
  rerun.hold = new Promise((resolve) => { rerun.release = resolve; });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  // 等待首个可观测点：重跑已发起（进行中），或流程已整体落定（当前实现失败即终止）。
  await f_waitRerunOrSettled(f);
  // 预期 1：失败用例重跑已发起（红灯：当前实现不发生重跑，流程直接失败落定，次数为 0）。
  assert.equal(f_calls(f_isRerun).length, 1, `首轮失败后应发起失败用例重跑（实际 ${f_calls(f_isRerun).length}）`);
  // 预期 2：进度可见——发布页显示重跑轮次与文件进度（重跑挂住期间页面轮询可稳定取到）。
  await expect(f.page.locator('#buildView'), '重跑进行中应显示「正在重跑 · 第 1 轮 · 文件 1/1」进度').toContainText('正在重跑 · 第 1 轮 · 文件 1/1');
  // 输入：重跑挂住期间 main 追加提交；放行重跑（该用例转通过）。
  f_commitOnMain(f);
  rerun.release();
  await f_waitSettled(f);
  // 预期 3：作废规则覆盖重跑窗口——重跑虽转通过，发布仍作废（不是通过、也不是普通失败提 Bug）。
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /本次发布作废/, `重跑期间 main 变更应作废发布：${text}`);
  assert.match(text, /重新点击「发布」/, `作废应提示重新点击发布：${text}`);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '作废不得置为已发布');
  // 预期 4：作废不是测试失败——不提 Bug；首轮与重跑各恰一次；隔离工作树清理。
  assert.deepEqual(f_bugs(f).map((b) => b.id), [], `作废不得提 Bug（实际 ${JSON.stringify(f_bugs(f).map((b) => b.id))}）`);
  assert.equal(f_calls(f_isTest).length, 1, `首轮全量测试应恰好执行一次：${JSON.stringify(f_calls(f_isTest).map((c) => c.args))}`);
  assert.equal(f_calls(f_isRerun).length, 1, `重跑应恰好一次（实际 ${f_calls(f_isRerun).length}）`);
  assert.equal(f.environment.fs.exists(f_worktreePath(f_calls(f_isWorktreeAdd)[0])), false, '作废后隔离工作树目录应清理');
});

/**
 * 场景：总预算（mainTestTimeoutMs）在重跑期间耗尽——挂住的重跑被整组终止，按超时口径收尾。
 * 输入：【文件】发布配置 mainTestTimeoutMs=3000；【界面】点「发布」→ 确认发布；【命令】首轮快速
 * 返回 1 条失败，重跑替身挂住不返回。
 * 预期：重跑已发起且以独立进程组启动（detached，终止才能整组结束、不留孤儿）；到点后按既有超时
 * 口径收尾——页面显示「测试超时未完成」与已提 Bug，Bug 标题写测试超时，版本保持未发布；隔离工作
 * 树清理。
 * 单号：REQ-20261214-007（SPEC-09 / SPEC-11 挂靠）
 */
test('SC-05 总预算在重跑期间耗尽按超时收尾且重跑整组终止', async function testBudgetExhaustedDuringRerunTimesOut(t) {
  // 输入：总时限 3 秒，首轮快速失败，重跑替身挂住不返回。
  const f = await f_openPublish(t, { config: { mainTestTimeoutMs: 3000 } });
  f_scriptNpm(t, { status: 1, stdout: f_TAP_FIRST_FAIL });
  f_scriptNodeRerun(t, { hang: true, result: { status: 0, stdout: f_TAP_RERUN_OK } });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 1：超时口径收尾（不是首轮失败口径——红灯：当前实现首轮失败即按失败收尾、无重跑超时）。
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /main 全量测试[\s\S]{0,60}测试超时未完成/, `总预算耗尽应按超时口径收尾：${text}`);
  assert.match(text, /已提 BUG-/, `超时应提 Bug 并显示编号：${text}`);
  // 预期 2：重跑确实发起过，且以独立进程组启动（detached——超时终止按组投递、不留孤儿进程）。
  const reruns = f_calls(f_isRerun);
  assert.ok(reruns.length >= 1, `挂住的重跑应已被发起（实际 ${reruns.length} 次）：${JSON.stringify(reruns.map((c) => c.args))}`);
  assert.equal(reruns[0].options.detached, true, `重跑子进程应以独立进程组启动（spawn detached）：${JSON.stringify(reruns[0].options)}`);
  // 预期 3：Bug 标题为测试超时口径；版本保持未发布。
  const bugs = f_bugs(f);
  assert.equal(bugs.length, 1, `超时应提 1 条 Bug（实际 ${bugs.length}）`);
  // Bug README 首行是看板统一生成的 Markdown 标题「# <编号> <标题>」。
  assert.equal(bugs[0].readme.split('\n')[0], `# ${bugs[0].id} 发布前 main 全量测试失败（v1.2.3，测试超时）`, '超时 Bug 标题应写明测试超时');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '超时不得置为已发布');
  // 预期 4：隔离工作树清理。
  assert.equal(f.environment.fs.exists(f_worktreePath(f_calls(f_isWorktreeAdd)[0])), false, '超时后隔离工作树目录应清理');
});

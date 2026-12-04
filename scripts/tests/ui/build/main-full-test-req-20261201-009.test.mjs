// 发布前 main 全量测试（REQ-20261201-009）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链内存 Git 与内存卷，npm 命令在命令边界打桩）。覆盖面：二次确认后先在 main
// 的隔离工作树安装依赖并跑全量测试、通过后置为已发布；失败时停止发布并列出失败用例、自动提 Bug；
// 同版本重跑不重复提 Bug 只追加记录；测试进行中的进度、防重复与离开再返回；测试期间 main 有新
// 提交时发布作废；项目没有 test 脚本时跳过。
// 断言保留在用例本体；helper 只做装配、操作与读取，返回独立观测事实。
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

// 环境脚本：node --test 的 TAP 输出（非 TTY 下 npm test 的真实输出形态）。
const f_TAP_PASS = [
  '> release-demo@1.2.3 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  ...Array.from({ length: 12 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`),
  '1..12',
  '# tests 12',
  '# suites 0',
  '# pass 12',
  '# fail 0',
  '# duration_ms 3400.12',
].join('\n');
const f_TAP_FAIL = (caseName, file, message) => [
  '> release-demo@1.2.3 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  'ok 1 - 用例 1',
  'ok 2 - 用例 2',
  `not ok 3 - ${caseName}`,
  '  ---',
  '  duration_ms: 12.50',
  "  type: 'test'",
  `  location: './${file}:20:3'`,
  "  failureType: 'testCodeFailure'",
  `  error: '${message}'`,
  '  ...',
  ...Array.from({ length: 9 }, (_, i) => `ok ${i + 4} - 用例 ${i + 4}`),
  '1..12',
  '# tests 12',
  '# suites 0',
  '# pass 11',
  '# fail 1',
  '# duration_ms 4100.4',
].join('\n');
const f_FAIL_CASE = 'SC-07 发布后保持未发布';
const f_FAIL_FILE = 'tests/release.test.mjs';
const f_FAIL_MESSAGE = 'Expected values to be strictly equal:';
const f_FAIL_CASE_2 = 'SC-11 失败后不提重复 Bug';
const f_FAIL_FILE_2 = 'tests/bug.test.mjs';
const f_FAIL_MESSAGE_2 = 'Missing expected rejection.';

// 装配：九份发布文档与 main 清单（可带 test 脚本）真实提交进 main，dev 指向同一提交并检出。
// REQ-20261201-009 分析修订：dev 已合入 REQ-20261201-010 的推送步骤（先推 main、dev 到 origin 才置
// 已发布），本夹具配可推送的测试远端（同 build-publish.test.mjs 口径），否则「通过后应置为已发布」
// 类断言的世界缺 origin、push 步必败。
let remote;
async function f_openPublish(t, { manifest = f_MAIN_MANIFEST, config = null } = {}) {
  const f = await i_openBuild(t, { git: false, versions: [f_VERSION], seed(fs) {
    if (config) fs.writeFileSync(i_CONFIG_FILE, JSON.stringify(config));
    for (const name of f_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    if (manifest) fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  }, async setup(env) {
    // 输入：main 提交（文档 + 清单），dev 指向同一提交并检出；git 命令边界挂可推送的测试远端
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    const addFiles = manifest ? [...f_NAMES, 'package.json'] : f_NAMES;
    assert.equal(env.git.i_run(['add', '--', ...addFiles]).status, 0, '夹具文件应实际暂存');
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

// 环境脚本：在 npm 命令边界安装依赖成功、跑 test 返回给定 TAP 输出与退出码；返回可按需改写
// 下一次 test 结果的闸门（result 属性）与手动放行的 Promise 闸门（release）。
function f_scriptNpm(t, { stdout, status }) {
  // hang：测试命令永不返回（模拟超时），hold：等待手动放行的闸门
  const script = { result: { status, stdout, stderr: '' }, hold: null, hang: false, release: () => {} };
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(async call => {
    const [action, name] = call.argv;
    if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
    if (action === 'test' || (action === 'run' && name === 'test')) {
      if (script.hang) await new Promise(() => {});
      if (script.hold) await script.hold;
      return script.result;
    }
    return undefined;
  });
  script.gate = () => { script.hold = new Promise(resolve => { script.release = resolve; }); };
  return script;
}

// 读取：命令账本里的 git worktree 与 npm 调用（按发生顺序），用于独立核对副作用与先后关系。
function f_calls(pattern) {
  return liteChildProcess.t_calls().filter(call => pattern(call));
}
const f_isWorktreeAdd = call => call.command === 'git' && call.args.includes('worktree') && call.args.includes('add');
const f_isWorktreeRemove = call => call.command === 'git' && call.args.includes('worktree') && call.args.includes('remove');
const f_isInstall = call => call.command === 'npm' && ['install', 'ci'].includes(call.args[0]);
const f_isTest = call => call.command === 'npm' && (call.args[0] === 'test' || (call.args[0] === 'run' && call.args[1] === 'test'));
// worktree add 的目标目录：add 之后第一个不以 - 开头的参数。
const f_worktreePath = call => call.args[call.args.indexOf('add') + 1];

// 读取：自动提的 Bug（状态文件 + README 正文）。
function f_bugs(f) {
  const dir = `${i_BOARD_ROOT}/runtime/status`;
  return f.environment.fs.listDir(dir).filter(name => name.startsWith('BUG-') && name.endsWith('.json')).map(name => {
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
    const responded = f.environment.http.requests.some(r => r.method === 'POST' && r.path.endsWith('/start') && r.serverResponse);
    if (!responded) return false;
    const button = f.page.locator('[data-rel-publish]');
    return (await button.innerText()) === '已发布' || !(await button.isDisabled());
  }, { timeout: 20000, message: '发布流程应落定' }).toBe(true);
}

// 等待就绪信号：发布启动请求已发出且发布主按钮进入「发布中…」禁用态（流程进行中）。
async function f_waitInFlight(f) {
  await expect.poll(async () => {
    const sent = f.environment.http.requests.some(r => r.method === 'POST' && r.path.endsWith('/start'));
    const button = f.page.locator('[data-rel-publish]');
    return sent && (await button.isDisabled()) && /发布中/.test(await button.innerText());
  }, { timeout: 20000, message: '发布流程应进入进行中' }).toBe(true);
}

// 等待就绪信号：全量测试命令已发出，或发布启动请求已回包（未实现时走后者）。
async function f_waitTestCommand(f) {
  await expect.poll(async () => f_calls(f_isTest).length > 0
    || f.environment.http.requests.some(r => r.method === 'POST' && r.path.endsWith('/start') && r.serverResponse), { timeout: 20000, message: '应发出全量测试命令或结束发布流程' }).toBe(true);
}

// 操作：在 main 上追加一个提交（模拟他人在测试期间向 main 合入），完成后切回 dev。
function f_commitOnMain(f) {
  const git = f.environment.git;
  assert.equal(git.i_run(['switch', 'main']).status, 0, '夹具应能切到 main 追加提交');
  f.environment.fs.writeTextFile(`${i_PROJECT_ROOT}/late.txt`, '测试期间合入 main 的提交\n');
  assert.equal(git.i_run(['add', '--', 'late.txt']).status, 0, 'main 追加提交应暂存');
  assert.equal(git.i_run(['commit', '-m', 'fix: 测试期间合入 main']).status, 0, 'main 追加提交应创建');
  assert.equal(git.i_run(['switch', 'dev']).status, 0, '追加后应切回 dev');
}

/**
 * 场景：项目 main 配置了 test 脚本，用户在二次确认弹窗点「确认发布」。
 * 输入：【文件】main 清单带 scripts.test；【界面】点「发布」→ 检查通过 → 点「确认发布」。npm test 返回 12 个用例全过。
 * 预期：确认前不跑测试；确认后先建 main 隔离工作树、安装依赖、跑 test、清理，再置为已发布；不切分支、不提 Bug。
 * 单号：REQ-20261201-009
 */
test('SC-01 确认发布后先在 main 隔离工作树跑全量测试，通过才发布', async function testMainFullTestPassesThenPublishes(t) {
  // 输入：main 带 test 脚本的已合并版本，进入发布步。
  const f = await f_openPublish(t);
  const npm = f_scriptNpm(t, { status: 0, stdout: f_TAP_PASS });
  // 预期 1：进入发布步不跑测试（不建工作树、不跑 npm test）。
  assert.equal(f_calls(f_isWorktreeAdd).length, 0, '进入发布步不得建隔离工作树');
  assert.equal(f_calls(f_isTest).length, 0, '进入发布步不得跑全量测试');
  await f_toConfirm(f);
  // 预期 2：检查通过、停在二次确认时仍未跑测试。
  assert.equal(f_calls(f_isTest).length, 0, '二次确认前不得跑全量测试');
  assert.equal(f_calls(f_isWorktreeAdd).length, 0, '二次确认前不得建隔离工作树');
  // 输入：确认发布。
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 3：发布成功，版本落盘已发布。
  await expect(f.page.locator('[data-rel-publish]'), '测试通过后应置为已发布').toHaveText('已发布');
  assert.ok(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, '测试通过后版本应落盘已发布');
  // 预期 4：先后关系——建工作树 → 安装依赖 → 跑 test → 清理，各自恰好一次。
  const sequence = liteChildProcess.t_calls().map(call => [f_isWorktreeAdd, f_isInstall, f_isTest, f_isWorktreeRemove].findIndex(is => is(call))).filter(i => i >= 0);
  assert.deepEqual(sequence, [0, 1, 2, 3], `应按 建工作树→安装→测试→清理 各一次执行（实际顺序编号：${sequence.join(',')}）`);
  // 预期 5：工作树检出的是 main；安装与测试都在该工作树目录里执行；清理后目录不残留。
  const add = f_calls(f_isWorktreeAdd)[0];
  const mainSha = f.environment.git.i_run(['rev-parse', 'refs/heads/main']).stdout.trim();
  assert.ok(add.args.includes('main') || add.args.includes(mainSha), `隔离工作树应检出 main（实际参数：${add.args.join(' ')}）`);
  const wtPath = f_worktreePath(add);
  assert.ok(!wtPath.startsWith(i_PROJECT_ROOT), `隔离工作树不应建在项目工作区内：${wtPath}`);
  for (const call of [f_calls(f_isInstall)[0], f_calls(f_isTest)[0]]) assert.equal(call.options.cwd, wtPath, `${call.args[0]} 应在隔离工作树内执行`);
  assert.equal(f.environment.fs.exists(wtPath), false, '测试结束后隔离工作树目录应清理');
  // 预期 6：用户工作区不被切换（仍在 dev），不产生自动 Bug。
  assert.equal(f.environment.git.i_run(['branch', '--show-current']).stdout.trim(), 'dev', '发布过程不得切换用户当前分支');
  assert.deepEqual(f_bugs(f).map(b => b.id), [], '测试通过不得提 Bug');
  // 预期 7：结果行显示通过、用例数与耗时（不足 1 分钟按整秒向上取整）。
  const row = await f.page.locator('#buildView').innerText();
  assert.match(row, /main 全量测试[\s\S]{0,40}通过/, `应显示 main 全量测试通过：${row}`);
  assert.match(row, /12 个用例/, `应显示用例数：${row}`);
  assert.match(row, /耗时 4s/, `3400ms 应显示为耗时 4s：${row}`);
});

/**
 * 场景：main 全量测试有 1 个用例失败。
 * 输入：【界面】点「发布」→ 确认发布。npm test 退出码 1，输出 1 条 not ok（含用例名、文件位置、错误信息）。
 * 预期：发布停止、版本保持未发布；列出失败用例名 / 文件 / 原因；自动提 1 条待接受的 Bug，标题含版本号与用例数，正文含失败清单。
 * 单号：REQ-20261201-009
 */
test('SC-02 main 全量测试失败时停止发布、列出失败用例并自动提 Bug', async function testMainFullTestFailureStopsPublishAndFilesBug(t) {
  // 输入：进入发布步，npm test 返回失败输出。
  const f = await f_openPublish(t);
  f_scriptNpm(t, { status: 1, stdout: f_TAP_FAIL(f_FAIL_CASE, f_FAIL_FILE, f_FAIL_MESSAGE) });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 1：结果行显示失败与已提 Bug，版本保持未发布。
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /main 全量测试[\s\S]{0,40}失败/, `应显示 main 全量测试失败：${text}`);
  assert.match(text, /1 个用例/, `应显示失败用例数：${text}`);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '测试失败不得置为已发布');
  await expect(f.page.locator('[data-rel-publish]'), '失败后不应显示已发布').not.toHaveText('已发布');
  // 预期 2：失败详情可见——用例名、所在文件、错误原因。
  const detail = await f.page.locator('#buildView').innerText();
  assert.ok(detail.includes(f_FAIL_CASE), `应列出失败用例名：${detail}`);
  assert.ok(detail.includes(f_FAIL_FILE), `应列出失败用例所在文件：${detail}`);
  assert.ok(detail.includes(f_FAIL_MESSAGE), `应列出失败原因：${detail}`);
  // 预期 3：自动提 1 条 Bug——待接受、标题含版本号与用例数、正文含失败清单与版本。
  const bugs = f_bugs(f);
  assert.equal(bugs.length, 1, `应恰好提 1 条 Bug（实际 ${bugs.length}）`);
  assert.equal(bugs[0].state.status, 'submitted', '自动 Bug 应为待接受状态');
  // Bug README 首行是看板统一生成的 Markdown 标题「# <编号> <标题>」（core.mjs f_bugReadme），标题文字按规格核对。
  assert.equal(bugs[0].readme.split('\n')[0], `# ${bugs[0].id} 发布前 main 全量测试失败（v1.2.3，1 个用例）`, 'Bug README 首行应写明版本号与失败用例数');
  for (const part of ['v1.2.3', f_FAIL_CASE, f_FAIL_FILE, f_FAIL_MESSAGE]) assert.ok(bugs[0].readme.includes(part), `Bug 正文应包含 ${part}：${bugs[0].readme}`);
  // 预期 4：失败同样清理隔离工作树。
  const wtPath = f_worktreePath(f_calls(f_isWorktreeAdd)[0]);
  assert.equal(f.environment.fs.exists(wtPath), false, '失败后隔离工作树目录也应清理');
});

/**
 * 场景：同一版本重跑两次仍失败，第二次换了失败用例。
 * 输入：【界面】失败后点「重试」→ 确认发布（同样的失败）；再「重试」→ 确认发布（另一条用例失败）。
 * 预期：Bug 始终只有 1 条；每次失败的用例都追加在同一 Bug 正文里；版本保持未发布。
 * 单号：REQ-20261201-009
 */
test('SC-03 同版本重跑仍失败不重复提 Bug 只追加记录', async function testRerunFailuresAppendToSameBug(t) {
  // 输入：第一次失败。
  const f = await f_openPublish(t);
  const npm = f_scriptNpm(t, { status: 1, stdout: f_TAP_FAIL(f_FAIL_CASE, f_FAIL_FILE, f_FAIL_MESSAGE) });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 1：第一次失败——版本保持未发布并提 1 条 Bug。
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '第一次测试失败不得置为已发布');
  const firstBug = f_bugs(f);
  assert.equal(firstBug.length, 1, '第一次失败应提 1 条 Bug');
  // 输入：重跑（同样的失败）。
  await f.page.locator('[data-rel-retry-publish]').click();
  await expect(f.page.locator('#bldRelGo'), '重跑应重新走检查并停在二次确认').toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 2：同样的失败不新建 Bug，原 Bug 正文追加一条失败记录。
  let bugs = f_bugs(f);
  assert.equal(bugs.length, 1, `同样的失败不得重复提 Bug（实际 ${bugs.length}）`);
  assert.equal(bugs[0].id, firstBug[0].id, '追加应落在原 Bug 上');
  assert.equal(bugs[0].readme.split('## 追加失败记录').length - 1, 1, '原 Bug 正文应追加 1 条失败记录');
  // 输入：再重跑（换一条用例失败）。
  npm.result = { status: 1, stdout: f_TAP_FAIL(f_FAIL_CASE_2, f_FAIL_FILE_2, f_FAIL_MESSAGE_2), stderr: '' };
  await f.page.locator('[data-rel-retry-publish]').click();
  await expect(f.page.locator('#bldRelGo'), '再次重跑应重新走检查并停在二次确认').toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  // 预期 3：仍是 1 条 Bug，两次失败都在正文里；版本保持未发布。
  bugs = f_bugs(f);
  assert.equal(bugs.length, 1, `新失败也不得新建 Bug（实际 ${bugs.length}）`);
  assert.ok(bugs[0].readme.includes(f_FAIL_CASE) && bugs[0].readme.includes(f_FAIL_CASE_2), '两条失败用例都应在同一 Bug 正文里');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '重跑失败后版本保持未发布');
});

/**
 * 场景：全量测试耗时较长（命令闸门挂起），用户观察进度、尝试重复触发并离开再返回。
 * 输入：【界面】确认发布；测试命令挂起；切到「选择条目与提交」步再回「发布」步；放行（测试通过）。
 * 预期：期间显示「正在测试 · 已用」，发布按钮禁用显示「发布中…」；离开再返回仍显示进行中；放行后显示已发布，全程只跑一次测试。
 * 单号：REQ-20261201-009
 */
test('SC-04 测试进行中显示进度、禁止重复触发且离开再返回可见', async function testTestingProgressAndNoDuplicate(t) {
  // 输入：进入发布步，测试命令挂起。
  const f = await f_openPublish(t);
  const npm = f_scriptNpm(t, { status: 0, stdout: f_TAP_PASS });
  npm.gate();
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitInFlight(f);
  await f_waitTestCommand(f);
  assert.equal(f_calls(f_isTest).length, 1, '确认发布后应发出全量测试命令');
  // 预期 1：显示正在测试与已用时间，发布按钮禁用。
  const during = await f.page.locator('#buildView').innerText();
  assert.match(during, /已用 \d+s/, `应显示已用时间：${during}`);
  await expect(f.page.locator('[data-rel-publish]'), '测试期间发布按钮应禁用').toBeDisabled();
  await expect(f.page.locator('[data-rel-publish]'), '测试期间按钮显示发布中').toHaveText(/发布中/);
  // 输入：离开发布步再返回。
  await f.page.locator('[data-step="plan"]').click();
  await f.page.locator('[data-step="release"]').click();
  // 预期 2：返回后仍显示正在测试，且不可再次触发。
  await expect(f.page.locator('#buildView'), '返回发布步仍应看到进行中').toContainText('正在测试');
  await expect(f.page.locator('[data-rel-publish]'), '返回后发布按钮仍应禁用').toBeDisabled();
  // 输入：放行测试命令。
  npm.release();
  await f_waitSettled(f);
  // 预期 3：放行后置为已发布，全程只跑一次测试、只建一次工作树。
  await expect(f.page.locator('[data-rel-publish]'), '放行后应置为已发布').toHaveText('已发布');
  assert.equal(f_calls(f_isTest).length, 1, '全程只应跑一次全量测试');
  assert.equal(f_calls(f_isWorktreeAdd).length, 1, '全程只应建一次隔离工作树');
  assert.ok(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, '放行后版本应落盘已发布');
});

/**
 * 场景：全量测试进行中 main 新增了提交，随后测试通过。
 * 输入：【界面】确认发布；【Git】测试命令挂起期间在 main 追加提交；放行（测试通过）。
 * 预期：本次发布作废、提示重新点「发布」，版本保持未发布，不提 Bug，隔离工作树已清理。
 * 单号：REQ-20261201-009
 */
test('SC-05 测试期间 main 有新提交时发布作废', async function testPublishVoidsWhenMainMovesDuringTest(t) {
  // 输入：进入发布步，测试命令挂起。
  const f = await f_openPublish(t);
  const npm = f_scriptNpm(t, { status: 0, stdout: f_TAP_PASS });
  npm.gate();
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitInFlight(f);
  await f_waitTestCommand(f);
  assert.equal(f_calls(f_isTest).length, 1, '确认发布后应发出全量测试命令');
  // 输入：main 追加提交后放行。
  f_commitOnMain(f);
  npm.release();
  await f_waitSettled(f);
  // 预期 1：提示本次发布作废并要求重新点发布。
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /本次发布作废/, `应提示发布作废：${text}`);
  assert.match(text, /重新点击「发布」/, `应提示重新点击发布：${text}`);
  // 预期 2：版本保持未发布，不提 Bug，工作树已清理。
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, 'main 变化后不得置为已发布');
  await expect(f.page.locator('[data-rel-publish]'), '作废后不应显示已发布').not.toHaveText('已发布');
  assert.deepEqual(f_bugs(f).map(b => b.id), [], 'main 变化不是测试失败，不得提 Bug');
  assert.equal(f.environment.fs.exists(f_worktreePath(f_calls(f_isWorktreeAdd)[0])), false, '作废后隔离工作树目录应清理');
});

/**
 * 场景：项目 main 有 package.json 但没有 test 脚本，用户确认发布。
 * 输入：【文件】main 清单无 scripts.test；【界面】点「发布」→ 确认发布。
 * 预期：不建工作树、不跑命令；结果行注明未配置 test 脚本；直接置为已发布。
 * 单号：REQ-20261201-009
 */
test('SC-06 没有 test 脚本的项目跳过全量测试并注明', async function testSkipsWhenNoTestScript(t) {
  // 输入：清单无 test 脚本的已合并版本，进入发布步并确认。
  const f = await f_openPublish(t, { manifest: { name: 'release-demo', version: '1.2.3', private: true } });
  f_scriptNpm(t, { status: 1, stdout: '不应执行', stderr: '' });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 1：直接置为已发布。
  await expect(f.page.locator('[data-rel-publish]'), '无 test 脚本应直接发布').toHaveText('已发布');
  assert.ok(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, '无 test 脚本应直接置为已发布');
  // 预期 2：不建工作树、不跑 npm；结果行注明原因。
  assert.equal(f_calls(f_isWorktreeAdd).length, 0, '无 test 脚本不得建隔离工作树');
  assert.equal(f_calls(call => call.command === 'npm' && ['install', 'ci'].includes(call.args[0])).length, 0, '无 test 脚本不得安装依赖');
  assert.equal(f_calls(f_isTest).length, 0, '无 test 脚本不得跑测试');
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /main 全量测试[\s\S]{0,60}项目未配置 test 脚本，未做全量测试/, `应注明未做全量测试：${text}`);
});

/**
 * 场景：项目没有 package.json（非 Node 项目），用户确认发布。
 * 输入：【文件】main 只有发布文档；【界面】点「发布」→ 确认发布。
 * 预期：与无 test 脚本相同——跳过并注明，直接置为已发布。
 * 单号：REQ-20261201-009
 */
test('SC-07 没有 package.json 的项目跳过全量测试并注明', async function testSkipsWhenNoPackageJson(t) {
  // 输入：无清单的已合并版本，进入发布步并确认。
  const f = await f_openPublish(t, { manifest: null });
  f_scriptNpm(t, { status: 1, stdout: '不应执行', stderr: '' });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 1：直接置为已发布。
  await expect(f.page.locator('[data-rel-publish]'), '无 package.json 应直接发布').toHaveText('已发布');
  // 预期 2：不建工作树、不跑命令；结果行注明原因。
  assert.equal(f_calls(f_isWorktreeAdd).length, 0, '无 package.json 不得建隔离工作树');
  assert.equal(f_calls(call => call.command === 'npm').length, 0, '无 package.json 不得跑 npm');
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /main 全量测试[\s\S]{0,60}项目未配置 test 脚本，未做全量测试/, `应注明未做全量测试：${text}`);
});

/**
 * 场景：发布配置把全量测试时限设得很小（80 毫秒），测试命令一直不返回。
 * 输入：【文件】main 带 test 脚本，发布配置 mainTestTimeoutMs=80；【界面】点「发布」→ 确认发布。npm test 挂起不返回。
 * 预期：按失败处理——页面显示「测试超时未完成」与已提 Bug，版本保持未发布；Bug 标题含「测试超时」、正文含「测试超时未完成」；隔离目录已清理。
 * 单号：REQ-20261201-009
 */
test('SC-08 测试超过时限按失败处理并在 Bug 里注明超时', async function testTimeoutTreatedAsFailureWithBug(t) {
  // 输入：时限 80ms，测试命令挂起不返回，确认发布。
  const f = await f_openPublish(t, { config: { mainTestTimeoutMs: 80 } });
  const npm = f_scriptNpm(t, { status: 0, stdout: f_TAP_PASS });
  npm.hang = true;
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitInFlight(f);
  await f_waitTestCommand(f);
  assert.equal(f_calls(f_isTest).length, 1, '确认发布后应发出全量测试命令');
  await f_waitSettled(f);
  // 预期 1：页面显示超时与已提 Bug，版本保持未发布。
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /main 全量测试[\s\S]{0,40}测试超时未完成/, `应显示测试超时未完成：${text}`);
  assert.match(text, /已提 BUG-/, `超时也应提 Bug 并显示编号：${text}`);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '超时不得置为已发布');
  // 预期 2：Bug 标题写测试超时，正文注明测试超时未完成。
  const bugs = f_bugs(f);
  assert.equal(bugs.length, 1, `超时应提 1 条 Bug（实际 ${bugs.length}）`);
  // Bug README 首行是看板统一生成的 Markdown 标题「# <编号> <标题>」（core.mjs f_bugReadme），标题文字按规格核对。
  assert.equal(bugs[0].readme.split('\n')[0], `# ${bugs[0].id} 发布前 main 全量测试失败（v1.2.3，测试超时）`, '超时 Bug README 首行应写明测试超时');
  assert.ok(bugs[0].readme.includes('测试超时未完成'), `超时 Bug 正文应注明测试超时未完成：${bugs[0].readme}`);
  // 预期 3：隔离工作树已清理。
  assert.equal(f.environment.fs.exists(f_worktreePath(f_calls(f_isWorktreeAdd)[0])), false, '超时后隔离工作树目录应清理');
});

/**
 * 场景：全量测试进行中，绕过禁用的弹窗按钮、按页面同一形态直接向服务端再次发起发布启动。
 * 输入：【界面】确认发布；测试命令挂起；用页面的 start 请求路径与请求体原样重发一次。
 * 预期：服务端拒绝（非 2xx，错误说明已有发布进行中）；放行后正常发布成功，全程只跑一次测试、只建一个隔离工作树。
 * 单号：REQ-20261201-009
 */
test('SC-09 服务端拒绝同一版本测试进行中的再次发布启动', async function testServerRejectsSecondStartWhileTesting(t) {
  // 输入：进入发布步，测试命令挂起，确认发布后等待测试命令发出。
  const f = await f_openPublish(t);
  const npm = f_scriptNpm(t, { status: 0, stdout: f_TAP_PASS });
  npm.gate();
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitInFlight(f);
  await f_waitTestCommand(f);
  assert.equal(f_calls(f_isTest).length, 1, '确认发布后应发出全量测试命令');
  // 输入：取页面首次 start 请求的路径与请求体，原样重发一次（服务端层面的重复启动；测试挂起期间首次请求尚未回包，只要求已发出）。
  const first = f.environment.http.requests.find(r => r.method === 'POST' && r.path.endsWith('/start'));
  assert.ok(first, '首次发布启动请求应已发出并有回包');
  const project = new URL(f.page.url()).searchParams.get('project');
  const replay = await f.page.evaluate(async ([path, body, proj]) => {
    const res = await fetch(`${path}?project=${encodeURIComponent(proj)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    let data = {};
    try { data = await res.json(); } catch { data = { error: '' }; } // 非 JSON 回包按空错误信息处理，仍以状态码判断拒绝
    return { ok: res.ok, status: res.status, error: data.error || '' };
  }, [first.path, first.body, project]);
  // 预期 1：服务端拒绝并说明原因。
  assert.equal(replay.ok, false, `测试进行中的再次发布启动应被服务端拒绝（实际 ${replay.status}）：${replay.error}`);
  assert.match(replay.error, /发布/, `拒绝原因应说明已有发布进行中：${replay.error}`);
  // 输入：放行测试命令。
  npm.release();
  await f_waitSettled(f);
  // 预期 2：原发布流程不受重复启动影响——放行后置为已发布，全程只跑一次测试、只建一个隔离工作树。
  await expect(f.page.locator('[data-rel-publish]'), '放行后应置为已发布').toHaveText('已发布');
  assert.equal(f_calls(f_isTest).length, 1, '重复启动不得产生第二次全量测试');
  assert.equal(f_calls(f_isWorktreeAdd).length, 1, '重复启动不得建第二个隔离工作树');
});

/**
 * 场景：main 隔离目录里安装依赖失败（npm install 退出码非 0），全量测试尚未执行。
 * 输入：【文件】main 带 test 脚本；npm install 返回退出码 1 与错误输出。
 * 预期：发布停止、版本保持未发布；不执行全量测试命令、不误报测试用例失败、不提测试失败 Bug；隔离工作树照样清理。
 * 单号：REQ-20261201-009
 */
test('SC-10 安装依赖失败时发布停止且不误报测试结果', async function testInstallFailureStopsPublish(t) {
  // 输入：进入发布步，npm install 失败（安装与测试在命令边界分别打桩：install 退出码 1，test 不应被调用）。
  const f = await f_openPublish(t);
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(async call => {
    const [action] = call.argv;
    if (action === 'install' || action === 'ci') return { status: 1, stdout: '', stderr: 'npm error code ERESOLVE\nnpm error Unable to resolve dependency tree\n' };
    if (action === 'test') return { status: 0, stdout: f_TAP_PASS, stderr: '' };
    return undefined;
  });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 1：发布停止，版本保持未发布，页面显示失败原因（安装依赖失败）。
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '安装依赖失败不得置为已发布');
  await expect(f.page.locator('[data-rel-publish]'), '安装失败后不应显示已发布').not.toHaveText('已发布');
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /安装依赖失败/, `页面应显示安装依赖失败原因：${text}`);
  // 预期 2：不执行全量测试命令，隔离工作树建了并已清理。
  assert.equal(f_calls(f_isTest).length, 0, '安装依赖失败后不得执行全量测试');
  assert.equal(f_calls(f_isWorktreeAdd).length, 1, '安装依赖前应先建隔离工作树');
  assert.equal(f.environment.fs.exists(f_worktreePath(f_calls(f_isWorktreeAdd)[0])), false, '安装失败后隔离工作树目录应清理');
  // 预期 3：安装失败不是测试失败，不得自动提测试失败 Bug。
  assert.deepEqual(f_bugs(f).map(b => b.id), [], '安装依赖失败不得自动提测试失败 Bug');
});

/**
 * 场景：同一版本先因超时提了 Bug，处理后点「重试」重跑，这次全量测试通过。
 * 输入：【文件】发布配置 mainTestTimeoutMs=80；第一次 npm test 挂起超时提 Bug；第二次放行返回全过 TAP。
 * 预期：重跑走完整流程（不跳过确认），发布成功置为已发布；原超时 Bug 仍是 1 条且保持待接受，不被删除也不新建。
 * 单号：REQ-20261201-009
 */
test('SC-11 超时提 Bug 后重跑通过则发布成功且原 Bug 保留', async function testRerunAfterTimeoutSucceedsKeepsBug(t) {
  // 输入：时限 80ms，第一次测试命令挂起导致超时。
  const f = await f_openPublish(t, { config: { mainTestTimeoutMs: 80 } });
  const npm = f_scriptNpm(t, { status: 0, stdout: f_TAP_PASS });
  npm.hang = true;
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitInFlight(f);
  await f_waitTestCommand(f);
  await f_waitSettled(f);
  // 预期 1：第一次超时——未发布且已提 1 条超时 Bug。
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '超时后版本应保持未发布');
  assert.equal(f_bugs(f).length, 1, '超时应提 1 条 Bug');
  // 输入：重跑（这次测试通过）。
  npm.hang = false;
  await f.page.locator('[data-rel-retry-publish]').click();
  await expect(f.page.locator('#bldRelGo'), '重跑应重新走检查并停在二次确认').toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 2：发布成功置为已发布。
  await expect(f.page.locator('[data-rel-publish]'), '重跑通过后应置为已发布').toHaveText('已发布');
  assert.ok(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, '重跑通过后版本应落盘已发布');
  // 预期 3：原超时 Bug 保留为 1 条待接受，不删除、不新建。
  const bugs = f_bugs(f);
  assert.equal(bugs.length, 1, `重跑通过不得新建 Bug 也不得删除原 Bug（实际 ${bugs.length}）`);
  assert.equal(bugs[0].state.status, 'submitted', '原超时 Bug 应保持待接受状态');
  // 预期 4：隔离工作树已清理。
  assert.equal(f.environment.fs.exists(f_worktreePath(f_calls(f_isWorktreeAdd)[0])), false, '重跑结束后隔离工作树目录应清理');
});

/**
 * 场景：同一版本先因测试失败提了 Bug，重跑这次没有拿到用例结果就超时。
 * 输入：【文件】发布配置 mainTestTimeoutMs=80；第一次 npm test 快速返回失败 TAP 提 Bug；重跑时 npm test 挂起超时。
 * 预期：不新建 Bug，超时作为新的失败记录追加到原 Bug 正文（含「测试超时未完成」）；版本保持未发布；页面显示「测试超时未完成」与已提 Bug。
 * 单号：REQ-20261201-009
 */
test('SC-12 失败提 Bug 后重跑超时追加到同一 Bug', async function testTimeoutAfterFailureAppendsToSameBug(t) {
  // 输入：时限 80ms，第一次测试快速返回 1 条失败。
  const f = await f_openPublish(t, { config: { mainTestTimeoutMs: 80 } });
  const npm = f_scriptNpm(t, { status: 1, stdout: f_TAP_FAIL(f_FAIL_CASE, f_FAIL_FILE, f_FAIL_MESSAGE) });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 1：第一次失败提 1 条 Bug，标题为用例数口径。
  const firstBug = f_bugs(f);
  assert.equal(firstBug.length, 1, '第一次失败应提 1 条 Bug');
  assert.equal(firstBug[0].readme.split('\n')[0], `# ${firstBug[0].id} 发布前 main 全量测试失败（v1.2.3，1 个用例）`, '失败 Bug 标题应为用例数口径');
  // 输入：重跑，这次测试命令挂起直到超时。
  npm.hang = true;
  await f.page.locator('[data-rel-retry-publish]').click();
  await expect(f.page.locator('#bldRelGo'), '重跑应重新走检查并停在二次确认').toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 2：仍是 1 条 Bug，超时作为追加记录落在原 Bug 正文并注明测试超时未完成。
  const bugs = f_bugs(f);
  assert.equal(bugs.length, 1, `超时不得新建 Bug（实际 ${bugs.length}）`);
  assert.equal(bugs[0].id, firstBug[0].id, '追加应落在原 Bug 上');
  assert.equal(bugs[0].readme.split('## 追加失败记录').length - 1, 1, '原 Bug 正文应追加 1 条失败记录');
  assert.ok(bugs[0].readme.includes('测试超时未完成'), `追加记录应注明测试超时未完成：${bugs[0].readme}`);
  // 预期 3：版本保持未发布；页面显示「测试超时未完成」与已提 Bug 编号。
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '超时后版本应保持未发布');
  const text = await f.page.locator('#buildView').innerText();
  assert.match(text, /main 全量测试[\s\S]{0,40}测试超时未完成/, `应显示测试超时未完成：${text}`);
  assert.match(text, /已提 BUG-/, `超时追加也应显示已提 Bug 编号：${text}`);
  // 预期 4：隔离工作树已清理。
  assert.equal(f.environment.fs.exists(f_worktreePath(f_calls(f_isWorktreeAdd)[0])), false, '超时追加后隔离工作树目录应清理');
});

/**
 * 场景：全量测试失败后，结果面板的「main 全量测试」失败详情默认展开，可收起再展开。
 * 输入：【界面】npm test 返回 1 条 not ok，确认发布走完失败流程；点「收起失败详情」再点「查看失败详情」。
 * 预期：默认展开（能看到用例所在文件）；收起后文件分组明细不可见、按钮变为「查看失败详情」；再点一次明细恢复可见。
 * 单号：REQ-20261201-009
 */
test('SC-13 失败详情默认展开且可收起再展开', async function testFailureDetailToggleCollapse(t) {
  // 输入：进入发布步，npm test 返回 1 条失败。
  const f = await f_openPublish(t);
  f_scriptNpm(t, { status: 1, stdout: f_TAP_FAIL(f_FAIL_CASE, f_FAIL_FILE, f_FAIL_MESSAGE) });
  await f_toConfirm(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f);
  // 预期 1：默认展开——能看到失败用例所在文件，按钮为「收起失败详情」。
  const toggle = f.page.locator('[data-rel-mt-toggle]');
  await expect(toggle, '失败行应提供详情收起按钮').toHaveText('收起失败详情');
  await expect(f.page.locator('#buildView'), '默认应展开失败详情').toContainText(f_FAIL_FILE);
  // 输入：点「收起失败详情」。
  await toggle.click();
  // 预期 2：收起后明细不可见，按钮变为「查看失败详情」；失败行本身仍在。
  await expect(toggle, '收起后按钮应变为查看失败详情').toHaveText('查看失败详情');
  const collapsed = await f.page.locator('#buildView').innerText();
  assert.ok(!collapsed.includes(f_FAIL_FILE), `收起后不应显示失败文件分组明细：${collapsed}`);
  assert.match(collapsed, /main 全量测试[\s\S]{0,40}失败/, `收起后失败行本身应保留：${collapsed}`);
  // 输入：再点「查看失败详情」。
  await toggle.click();
  // 预期 3：明细恢复可见。
  await expect(toggle, '再展开后按钮应回到收起失败详情').toHaveText('收起失败详情');
  await expect(f.page.locator('#buildView'), '再展开后明细应恢复可见').toContainText(f_FAIL_FILE);
});

// 开发阶段新增用例的登记要求、上报与批量回执的用例登记检查、再次分析的核验口径与只读试运行：
// 经 Agent CLI 驱动完整 atb 逻辑，环境数据仅落 lite 内存卷；外部 Node 测试运行器与 ESLint 命令在命令边界承接。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { Linter } from 'eslint';
import { createConfig } from '../../../../eslint.config.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-case-registration-')));
const f_ROOT = path.join(f_TEMP, 'project');
// Node 的真实依赖解析同时服务内存项目和与其同级的条目工作区。
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
after(() => { fs.t_unmock(); fs.rmSync(f_TEMP, { recursive: true, force: true }); });
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261008-001';
const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_LOCK = `${f_BOARD}/runtime/.locks/${f_ID}.lock`;
const f_BASELINE = `${f_BOARD}/runtime/dispatch/baseline/items/${f_ID}.json`;
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_FILE = 'scripts/tests/bin/tasks/sample.test.mjs';
const f_EXTRA_FILE = 'scripts/tests/bin/tasks/extra.test.mjs';
const f_OTHER_FILE = 'scripts/tests/bin/tasks/extra-req-20261008-099.test.mjs';
const f_ITEM_FILE = 'scripts/tests/bin/tasks/sample-req-20261008-001.test.mjs';

// 样本测试文件的导入区：每个样本用例经真实 CLI 帮助命令取得退出码后断言。
const f_SAMPLE_HEAD = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
`;
// 样本用例目录：title 为用例名，name 为回调方法名。帮助命令实际退出码为 0，期望 1 的用例是红灯输入。
const f_ANALYSIS_CASE = { title: '分析登记用例', name: 'testAnalysisCase', scene: '分析阶段登记的新行为，功能未实现时为红灯' };
const f_DEV_CASE = { title: '开发新增用例', name: 'testDevAddedCase', scene: '开发阶段补充的边界验收，写出时即通过' };
const f_DEV_CASE_FIRST = { title: '开发新增用例甲', name: 'testDevAddedCaseFirst', scene: '开发阶段补充的第一个边界验收' };
const f_DEV_CASE_SECOND = { title: '开发新增用例乙', name: 'testDevAddedCaseSecond', scene: '开发阶段补充的第二个边界验收' };
const f_NEW_FILE_CASE = { title: '新文件用例', name: 'testNewFileCase', scene: '开发期间新建测试文件里的验收用例' };
const f_IMPLEMENTED_CASE = { title: '已实现用例', name: 'testImplementedCase', scene: '上一轮登记、功能已实现的用例', expected: 0 };
const f_REREFINE_CASE = { title: '再次分析新增用例', name: 'testRerefineNewCase', scene: '条目再次进入分析阶段后补充的新行为' };
const f_PLAIN_TEXT_CASE = { title: '文字登记用例', name: 'testPlainTextCase', scene: '存量条目里用引用块登记的用例' };
const f_LEGACY_CASE = { title: '存量未登记用例', name: 'testLegacyUnregisteredCase', scene: '存量条目里只用文字记了文件和方法的用例' };
// 条目说明样本：三段式正文，不含界面内容。
const f_README = '# 开发用例登记\n\n## 背景\nAI 开发按条目实施，检视人在测试用例页签查看和运行用例。\n\n## 痛点\n开发新增的用例没有登记，页签里看不到也跑不了。\n\n## 规格\n开发新增的用例必须登记；上报时检查登记情况。\n';
const f_PLANNED_HISTORY = [{ from: 'accepted', to: 'planned', at: '2026-11-25T01:00:00Z', by: 'human' }];
const f_LEGACY_HISTORY = [{ from: 'planned', to: 'in-progress', at: '2026-11-20T01:00:00Z', by: 'legacy-dev' }];

// 私有：样本用例正文——回调具名，经真实 CLI 帮助命令取得退出码后断言；expected 为断言期望的退出码。
function f_sampleCase({ title, name, scene, expected = 1 }) {
  return `/** 场景：${scene} */
test('${title}', async function ${name}(t) {
  child.t_mock();
  t_install();
  t.after(() => child.t_unmock());
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, ${expected}, '样本断言：帮助命令的退出码应等于用例期望');
});
`;
}

// 私有：外部 Node 测试运行器的输出是环境输入——按名称模式逐个给出样本用例的结果。两个消费方：
// 完善回执的红灯核验（异步 spawn，options 无 timeout）按用例文档口径回答——期望退出码为 1 的用例
// 报断言失败（红灯输入），其余通过；收口合回验证（spawnSync，options 带 timeout）在开发完成阶段
// 重跑条目已登记的用例，此时样本用例应已实现为绿灯，全部回答通过。
function f_runnerOutput(argv, options = {}) {
  const at = argv.indexOf('--test-name-pattern');
  const names = at === -1 ? [] : argv[at + 1].replace(/^\^\(\?:/, '').replace(/\)\$$/, '').split('|').filter(Boolean);
  const red = Number(options.timeout) > 0 ? new Set()
    : new Set([f_ANALYSIS_CASE.title, f_DEV_CASE.title, f_DEV_CASE_FIRST.title, f_DEV_CASE_SECOND.title, f_NEW_FILE_CASE.title, f_REREFINE_CASE.title, f_PLAIN_TEXT_CASE.title, f_LEGACY_CASE.title]);
  const rows = names.map((name, index) => (red.has(name)
    ? `not ok ${index + 1} - ${name}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n`
    : `ok ${index + 1} - ${name}\n`));
  const failed = names.filter(name => red.has(name)).length;
  return { status: failed ? 1 : 0, stdout: `TAP version 13\n${rows.join('')}1..${names.length}\n`, stderr: '' };
}

// 私有：外部命令边界。Node 测试运行器的输出按样本用例给出；ESLint 用仓库真实配置和官方 Linter 检查目标文件；其余调用回落内置实现。
function f_boundaryCommand(call) {
  if (call.argv.includes('--test')) return f_runnerOutput(call.argv, call.options);
  if (!call.argv[0]?.includes('eslint')) return undefined;
  const cwd = call.options.cwd;
  const files = call.argv.filter(arg => arg.endsWith('.mjs') && !arg.includes('eslint'));
  const results = files.map(file => {
    const filename = path.resolve(cwd, file);
    const messages = new Linter({ cwd }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
    return { filePath: filename, messages, errorCount: messages.filter(m => m.severity === 2).length, warningCount: messages.filter(m => m.severity === 1).length };
  });
  return { status: results.some(r => r.errorCount || r.warningCount) ? 1 : 0, stdout: JSON.stringify(results), stderr: '' };
}
// 私有：账本里的 ESLint 调用——完善回执的核验器用 node 启动 ESLint 命令行入口（…/eslint/bin/eslint.js）。
// 只认这个入口：世界装配建立基线提交时的 git add（参数含 eslint.config.mjs）不是 lint 调用。
const f_lintCalls = (calls) => calls.filter(call => call.command === 'node' && call.args.some(arg => arg.endsWith(path.join('eslint', 'bin', 'eslint.js'))));

const f_ref = (method, file = f_FILE) => '```code-ref-js\n' + JSON.stringify({ path: file, method }) + '\n```';
// REQ-20261125-005：认领后本单的改动只写在该条目的独立工作区里，收口时合回 dev；工作区路径取自 atb show --json。
const f_appendCase = (root, file, spec) => fs.appendFileSync(`${root}/${file}`, f_sampleCase(spec));
// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段）。
async function f_worktreeOf(agent) {
  return (await agent.json(['show', f_ID])).worktree;
}
// 私有：工作区里该条目的条目目录——开发期间的登记与文档改动写在这里。
const f_worktreeDoc = (worktreePath) => path.join(worktreePath, 'agent-team-board', 'data', 'requirements', f_ID);

// 私有：装配独立项目并返回 Agent 与 Git 观测句柄。lint 配置原样取自仓库；litenvi 为 false 时清单不声明 litenvi-node；
// tests 为进入基线提交的样本测试文件（路径 → 用例清单）；refs 为条目用例文档里已有的登记。
function f_world(t, { status = 'planned', history = f_PLANNED_HISTORY, litenvi = true, tests = { [f_FILE]: [f_ANALYSIS_CASE] }, refs = f_ref(f_ANALYSIS_CASE.name) } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_boundaryCommand);
  // 样例世界的 npm 边界：收口合回验证（worktree-verification）按项目清单的 lint 入口执行
  // 「npm run lint」，样例项目照常通过；其余 npm 调用一律失败，未被装配的命令不得静默通过。
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint\n' };
    },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) {
    fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  }
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 样例清单：litenvi 变体的依赖等字段取自仓库清单；两个变体的命令入口都声明样例自己的桩入口 scripts/atb.mjs。
  fs.writeFileSync(`${f_ROOT}/package.json`, litenvi
    ? JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n'
    : `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  for (const [file, cases] of Object.entries(tests)) fs.writeFileSync(`${f_ROOT}/${file}`, f_SAMPLE_HEAD + cases.map(f_sampleCase).join('\n'));
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(f_STATUS, JSON.stringify({ id: f_ID, status, title: '开发用例登记', createdAt: '2026-10-08T00:00:00Z', history }));
  fs.writeFileSync(`${f_DOC}/README.md`, f_README);
  fs.writeFileSync(`${f_DOC}/test-cases.md`, `# 测试用例 — ${f_ID}\n\n## 具体用例\n\n### SPEC 样本\n\n#### SC 样本用例\n\n样本说明。\n\n${refs}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data', ...Object.keys(tests)]);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git };
}

// 私有：读回条目状态文件的原文（用于比对上报前后是否被改写）。
function f_statusText() { return fs.readFileSync(f_STATUS, 'utf8'); }

// 私有：该条目在完善运行账本里的全部记录，按创建时间升序——用于核对前置（在途被终止、出局）与落盘事实。
function f_itemRuns() {
  const dir = `${f_BOARD}/runtime/refine/runs`;
  return fs.readdirSync(dir)
    .map(name => JSON.parse(fs.readFileSync(`${dir}/${name}/run.json`, 'utf8')))
    .filter(run => run.itemId === f_ID)
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || String(a.runId).localeCompare(String(b.runId)));
}

/**
 * 场景：SC-01 开发新增用例未登记时上报被拦下，补登记后重新上报成功，从 Agent CLI 上报。
 * 输入：【Git】已分析入库的条目（测试文件已入库、用例文档已有登记）；【命令】atb claim 后在测试文件追加一个用例但不登记，再 atb report，补登记后再 atb report。
 * 预期：首次上报非零退出并列出未登记用例，不留上报副作用；补登记后上报成功并说明登记检查通过。
 * 单号：REQ-20261125-004。
 */
test('SC-01 开发新增用例未登记时上报被拦下，补登记后重新上报成功', async function testUnregisteredCaseBlocksReportUntilRegistered(t) {
  // 输入：SPEC-03，认领条目后开发新增一个用例，只写进测试文件。
  const { agent, git } = f_world(t);
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-test']);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  assert.equal(fs.existsSync(f_BASELINE), true, '前置：认领时应留存开发开始基线');
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', 'REQ-20261125-005：认领后 atb show --json 应给出工作区路径');
  f_appendCase(worktree.path, f_FILE, f_DEV_CASE);
  const statusBefore = f_statusText();
  const commitsBefore = git.i_log().length;
  assert.equal(fs.existsSync(`${f_DOC}/test-report.md`), false, '基线：上报前看板目录没有测试报告');
  assert.equal(fs.existsSync(`${f_worktreeDoc(worktree.path)}/test-report.md`), false, '基线：上报前工作区没有测试报告');
  assert.equal(fs.existsSync(f_LOCK), true, '基线：认领后持有认领锁');
  assert.equal(JSON.parse(statusBefore).status, 'in-progress', '基线：认领后条目处于开发中');
  const blocked = await agent.run(['report', f_ID, '--summary', '开发完成']);

  // 预期 1：拦下上报，逐条列出未登记的用例并说明去哪里登记。
  assert.notEqual(blocked.code, 0, '开发新增用例未登记时上报必须被拦下');
  assert.match(blocked.err + blocked.out, /开发新增用例/, '失败反馈应列出未登记用例的名称');
  assert.match(blocked.err + blocked.out, /sample\.test\.mjs/, '失败反馈应列出用例所在的测试文件');
  assert.match(blocked.err + blocked.out, /testDevAddedCase/, '失败反馈应给出可直接登记的回调方法名');
  assert.match(blocked.err + blocked.out, /test-cases\.md/, '失败反馈应说明登记到条目用例文档');
  assert.match(blocked.err + blocked.out, /code-ref-js/, '失败反馈应说明用引用块登记');

  // 预期 2：拦下不产生上报副作用——不写报告、不改状态、不释放认领锁、不提交。
  assert.equal(fs.existsSync(`${f_DOC}/test-report.md`), false, '被拦下时不得在看板目录写报告');
  assert.equal(fs.existsSync(`${f_worktreeDoc(worktree.path)}/test-report.md`), false, '被拦下时不得在工作区写报告');
  assert.equal(f_statusText(), statusBefore, '被拦下时不得改写条目状态文件');
  assert.equal(fs.existsSync(f_LOCK), true, '被拦下时不得释放认领锁');
  assert.equal(git.i_log().length, commitsBefore, '被拦下时不得产生提交');

  // 输入：在用例文档里补登记后，同一认领重新上报。
  fs.appendFileSync(`${f_worktreeDoc(worktree.path)}/test-cases.md`, `\n#### SC 开发补充\n\n开发新增用例的说明。\n\n${f_ref(f_DEV_CASE.name)}\n`);
  const reported = await agent.run(['report', f_ID, '--summary', '开发完成']);

  // 预期 3：补登记后上报成功，说明检查结果，报告与提交照常产生。
  assert.equal(reported.code, 0, `补登记后上报应成功：${reported.err}`);
  assert.match(reported.out, /用例登记检查通过/, '上报成功时应说明用例登记检查的结果');
  assert.match(fs.readFileSync(`${f_DOC}/test-report.md`, 'utf8'), /开发完成/, '上报成功后应写入测试报告');
  assert.equal(JSON.parse(f_statusText()).lastReport?.summary, '开发完成', '上报成功后条目应记录本次上报');
  assert.equal(fs.existsSync(f_LOCK), false, '上报成功后应按原规则释放认领锁');
  assert.ok(git.i_log().some(c => c.subject.startsWith('test:') && c.subject.includes(f_ID) && c.paths.includes(f_FILE)), '系统收口应把本单测试文件提交到 test 组');
});

/**
 * 场景：SC-02 只登记一部分时仍被拦下，且只列出还没登记的用例，从 Agent CLI 上报。
 * 输入：【Git】已分析入库的条目；【命令】atb claim 后新增用例甲、乙，甲引用正确，乙引用指向不存在的方法，再 atb report。
 * 预期：上报非零退出；反馈包含未登记用例乙，不包含已登记用例甲。
 * 单号：REQ-20261125-004。
 */
test('SC-02 只登记一部分时仍被拦下且只列出未登记的用例', async function testPartiallyRegisteredCasesStillBlock(t) {
  // 输入：SPEC-03，开发新增两个用例，乙的引用无法定位。
  const { agent } = f_world(t);
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-test']);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', 'REQ-20261125-005：认领后 atb show --json 应给出工作区路径');
  f_appendCase(worktree.path, f_FILE, f_DEV_CASE_FIRST);
  f_appendCase(worktree.path, f_FILE, f_DEV_CASE_SECOND);
  fs.appendFileSync(`${f_worktreeDoc(worktree.path)}/test-cases.md`, `\n${f_ref(f_DEV_CASE_FIRST.name)}\n\n${f_ref('testMissingDevCaseSecond')}\n`);
  const blocked = await agent.run(['report', f_ID, '--summary', '开发完成']);

  // 预期 1：还有未登记用例时照常拦下，清单只含未登记的那一个。
  assert.notEqual(blocked.code, 0, '仍有未登记的开发新增用例时上报必须被拦下');
  assert.match(blocked.err + blocked.out, /开发新增用例乙/, '反馈应列出仍未登记的用例乙');
  assert.doesNotMatch(blocked.err + blocked.out, /开发新增用例甲/, '反馈不应再把已登记的用例甲列为未登记');
  assert.equal(fs.existsSync(`${f_DOC}/test-report.md`), false, '部分登记时不得写入测试报告');
});

/**
 * 场景：SC-03 开发期间新建的测试文件里有未登记用例也被拦下，从 Agent CLI 上报。
 * 输入：【Git】已分析入库的条目；【命令】atb claim 后新建两个未登记的测试文件，一个通用，另一个带其他条目编号，再 atb report。
 * 预期：上报非零退出；反馈列出通用文件与用例、提醒核对归属；其他条目的专属文件不出现在清单。
 * 单号：REQ-20261125-004。
 */
test('SC-03 开发期间新建的测试文件里有未登记用例也被拦下', async function testNewTestFileCaseMustBeRegistered(t) {
  // 输入：SPEC-03，两个新测试文件均未被引用，其中一个专属其他条目。
  const { agent } = f_world(t);
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-test']);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', 'REQ-20261125-005：认领后 atb show --json 应给出工作区路径');
  fs.writeFileSync(`${worktree.path}/${f_EXTRA_FILE}`, f_SAMPLE_HEAD + f_sampleCase(f_NEW_FILE_CASE));
  fs.writeFileSync(`${worktree.path}/${f_OTHER_FILE}`, f_SAMPLE_HEAD + f_sampleCase(f_DEV_CASE_SECOND));
  const blocked = await agent.run(['report', f_ID, '--summary', '开发完成']);

  // 预期 1：新建文件里的用例同样要登记，否则拦下并指明文件与用例。
  assert.notEqual(blocked.code, 0, '新建测试文件里的未登记用例必须拦下上报');
  assert.match(blocked.err + blocked.out, /extra\.test\.mjs/, '反馈应列出新建的测试文件');
  assert.match(blocked.err + blocked.out, /新文件用例/, '反馈应列出新建文件里的用例名称');
  assert.doesNotMatch(blocked.err + blocked.out, /extra-req-20261008-099|开发新增用例乙/, '反馈不得列出其他条目的专属测试文件或用例');
  // 预期 2：反馈提醒先确认文件归属，避免把别的条目的改动登记到本单。
  assert.match(blocked.err + blocked.out, /不属于本单/, '反馈应提示文件可能不属于本单、不要登记到本单');
  assert.equal(JSON.parse(f_statusText()).lastReport, undefined, '被拦下时不得标记已上报');
});

/**
 * 场景：SC-04 没有新增用例时上报照常成功并说明登记检查通过，从 Agent CLI 上报。
 * 输入：【Git】已分析入库的条目；【命令】atb claim 后只新增实现文件、不动测试，再 atb report。
 * 预期：上报成功，输出说明用例登记检查通过，测试报告写入。
 * 单号：REQ-20261125-004。
 */
test('SC-04 没有新增用例时上报照常成功并说明登记检查通过', async function testReportWithoutNewCasesPassesWithNotice(t) {
  // 输入：SPEC-03，开发只改实现，测试文件与用例文档都不动。
  const { agent } = f_world(t);
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-test']);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', 'REQ-20261125-005：认领后 atb show --json 应给出工作区路径');
  fs.mkdirSync(`${worktree.path}/src`, { recursive: true });
  fs.writeFileSync(`${worktree.path}/src/feature.mjs`, 'export const value = 1;\n');
  const reported = await agent.run(['report', f_ID, '--summary', '只改实现']);

  // 预期：没有开发新增用例时不上报受阻，并说明检查已做且通过。
  assert.equal(reported.code, 0, `没有新增用例时上报应照常成功：${reported.err}`);
  assert.match(reported.out, /用例登记检查通过/, '上报成功时应说明用例登记检查的结果');
  assert.match(fs.readFileSync(`${f_DOC}/test-report.md`, 'utf8'), /只改实现/, '上报成功后应写入测试报告');
  assert.equal(JSON.parse(f_statusText()).lastReport?.summary, '只改实现', '上报成功后条目应记录本次上报');
});

/**
 * 场景：SC-05 缺少开发开始基线时不拦截并注明未校验，从 Agent CLI 上报。
 * 输入：【Git】进入开发时还没有留存基线功能的历史条目（开发中、无基线记录）；【命令】测试文件里有未登记用例时 atb report。
 * 预期：上报成功；输出注明未校验用例登记及缺少基线的原因。
 * 单号：REQ-20261125-004。
 */
test('SC-05 缺少开发开始基线时不拦截并注明未校验', async function testMissingBaselineSkipsCheckWithNotice(t) {
  // 输入：SPEC-04，历史条目直接处于开发中，没有开发开始基线，测试文件里有一个未登记用例。
  const { agent } = f_world(t, { status: 'in-progress', history: f_LEGACY_HISTORY, tests: { [f_FILE]: [f_ANALYSIS_CASE, f_DEV_CASE] } });
  assert.equal(fs.existsSync(f_BASELINE), false, '前置：历史条目没有开发开始基线');
  const reported = await agent.run(['report', f_ID, '--summary', '历史条目补报']);

  // 预期 1：无法判断时不拦截上报。
  assert.equal(reported.code, 0, `缺少基线时不得拦截上报：${reported.err}`);
  // 预期 2：如实注明未校验及原因，不把没检查说成通过。
  assert.match(reported.out + reported.err, /未校验/, '缺少基线时应注明未校验用例登记');
  assert.match(reported.out + reported.err, /基线/, '应说明未校验的原因是缺少开发开始基线');
  assert.doesNotMatch(reported.out + reported.err, /用例登记检查通过/, '未校验不得显示为检查通过');
  assert.equal(JSON.parse(f_statusText()).lastReport?.summary, '历史条目补报', '缺少基线时上报应照常记录');
});

/**
 * 场景：SC-06 批量开发的上报与回执都检查用例登记，从 Agent CLI 上报并交回执。
 * 输入：【Git】已计划条目；【命令】atb batch create、batch next、claim 后新增未登记用例并 report --run；补登记后重新 report；再新增未登记用例并 run receipt；补登记后再 run receipt。
 * 预期：未登记时上报与回执都非零退出且运行不记 reported；补登记后上报与回执成功。
 * 单号：REQ-20261125-004。
 */
test('SC-06 批量开发的上报与回执都检查用例登记', async function testBatchReportAndReceiptCheckRegistration(t) {
  // 输入：SPEC-03，批量开发领取并认领条目，开发新增用例后不登记就上报。
  const { agent } = f_world(t);
  const created = await agent.run(['batch', 'create', '--json']);
  assert.equal(created.code, 0, `创建开发批次应成功：${created.err}`);
  const next = await agent.run(['batch', 'next', '--by', 'dev-batch', '--json']);
  assert.equal(next.code, 0, `批量领取应成功：${next.err}`);
  const run = JSON.parse(next.out);
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-batch']);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  assert.equal(fs.existsSync(f_BASELINE), true, '前置：批量认领同样应留存开发开始基线');
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', 'REQ-20261125-005：认领后 atb show --json 应给出工作区路径');
  f_appendCase(worktree.path, f_FILE, f_DEV_CASE);
  const blockedReport = await agent.run(['report', f_ID, '--summary', '批量开发完成', '--run', run.runId]);

  // 预期 1：批量开发的上报同样被拦下，不写报告。
  assert.notEqual(blockedReport.code, 0, '批量开发未登记用例时上报必须被拦下');
  assert.match(blockedReport.err + blockedReport.out, /开发新增用例/, '批量上报的失败反馈应列出未登记用例');
  assert.equal(fs.existsSync(`${f_DOC}/test-report.md`), false, '批量上报被拦下时不得写入测试报告');

  // 输入：补登记后重新上报；随后在上报与回执之间又新增一个未登记用例。
  fs.appendFileSync(`${f_worktreeDoc(worktree.path)}/test-cases.md`, `\n${f_ref(f_DEV_CASE.name)}\n`);
  const reported = await agent.run(['report', f_ID, '--summary', '批量开发完成', '--run', run.runId]);
  assert.equal(reported.code, 0, `补登记后批量上报应成功：${reported.err}`);
  f_appendCase(worktree.path, f_FILE, f_DEV_CASE_SECOND);
  const runFile = `${f_BOARD}/runtime/dispatch/runs/${run.runId}/run.json`;
  const blockedReceipt = await agent.run(['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md']);

  // 预期 2：回执在自动提交前再查一次，未登记时不记 reported、不自动提交。
  assert.notEqual(blockedReceipt.code, 0, '回执发现未登记用例时必须拒绝');
  assert.notEqual(JSON.parse(fs.readFileSync(runFile, 'utf8')).phase, 'reported', '被拒绝的回执不得把运行记为 reported');
  assert.equal(JSON.parse(fs.readFileSync(runFile, 'utf8')).autoCommit, undefined, '被拒绝的回执不得自动提交');

  // 输入：补登记后用同一运行重新交回执。
  fs.appendFileSync(`${f_worktreeDoc(worktree.path)}/test-cases.md`, `\n${f_ref(f_DEV_CASE_SECOND.name)}\n`);
  const received = await agent.run(['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md']);

  // 预期 3：补登记后回执成功，运行记为 reported。
  assert.equal(received.code, 0, `补登记后回执应成功：${received.err}`);
  assert.equal(JSON.parse(fs.readFileSync(runFile, 'utf8')).phase, 'reported', '补登记后运行应记为 reported');
});

/**
 * 场景：SC-07 再次分析时领取前已登记的用例不再要求红灯，从 Agent CLI 交完善回执。
 * 输入：【Git】开发完成后回到已接受的条目，用例文档已有一个绿灯用例的登记；【命令】refine create、refine next 后新增一个红灯用例并登记，再 refine done。
 * 预期：回执成功并自动转入计划；本轮新登记所在的测试文件先经过一次 lint，只执行本轮新增的红灯用例，不执行领取前已登记的用例。
 * 单号：REQ-20261125-004。
 */
test('SC-07 再次分析时领取前已登记的用例不再要求红灯', async function testRerefineExemptsExistingRegistration(t) {
  // 输入：SPEC-05，条目回到已接受状态；领取前用例文档里已经有「已实现用例」的登记。
  const { agent } = f_world(t, { status: 'accepted', tests: { [f_FILE]: [f_IMPLEMENTED_CASE] }, refs: f_ref(f_IMPLEMENTED_CASE.name) });
  const created = await agent.run(['refine', 'create', '--json']);
  assert.equal(created.code, 0, `创建完善任务应成功：${created.err}`);
  const next = await agent.run(['refine', 'next', '--by', 'refine-test', '--json']);
  assert.equal(next.code, 0, `领取完善任务应成功：${next.err}`);
  const run = JSON.parse(next.out);
  assert.equal(typeof run.worktree?.path, 'string', '再次分析领取应返回可读写的条目工作区');
  assert.equal(run.itemDir, f_worktreeDoc(run.worktree.path), '领取应返回工作区内的条目目录');
  f_appendCase(run.worktree.path, f_FILE, f_REREFINE_CASE);
  fs.appendFileSync(`${run.itemDir}/test-cases.md`, `\n#### SC 再次分析补充\n\n再次分析新增用例的说明。\n\n${f_ref(f_REREFINE_CASE.name)}\n`);
  const done = await agent.run(['refine', 'done', run.runId, '--summary', '再次分析补充新行为', '--json']);

  // 预期 1：领取前已登记的绿灯用例不再卡回执，本轮新增的红灯用例仍被核验。
  assert.equal(done.code, 0, `领取前已登记的绿灯用例不应再卡住完善回执：${done.err}`);
  const executions = child.t_calls().filter(call => call.command === 'node' && call.args.includes('--test'));
  assert.equal(executions.length, 1, '本轮新增的红灯用例应真实执行一次');
  assert.ok(executions[0].args.some(arg => arg.includes(f_REREFINE_CASE.title)), '执行范围应包含本轮新增的红灯用例');
  assert.ok(executions[0].args.every(arg => !arg.includes(f_IMPLEMENTED_CASE.title)), '执行范围不应包含领取前已登记的用例');
  const lints = f_lintCalls(child.t_calls());
  assert.equal(lints.length, 1, '本轮新登记的引用块应先经过一次 lint');
  assert.ok(lints[0].args.some(arg => arg.endsWith(f_FILE)), 'lint 范围应包含本轮新登记所在的测试文件');

  // 预期 2：回执完成并自动转入计划（独立落盘事实）。
  assert.equal(JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/refine/runs/${run.runId}/run.json`, 'utf8')).phase, 'done', '核验通过后运行才记完成');
  assert.equal(JSON.parse(f_statusText()).status, 'planned', '开启自动计划时有效回执应转入 planned');
});

/**
 * 场景：SC-08 再次分析只修订文档时没有新增用例也能完成，从 Agent CLI 交完善回执。
 * 输入：【Git】开发完成后回到已接受的条目，用例文档已有登记；【命令】refine create、refine next 后只修订说明文档，再 refine done（不带无红灯声明）。
 * 预期：回执成功并自动转入计划；不执行任何测试，也不对领取前已登记的文件跑 lint（以 node 启动 ESLint 命令行入口的调用为 0 次）。
 * 单号：REQ-20261125-004。
 */
test('SC-08 再次分析只修订文档时没有新增用例也能完成', async function testRerefineWithoutNewRedCaseCompletes(t) {
  // 输入：SPEC-05，本轮只补充说明文档，测试文件与登记都不动。
  const { agent } = f_world(t, { status: 'accepted', tests: { [f_FILE]: [f_IMPLEMENTED_CASE] }, refs: f_ref(f_IMPLEMENTED_CASE.name) });
  const created = await agent.run(['refine', 'create', '--json']);
  assert.equal(created.code, 0, `创建完善任务应成功：${created.err}`);
  const next = await agent.run(['refine', 'next', '--by', 'refine-test', '--json']);
  assert.equal(next.code, 0, `领取完善任务应成功：${next.err}`);
  const run = JSON.parse(next.out);
  assert.equal(typeof run.worktree?.path, 'string', '只修订文档也应在本条目工作区进行');
  assert.equal(run.itemDir, f_worktreeDoc(run.worktree.path), '领取应返回工作区内的条目目录');
  fs.appendFileSync(`${run.itemDir}/README.md`, '\n补充说明：只修订文字，没有行为变化。\n');
  const done = await agent.run(['refine', 'done', run.runId, '--summary', '只修订说明文档', '--json']);

  // 预期 1：没有本轮新增用例时不因已有登记被拒，也不需要无红灯声明。
  assert.equal(done.code, 0, `只修订文档的再次分析应能完成：${done.err}`);
  // 预期 2：本轮没有新增登记，不执行测试，也不对领取前已登记的文件跑 lint。
  const calls = child.t_calls();
  assert.equal(calls.filter(call => call.command === 'node' && call.args.includes('--test')).length, 0, '没有本轮新增登记时不得执行测试');
  assert.equal(f_lintCalls(calls).length, 0, '没有本轮新增登记时不得对已登记文件跑 lint');
  assert.equal(JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/refine/runs/${run.runId}/run.json`, 'utf8')).phase, 'done', '核验通过后运行才记完成');
  assert.equal(JSON.parse(f_statusText()).status, 'planned', '开启自动计划时有效回执应转入 planned');
});

/**
 * 场景：SC-09 完善指引说明领取前已有登记不再要求红灯，经真实 CLI 创建、领取完善任务并读取交付技能。
 * 输入：【文件】已接受条目；【命令】atb refine create、refine next；读取项目技能。
 * 预期：调度提示词、领取指令与打包的 litenvi-refine 技能都说明该口径，并保留只登记红灯与护栏不登记的要求。
 * 单号：REQ-20261125-004。
 */
test('SC-09 完善指引说明领取前已有登记不再要求红灯', async function testRefineGuidanceDescribesExistingRegistrationRule(t) {
  // 输入：SPEC-05，读取真实 create / next 的输出与对应交付技能。
  const { agent } = f_world(t, { status: 'accepted' });
  const created = await agent.run(['refine', 'create', '--json']);
  assert.equal(created.code, 0, `创建完善任务应成功：${created.err}`);
  const next = await agent.run(['refine', 'next', '--by', 'refine-guidance', '--json']);
  assert.equal(next.code, 0, `领取完善任务应成功：${next.err}`);
  const prompt = JSON.parse(created.out).prompt;
  const instructions = JSON.parse(next.out).testingInstructions;
  const skill = fs.readFileSync(path.join(f_REPOSITORY, 'skills/litenvi-refine/SKILL.md'), 'utf8');

  // 预期 1：三处实际交付给执行者的文字都说明领取前已有登记不再要求红灯。
  for (const [name, text] of [['主调度提示词', prompt], ['领取指令', instructions], ['打包技能', skill]]) {
    assert.match(text, /领取时[\s\S]{0,40}已有[\s\S]{0,60}引用块[\s\S]{0,60}不(再)?要求红灯/, `${name}应说明领取时已有的引用块不再要求红灯`);
    // 预期 2：只登记红灯用例、护栏用例不登记的要求仍然保留。
    assert.match(text, /护栏[\s\S]{0,20}不[\s\S]{0,10}登记|不[\s\S]{0,10}登记[\s\S]{0,10}护栏/, `${name}应保留护栏用例不登记的要求`);
    assert.match(text, /code-ref-js/, `${name}应保留引用块登记格式`);
  }
});

/**
 * 场景：SC-10 开发指引要求新增用例登记到用例文档，经真实 CLI 创建、领取开发任务。
 * 输入：【文件】已计划条目；【命令】atb batch create、batch next，读取执行规范文件。
 * 预期：主调度提示词与开发执行规范都要求开发新增用例登记 code-ref-js 引用块，并说明上报时会检查。
 * 单号：REQ-20261125-004。
 */
test('SC-10 开发指引要求新增用例登记到用例文档', async function testDevGuidanceRequiresRegisteringNewCases(t) {
  // 输入：SPEC-01，读取真实 batch create 的提示词与 batch next 返回的执行规范文件。
  const { agent } = f_world(t);
  const created = await agent.run(['batch', 'create', '--json']);
  assert.equal(created.code, 0, `创建开发批次应成功：${created.err}`);
  const next = await agent.run(['batch', 'next', '--by', 'dev-guidance', '--json']);
  assert.equal(next.code, 0, `批量领取应成功：${next.err}`);
  const prompt = JSON.parse(created.out).prompt;
  const spec = fs.readFileSync(JSON.parse(next.out).workerSpec, 'utf8');

  // 预期：两处真正交付给开发执行者的文字都写明登记要求和上报检查。
  for (const [name, text] of [['主调度提示词', prompt], ['开发执行规范', spec]]) {
    assert.match(text, /新增[\s\S]{0,12}用例[\s\S]{0,60}test-cases\.md/, `${name}应要求开发新增用例登记到 test-cases.md`);
    assert.match(text, /code-ref-js/, `${name}应要求用 code-ref-js 引用块登记`);
    assert.match(text, /上报[\s\S]{0,40}(检查|拦下|未登记)/, `${name}应说明上报时会检查用例登记`);
  }
});

/**
 * 场景：SC-11 打包的开发技能要求新增用例登记，读取实际交付的技能。
 * 输入：【文件】真实插件树；【文件】真实开发技能内容。
 * 预期：分发出的 litenvi-dev 技能要求开发新增用例登记引用块，并说明上报时会检查。
 * 单号：REQ-20261125-004。
 */
test('SC-11 打包的开发技能要求新增用例登记', async function testPackedDevSkillRequiresRegistration(t) {
  // 输入：读取仓库的真实交付技能。技能进入安装包由单包交付用例验证。
  f_world(t);
  const skill = fs.readFileSync(path.join(f_REPOSITORY, 'skills/litenvi-dev/SKILL.md'), 'utf8');

  // 预期：开发者实际读到的技能写明登记要求和上报检查。
  assert.match(skill, /新增[\s\S]{0,12}用例[\s\S]{0,60}test-cases\.md/, '分发技能应要求开发新增用例登记到 test-cases.md');
  assert.match(skill, /code-ref-js/, '分发技能应要求用 code-ref-js 引用块登记');
  assert.match(skill, /上报[\s\S]{0,40}(检查|拦下|未登记)/, '分发技能应说明上报时会检查用例登记');
});

/**
 * 场景：SC-12 试运行列出未登记用例且不产生上报副作用，从 Agent CLI 试运行上报。
 * 输入：【Git】已分析入库的条目；【命令】atb claim 后新增一个未登记用例，再 atb report --dry-run。
 * 预期：非零退出并列出未登记用例；不写报告、不改状态、不动认领锁、不提交。
 * 单号：REQ-20261125-004。
 */
test('SC-12 试运行列出未登记用例且不产生上报副作用', async function testDryRunListsUnregisteredCasesWithoutReporting(t) {
  // 输入：SPEC-06，认领后开发新增一个未登记用例，用试运行查看登记情况。
  const { agent, git } = f_world(t);
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-test']);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', 'REQ-20261125-005：认领后 atb show --json 应给出工作区路径');
  f_appendCase(worktree.path, f_FILE, f_DEV_CASE);
  const statusBefore = f_statusText();
  const commitsBefore = git.i_log().length;
  const dry = await agent.run(['report', f_ID, '--dry-run']);

  // 预期 1：有未登记的开发新增用例时非零退出，并给出与上报拦截相同的清单。
  assert.notEqual(dry.code, 0, '存在未登记的开发新增用例时试运行应非零退出');
  assert.match(dry.err + dry.out, /开发新增用例/, '试运行应列出未登记用例的名称');
  assert.match(dry.err + dry.out, /sample\.test\.mjs/, '试运行应列出用例所在的测试文件');
  assert.match(dry.err + dry.out, /testDevAddedCase/, '试运行应给出可直接登记的回调方法名');

  // 预期 2：试运行只读——不写报告、不改状态、不动认领锁、不提交。
  assert.equal(fs.existsSync(`${f_DOC}/test-report.md`), false, '试运行不得在看板目录写报告');
  assert.equal(fs.existsSync(`${f_worktreeDoc(worktree.path)}/test-report.md`), false, '试运行不得在工作区写报告');
  assert.equal(f_statusText(), statusBefore, '试运行不得改写条目状态文件');
  assert.equal(fs.existsSync(f_LOCK), true, '试运行不得释放认领锁');
  assert.equal(git.i_log().length, commitsBefore, '试运行不得产生提交');
});

/**
 * 场景：SC-13 没有基线的存量条目试运行列出专属测试文件里的未登记用例，从 Agent CLI 试运行上报。
 * 输入：【Git】已完成的历史条目，没有开发开始基线；文件名带条目编号的测试文件里有两个用例，一个用引用块登记，另一个只用文字记录；【命令】atb report --dry-run。
 * 预期：非零退出并列出未登记用例及其方法名；说明无法判断来源及缺少基线；状态文件不变。
 * 单号：REQ-20261125-004。
 */
test('SC-13 没有基线的存量条目试运行列出专属测试文件里的未登记用例', async function testDryRunWithoutBaselineListsItemTestCases(t) {
  // 输入：SPEC-06，已完成的历史条目：一个用例有引用块登记，另一个只在文档里写了文件和方法。
  const history = [...f_LEGACY_HISTORY, { from: 'in-progress', to: 'done', at: '2026-11-21T01:00:00Z', by: 'human' }];
  const refs = `${f_ref(f_PLAIN_TEXT_CASE.name, f_ITEM_FILE)}\n\n文件：\`${f_ITEM_FILE}\` · 方法：\`${f_LEGACY_CASE.name}\`\n`;
  const { agent } = f_world(t, { status: 'done', history, tests: { [f_ITEM_FILE]: [f_PLAIN_TEXT_CASE, f_LEGACY_CASE] }, refs });
  assert.equal(fs.existsSync(f_BASELINE), false, '前置：历史条目没有开发开始基线');
  const statusBefore = f_statusText();
  const dry = await agent.run(['report', f_ID, '--dry-run']);

  // 预期 1：列出专属测试文件里未登记的用例，普通文字记录不算登记。
  assert.notEqual(dry.code, 0, '存在未登记用例时试运行应非零退出');
  assert.match(dry.err + dry.out, /存量未登记用例/, '试运行应列出只用文字记录的用例');
  assert.match(dry.err + dry.out, /testLegacyUnregisteredCase/, '试运行应给出可登记的回调方法名');
  assert.doesNotMatch(dry.err + dry.out, /文字登记用例/, '已有引用块登记的用例不应再列为未登记');
  // 预期 2：说明无法判断来源（缺少基线），由人工决定是否补登记。
  assert.match(dry.err + dry.out, /基线/, '没有基线时应说明无法判断用例是不是开发新增');
  assert.equal(f_statusText(), statusBefore, '试运行不得改写条目状态文件');
});

/**
 * 场景：SC-14 全部已登记时试运行通过且不上报，从 Agent CLI 试运行上报。
 * 输入：【Git】已分析入库的条目；【命令】atb claim 后新增一个用例并登记，再 atb report --dry-run。
 * 预期：退出码 0 并说明没有未登记用例；不写报告、不改状态、不动认领锁。
 * 单号：REQ-20261125-004。
 */
test('SC-14 全部已登记时试运行通过且不上报', async function testDryRunPassesWhenAllCasesRegistered(t) {
  // 输入：SPEC-06，开发新增用例并按规则登记后，用试运行确认。
  const { agent } = f_world(t);
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-test']);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', 'REQ-20261125-005：认领后 atb show --json 应给出工作区路径');
  f_appendCase(worktree.path, f_FILE, f_DEV_CASE);
  fs.appendFileSync(`${f_worktreeDoc(worktree.path)}/test-cases.md`, `\n${f_ref(f_DEV_CASE.name)}\n`);
  const statusBefore = f_statusText();
  const dry = await agent.run(['report', f_ID, '--dry-run']);

  // 预期 1：全部登记时试运行成功并说明结果。
  assert.equal(dry.code, 0, `全部已登记时试运行应成功：${dry.err}`);
  assert.match(dry.err + dry.out, /均已登记|没有未登记/, '全部已登记时试运行应说明没有未登记用例');
  // 预期 2：试运行不上报——不写报告、不改状态、不动认领锁。
  assert.equal(fs.existsSync(`${f_DOC}/test-report.md`), false, '试运行不得在看板目录写报告');
  assert.equal(fs.existsSync(`${f_worktreeDoc(worktree.path)}/test-report.md`), false, '试运行不得在工作区写报告');
  assert.equal(f_statusText(), statusBefore, '试运行不得改写条目状态文件');
  assert.equal(fs.existsSync(f_LOCK), true, '试运行不得释放认领锁');
});

/**
 * 场景：SC-15 未引入 litenvi-node 的项目试运行提示不检查，从 Agent CLI 试运行上报。
 * 输入：【Git】清单未声明 litenvi-node 的项目；【命令】atb claim 后新增一个未登记用例，再 atb report --dry-run。
 * 预期：退出码 0 并提示本项目不做用例登记检查；不写报告、不改状态。
 * 单号：REQ-20261125-004。
 */
test('SC-15 未引入 litenvi-node 的项目试运行提示不检查', async function testDryRunSkipsProjectsWithoutLitenvi(t) {
  // 输入：SPEC-06，项目清单没有 litenvi-node，开发新增用例后试运行。
  const { agent } = f_world(t, { litenvi: false });
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-test']);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', 'REQ-20261125-005：认领后 atb show --json 应给出工作区路径');
  f_appendCase(worktree.path, f_FILE, f_DEV_CASE);
  const statusBefore = f_statusText();
  const dry = await agent.run(['report', f_ID, '--dry-run']);

  // 预期 1：未引入 litenvi-node 时不做检查，如实提示。
  assert.equal(dry.code, 0, `未引入 litenvi-node 时试运行应成功：${dry.err}`);
  assert.match(dry.err + dry.out, /litenvi-node/, '应提示检查以项目引入 litenvi-node 为前提');
  // 预期 2：试运行不上报。
  assert.equal(fs.existsSync(`${f_DOC}/test-report.md`), false, '试运行不得在看板目录写报告');
  assert.equal(fs.existsSync(`${f_worktreeDoc(worktree.path)}/test-report.md`), false, '试运行不得在工作区写报告');
  assert.equal(f_statusText(), statusBefore, '试运行不得改写条目状态文件');
});

/**
 * 场景：SC-16 批量上报成功后新增未登记用例，经 Agent CLI 交原运行回执。
 * 输入：【Git】已计划条目；【命令】批量领取并认领，不增加测试即上报。在回执前增加用例乙但不登记。
 * 预期：回执只指出新增未登记用例，保留原报告、运行阶段及提交数；补登记后原运行的回执成功。
 * 单号：REQ-20261125-004。
 */
test('SC-16 上报之后新增未登记用例时回执被拦下', async function testReceiptBlocksCasesAddedAfterReport(t) {
  // 输入：用真实批量上报建立基线，此时没有新增用例。
  const { agent, git } = f_world(t);
  const created = await agent.run(['batch', 'create', '--json']);
  assert.equal(created.code, 0, `创建开发批次应成功：${created.err}`);
  const next = await agent.run(['batch', 'next', '--by', 'dev-batch', '--json']);
  assert.equal(next.code, 0, `批量领取应成功：${next.err}`);
  const { runId } = JSON.parse(next.out);
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-batch']);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  assert.equal(fs.existsSync(f_BASELINE), true, '基线：认领应留存开发开始基线');
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', '认领应返回条目工作区');
  const reported = await agent.run(['report', f_ID, '--summary', '批量上报完成', '--run', runId]);
  assert.equal(reported.code, 0, `没有新增用例时批量上报应成功：${reported.err}`);
  const reportFile = path.join(f_worktreeDoc(worktree.path), 'test-report.md');
  const savedReport = fs.readFileSync(reportFile, 'utf8');
  assert.match(savedReport, /批量上报完成/, '基线：本次上报的报告已写入条目工作区');
  const ledger = `${f_BOARD}/runtime/dispatch/runs/${runId}/run.json`;
  const phaseBefore = JSON.parse(fs.readFileSync(ledger, 'utf8')).phase;
  assert.notEqual(phaseBefore, 'reported', '基线：上报后交回执前尚未记为 reported');
  const commitsBefore = git.i_log().length;

  // 输入：上报之后追加没有登记的新用例，并交原运行的回执。
  f_appendCase(worktree.path, f_FILE, f_DEV_CASE_SECOND);
  const receiptArgs = ['run', 'receipt', runId, '--result', 'reported', '--report-ref', 'test-report.md'];
  const blocked = await agent.run(receiptArgs);

  // 预期 1：回执独立拦住新用例，保留报告和运行现场。
  assert.notEqual(blocked.code, 0, '回执必须拦住上报后新增但未登记的用例');
  assert.match(blocked.err + blocked.out, /开发新增用例乙/, '回执应指出新增未登记的用例乙');
  assert.equal(fs.readFileSync(reportFile, 'utf8'), savedReport, '回执被拦后原报告应原样保留');
  assert.equal(JSON.parse(fs.readFileSync(ledger, 'utf8')).phase, phaseBefore, '回执被拦后运行阶段应保持提交前的值');
  assert.equal(git.i_log().length, commitsBefore, '回执被拦后不得执行收口提交');

  // 预期 2：补登记后，原运行可以重新交回执。
  fs.appendFileSync(`${f_worktreeDoc(worktree.path)}/test-cases.md`, `\n${f_ref(f_DEV_CASE_SECOND.name)}\n`);
  const completed = await agent.run(receiptArgs);
  assert.equal(completed.code, 0, `补登记后原回执应成功：${completed.err}`);
  assert.equal(JSON.parse(fs.readFileSync(ledger, 'utf8')).phase, 'reported', '补登记后原运行应记为 reported');
});

/**
 * 场景：SC-17 经 Agent CLI 释放未完成的分析，再次领取后核验先前新增的红灯。
 * 输入：【Git】已接受条目带一个已实现的用例引用；【命令】领取后登记新红灯，释放，再次领取并补充说明后交回执。
 * 预期：复用原工作区，仅执行尚未核验的新红灯，回执完成并转入计划。
 * 单号：REQ-20261125-004。
 */
test('SC-17 释放后重领仍执行上一轮尚未核验的登记', async function testReleasedRefineStillVerifiesUnreviewedCases(t) {
  // 输入：首次领取时只有既有绿灯，领取后追加新的红灯及其登记。
  const { agent } = f_world(t, { status: 'accepted', tests: { [f_FILE]: [f_IMPLEMENTED_CASE] }, refs: f_ref(f_IMPLEMENTED_CASE.name) });
  const created = await agent.run(['refine', 'create', '--json']);
  assert.equal(created.code, 0, `创建完善任务应成功：${created.err}`);
  const next = await agent.run(['refine', 'next', '--by', 'refine-first', '--json']);
  assert.equal(next.code, 0, `首次领取完善任务应成功：${next.err}`);
  const first = JSON.parse(next.out);
  assert.equal(typeof first.worktree?.path, 'string', '首次领取应返回条目工作区');
  f_appendCase(first.worktree.path, f_FILE, f_REREFINE_CASE);
  fs.appendFileSync(`${first.itemDir}/test-cases.md`, `\n${f_ref(f_REREFINE_CASE.name)}\n`);
  const released = await agent.run(['refine', 'release', first.runId, '--reason', '模拟分析中断']);
  assert.equal(released.code, 0, `释放未提交的完善运行应成功：${released.err}`);
  assert.equal(JSON.parse(f_statusText()).status, 'accepted', '释放后条目仍为 accepted');

  // 输入：再次领取同一项，保留尚未核验的引用并补写说明。
  const resumedNext = await agent.run(['refine', 'next', '--by', 'refine-resumed', '--json']);
  assert.equal(resumedNext.code, 0, `释放后应能再次领取同一条目：${resumedNext.err}`);
  const resumed = JSON.parse(resumedNext.out);
  assert.notEqual(resumed.runId, first.runId, '再次领取应创建独立的运行编号');
  assert.equal(resumed.itemDir, first.itemDir, '再次领取应复用原运行的条目目录');
  assert.match(fs.readFileSync(`${resumed.itemDir}/test-cases.md`, 'utf8'), /testRerefineNewCase/, '首次运行未核验的引用应留在工作区');
  fs.appendFileSync(`${resumed.itemDir}/README.md`, '\n续接分析后补齐验收条件。\n');

  // 预期：仍按本轮首次领取的登记基准核验，上一执行留下的新用例也要真实经过测试运行器。
  const done = await agent.run(['refine', 'done', resumed.runId, '--summary', '续接并补齐分析', '--json']);
  assert.equal(done.code, 0, `续接回执应接纳既有绿灯和仍待核验的新红灯：${done.err}`);
  const executions = child.t_calls().filter(call => call.command === 'node' && call.args.includes('--test'));
  assert.equal(executions.length, 1, '重领之后应仍然执行上一运行留下的红灯');
  assert.ok(executions[0].args.some(arg => arg.includes(f_REREFINE_CASE.title)), '执行范围必须含首次运行新增但尚未核验的用例');
  assert.ok(executions[0].args.every(arg => !arg.includes(f_IMPLEMENTED_CASE.title)), '执行范围应排除本轮第一次领取时就有的绿灯用例');
  const runFile = `${f_BOARD}/runtime/refine/runs/${resumed.runId}/run.json`;
  assert.equal(JSON.parse(fs.readFileSync(runFile, 'utf8')).phase, 'done', '完成核验后续接运行才记为 done');
  assert.equal(JSON.parse(f_statusText()).status, 'planned', '开启自动转计划时续接成功同样转入 planned');
});

/**
 * 场景：SC-18 批次终止时尚未被领取的条目再次领取以领取时的文档为准，经 Agent CLI 创建、终止、再次创建并领取完善任务后交回执。
 * 输入：【Git】已接受条目，用例文档已有一个绿灯用例的登记；【命令】refine create 后不领取直接 refine abort（条目作为剩余项出局），再 refine create、refine next，新增一个红灯用例并登记，再 refine done。
 * 预期：回执成功并自动转入计划；只执行本轮新增的红灯用例，不执行领取前已登记的用例。
 * 单号：REQ-20261125-004。
 */
test('SC-18 批次终止时尚未被领取的条目再次领取以领取时的文档为准', async function testSkippedPriorRunKeepsExistingRegistration(t) {
  // 输入：SPEC-05 的续接规则，条目在上一批完善任务里还没被任何执行者领取，批次就终止了（出局记录）。
  const { agent } = f_world(t, { status: 'accepted', tests: { [f_FILE]: [f_IMPLEMENTED_CASE] }, refs: f_ref(f_IMPLEMENTED_CASE.name) });
  const created = await agent.run(['refine', 'create', '--json']);
  assert.equal(created.code, 0, `创建完善任务应成功：${created.err}`);
  const aborted = await agent.run(['refine', 'abort', '--batch', JSON.parse(created.out).batchId, '--json']);
  assert.equal(aborted.code, 0, `终止完善任务应成功：${aborted.err}`);
  assert.equal(JSON.parse(aborted.out).counts.skipped, 1, '前置：条目应作为剩余项出局，没有被任何执行者领取');

  // 输入：新的完善任务里第一次真正领取该条目，追加一个红灯用例并登记。
  const recreated = await agent.run(['refine', 'create', '--json']);
  assert.equal(recreated.code, 0, `出局后应能重新创建完善任务：${recreated.err}`);
  const next = await agent.run(['refine', 'next', '--by', 'refine-test', '--json']);
  assert.equal(next.code, 0, `再次领取完善任务应成功：${next.err}`);
  const run = JSON.parse(next.out);
  assert.equal(typeof run.worktree?.path, 'string', '出局后再次领取应返回可读写的条目工作区');
  f_appendCase(run.worktree.path, f_FILE, f_REREFINE_CASE);
  fs.appendFileSync(`${run.itemDir}/test-cases.md`, `\n#### SC 再次分析补充\n\n再次分析新增用例的说明。\n\n${f_ref(f_REREFINE_CASE.name)}\n`);
  const done = await agent.run(['refine', 'done', run.runId, '--summary', '再次分析补充新行为', '--json']);

  // 预期 1：出局记录不算一次领取——领取前已登记的绿灯用例不卡回执，本轮新增的红灯用例仍被核验。
  assert.equal(done.code, 0, `出局记录不应把领取前已登记的用例算成本轮新增：${done.err}`);
  const executions = child.t_calls().filter(call => call.command === 'node' && call.args.includes('--test'));
  assert.equal(executions.length, 1, '本轮新增的红灯用例应真实执行一次');
  assert.ok(executions[0].args.some(arg => arg.includes(f_REREFINE_CASE.title)), '执行范围应包含本轮新增的红灯用例');
  assert.ok(executions[0].args.every(arg => !arg.includes(f_IMPLEMENTED_CASE.title)), '执行范围不应包含领取前已登记的用例');

  // 预期 2：回执完成并自动转入计划（独立落盘事实）。
  assert.equal(JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/refine/runs/${run.runId}/run.json`, 'utf8')).phase, 'done', '核验通过后运行才记完成');
  assert.equal(JSON.parse(f_statusText()).status, 'planned', '开启自动计划时有效回执应转入 planned');
});

/**
 * 场景：SC-19 在途运行被终止后条目又出局，再次领取仍核验上一轮未核验的登记，经 Agent CLI 创建、领取、终止批次、再创建并终止、再创建并领取完善任务后交回执。
 * 输入：【Git】已接受条目，用例文档已有一个绿灯用例的登记；【命令】首次领取后登记一个新红灯，不交回执直接 refine abort（在途运行被人工终止）；新批次不领取直接 refine abort（条目作为剩余项出局）；再 refine create、refine next，补写说明后 refine done。
 * 预期：回执成功并自动转入计划；上一轮写入、尚未核验的红灯用例仍被真实执行一次，领取前已登记的绿灯用例不被执行。
 * 单号：REQ-20261125-004。
 */
test('SC-19 在途运行被终止后条目又出局时再次领取仍核验上一轮未核验的登记', async function testAbortedRunBeforeSkipStillVerifiesUnreviewedCases(t) {
  // 输入：首次领取时只有既有绿灯；领取后追加新的红灯用例并登记，但不交回执。
  const { agent } = f_world(t, { status: 'accepted', tests: { [f_FILE]: [f_IMPLEMENTED_CASE] }, refs: f_ref(f_IMPLEMENTED_CASE.name) });
  const created = await agent.run(['refine', 'create', '--json']);
  assert.equal(created.code, 0, `创建完善任务应成功：${created.err}`);
  const firstNext = await agent.run(['refine', 'next', '--by', 'refine-first', '--json']);
  assert.equal(firstNext.code, 0, `首次领取完善任务应成功：${firstNext.err}`);
  const first = JSON.parse(firstNext.out);
  assert.equal(typeof first.worktree?.path, 'string', '首次领取应返回条目工作区');
  f_appendCase(first.worktree.path, f_FILE, f_REREFINE_CASE);
  fs.appendFileSync(`${first.itemDir}/test-cases.md`, `\n${f_ref(f_REREFINE_CASE.name)}\n`);

  // 输入：批次终止——在途运行被人工终止（运行落 interrupted），这一轮写的登记还没有经过核验。
  const aborted = await agent.run(['refine', 'abort', '--batch', JSON.parse(created.out).batchId, '--json']);
  assert.equal(aborted.code, 0, `终止完善任务应成功：${aborted.err}`);
  const terminated = f_itemRuns().find(run => run.phase === 'interrupted');
  assert.equal(terminated?.runId, first.runId, '前置：在途运行应随批次终止被标为中断');
  assert.match(terminated.reason, /人工终止/, '前置：中断原因应是人工终止任务');
  assert.equal(JSON.parse(f_statusText()).status, 'accepted', '终止后条目仍为已接受');

  // 输入：新的批次里条目还没被任何执行者领取就又终止了（出局记录）。
  const recreated = await agent.run(['refine', 'create', '--json']);
  assert.equal(recreated.code, 0, `终止后应能重新创建完善任务：${recreated.err}`);
  const reAborted = await agent.run(['refine', 'abort', '--batch', JSON.parse(recreated.out).batchId, '--json']);
  assert.equal(reAborted.code, 0, `终止新批次应成功：${reAborted.err}`);
  const skipped = f_itemRuns().find(run => run.phase === 'skipped');
  assert.equal(skipped?.batchId, JSON.parse(recreated.out).batchId, '前置：条目应在新的批次里作为剩余项出局，没有被任何执行者领取');
  assert.ok(String(skipped.createdAt) > String(terminated.createdAt), '前置：出局记录应晚于被终止的那一轮（账本能分出先后）');

  // 输入：再次领取同一项——上一轮写入的红灯用例和登记都还在工作区，本轮只补写说明。
  const third = await agent.run(['refine', 'create', '--json']);
  assert.equal(third.code, 0, `出局后应能再次创建完善任务：${third.err}`);
  const next = await agent.run(['refine', 'next', '--by', 'refine-resumed', '--json']);
  assert.equal(next.code, 0, `再次领取完善任务应成功：${next.err}`);
  const run = JSON.parse(next.out);
  assert.equal(run.itemDir, first.itemDir, '再次领取应复用被终止那一轮的条目工作区');
  assert.match(fs.readFileSync(`${run.itemDir}/test-cases.md`, 'utf8'), /testRerefineNewCase/, '被终止那一轮写入的登记应留在工作区');
  fs.appendFileSync(`${run.itemDir}/README.md`, '\n续接后补齐验收条件。\n');
  const done = await agent.run(['refine', 'done', run.runId, '--summary', '续接并补齐分析', '--json']);

  // 预期 1：出局记录不盖过真正被领取过的那一轮——领取前已登记的绿灯不卡回执，上一轮未核验的红灯仍被真实执行。
  assert.equal(done.code, 0, `出局记录不应盖过被终止那一轮领取时的登记：${done.err}`);
  const executions = child.t_calls().filter(call => call.command === 'node' && call.args.includes('--test'));
  assert.equal(executions.length, 1, '被终止那一轮写入、尚未核验的红灯用例应真实执行一次');
  assert.ok(executions[0].args.some(arg => arg.includes(f_REREFINE_CASE.title)), '执行范围必须含被终止那一轮新增但尚未核验的用例');
  assert.ok(executions[0].args.every(arg => !arg.includes(f_IMPLEMENTED_CASE.title)), '执行范围应排除首次领取时就有的绿灯用例');

  // 预期 2：回执完成并自动转入计划（独立落盘事实）。
  assert.equal(JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/refine/runs/${run.runId}/run.json`, 'utf8')).phase, 'done', '核验通过后续接运行才记为 done');
  assert.equal(JSON.parse(f_statusText()).status, 'planned', '开启自动转计划时续接成功同样转入 planned');
});

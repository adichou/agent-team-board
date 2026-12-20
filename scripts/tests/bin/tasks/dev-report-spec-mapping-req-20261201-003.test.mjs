// 开发上报（atb report、批量 run receipt）与只读试运行按提交版本核对 README 规格与用例文档的逐项对应：
// 经 Agent CLI 驱动完整 atb 逻辑，环境数据仅落 lite 内存卷；外部 Node 测试运行器与 ESLint 命令在命令边界承接。
// REQ-20260916-008 第一次交回分析修订（2026-12-04）：SC-01～SC-04 的样例用例文档由「只有引用块」补齐
// 为「引用块 + ##### SC-xx 用例说明块」（装配 f_casesDoc），断言与预期未改——这四条用例测的是既有
// 三项判定与通过路径，样例文档须符合该单新增的「没有专用用例」判定才能维持原预期，依据见
// f_casesDoc 注释。SC-06 / SC-09 调用已被 REQ-20261201-012 移除的 batch create，在 dev 基线就失败，
// 该测试债归 BUG-20261204-001，本单不动。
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

const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dev-report-spec-mapping-')));
const f_ROOT = path.join(f_TEMP, 'project');
// Node 的真实依赖解析同时服务内存项目和与其同级的条目工作区。
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
after(() => { fs.t_unmock(); fs.rmSync(f_TEMP, { recursive: true, force: true }); });
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261201-095';
const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
const f_DOC_REL = `agent-team-board/data/requirements/${f_ID}`;
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_LOCK = `${f_BOARD}/runtime/.locks/${f_ID}.lock`;
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
// REQ-20261211-010 技能重组：开发技能改名为 atb-dev 并按 SKILL/core/v1/v2/tech 分文件，规格映射
// 合同分散在多份文档——按技能目录整体拼接核对（真源随插件分发，进包由 pack 用例验证）。
function f_packSkillText(dirName) {
  let names = [];
  try {
    names = fs.readdirSync(path.join(f_REPOSITORY, 'skills', dirName), { recursive: true });
  } catch {
    return '';
  }
  return names
    .map((name) => String(name).split(path.sep).join('/'))
    .filter((name) => name.toLowerCase().endsWith('.md'))
    .sort()
    .map((name) => {
      try { return fs.readFileSync(path.join(f_REPOSITORY, 'skills', dirName, name), 'utf8'); } catch { return ''; }
    })
    .join('\n');
}
const f_FILE = 'scripts/tests/bin/tasks/sample-req-20261201-095.test.mjs';

// 样本测试文件的导入区：样本用例经真实 CLI 帮助命令取得退出码后断言。
const f_SAMPLE_HEAD = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
`;
// 样本用例目录：title 为用例名，name 为回调方法名。
const f_ANALYSIS_CASE = { title: '分析登记用例', name: 'testAnalysisCase', scene: '分析阶段登记的规格验收' };
const f_DEV_CASE = { title: '开发新增用例', name: 'testDevAddedCase', scene: '开发阶段补充但没有登记的边界验收' };
const f_PLANNED_HISTORY = [{ from: 'accepted', to: 'planned', at: '2026-12-01T01:00:00Z', by: 'human' }];
// 样例条目的带编号规格清单：编号 → 完整规格文字（与 README 规格项逐字一致）。
const f_SPECS = [
  ['SPEC-01', '开发上报核对规格映射。 样例规格甲。'],
  ['SPEC-02', '以提交版本为准。 样例规格乙。'],
  ['SPEC-03', '不通过时拦下上报。 样例规格丙。'],
];
// 样例条目的无编号 README：规格节只有一句话，没有带编号的清单（存量条目形态）。
const f_README_PLAIN = `# 开发上报核对规格映射\n\n## 背景\nAI 开发完成后经 atb report 上报。\n\n## 痛点\n开发上报不核对规格和用例是否逐项对应。\n\n## 规格\n开发上报核对规格映射；不通过时拦下。\n`;
const f_README_NUMBERED = `# 开发上报核对规格映射\n\n## 背景\nAI 开发完成后经 atb report 上报。\n\n## 痛点\n开发上报不核对规格和用例是否逐项对应。\n\n## 规格\n\n${f_SPECS.map(([id, text]) => `- **${id} ${text}**`).join('\n')}\n`;

// 私有：样本用例正文——回调具名，经真实 CLI 帮助命令取得退出码后断言。
function f_sampleCase({ title, name, scene }) {
  return `/** 场景：${scene} */
test('${title}', async function ${name}(t) {
  child.t_mock();
  t_install();
  t.after(() => child.t_unmock());
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '样本断言：帮助命令的退出码应等于用例期望');
});
`;
}

// 私有：外部 Node 测试运行器的输出是环境输入——按名称模式逐个给出样本用例的结果。完善回执的红灯核验
// （异步 spawn，options 无 timeout）把分析登记用例报为断言失败；收口合回验证（spawnSync，options 带
// timeout）在开发完成阶段重跑条目已登记的用例，全部回答通过。
function f_runnerOutput(argv, options = {}) {
  const at = argv.indexOf('--test-name-pattern');
  const names = at === -1 ? [] : argv[at + 1].replace(/^\^\(\?:/, '').replace(/\)\$$/, '').split('|').filter(Boolean);
  const red = Number(options.timeout) > 0 ? new Set() : new Set([f_ANALYSIS_CASE.title]);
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

const f_ref = (method, file = f_FILE) => '```code-ref-js\n' + JSON.stringify({ path: file, method }) + '\n```';
// 私有：样例条目的用例文档——按规格清单逐项列出同编号条目、完整规格文字，以及一个用例引用和
// 它的「##### SC-数字」用例说明块（写在 #### 正常流程子小节下，与真实文档形态一致）。
// 修订依据（REQ-20260916-008 第一次交回分析，2026-12-04）：该单在规格映射判定里新增「没有专用
// 用例」——规格条目只有引用块、没有任何 ##### SC-xx 说明块时拦下上报。本文件 SC-01～SC-04 的
// 样例文档原本只有引用块，旧预期（上报通过、或只报旧三类映射问题）与新判定不可两全；这四条
// 用例的本意是回归既有三项判定与通过路径，不为「只有引用块也放行」背书，因此不改断言，改为
// 在这里给每个有用例引用的规格补一个说明块，让样例文档符合新规格后维持原预期。「只有引用块
// 被拦下」的新行为由本单之外的用例文件 spec-mapping-no-dedicated-case-req-20260916-008.test.mjs
// 覆盖。withRef = false 的条目（SC-03「没有用例引用」变体）保持既无引用也无说明块的形态——
// 「没有专用用例」判定以有用例引用为前提，该变体不受新判定影响。
function f_casesDoc(entries) {
  const body = entries.map(([id, text, withRef = true]) => {
    const head = `### ${id} ${text}\n\n${text}\n\n${withRef ? f_ref(f_ANALYSIS_CASE.name) : ''}`;
    const scBlock = withRef ? `\n\n#### 正常流程\n\n##### SC-${id.split('-')[1]} ${id} 的专用用例\n\n验证 ${id} 的规格（样本断言：帮助命令的退出码）。\n` : '';
    return (head + scBlock).trim() + '\n';
  });
  return `# 测试用例 — ${f_ID}\n\n## 具体用例\n\n${body.join('\n')}`;
}
// 私有：读回条目状态文件的原文（用于比对上报前后是否被改写）。
function f_statusText() { return fs.readFileSync(f_STATUS, 'utf8'); }
// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段）。
async function f_worktreeOf(agent) {
  return (await agent.json(['show', f_ID])).worktree;
}
// 私有：工作区里该条目的条目目录——开发期间的用例文档改动写在这里。
const f_worktreeDoc = (worktreePath) => path.join(worktreePath, f_DOC_REL);
// 私有：来源分支（dev）当前提交哈希——核对被拦下的上报不移动来源分支。
const f_devHead = (git) => git.i_run(['rev-parse', 'dev']).stdout.trim();
// 私有：反馈里逐条列出的规格问题行（以「规格」或「用例文档」开头的原因行），用于比对试运行与正式上报的清单。
const f_problemLines = (text) => text.split('\n').map(line => line.trim()).filter(line => /^(规格|用例文档|README)/.test(line));

// 私有：认领条目并返回工作区路径（前置断言认领成功）。owner 默认 dev-test；批量开发时传批次属主——
// 批量领取（batch next）后项目实施互斥锁归批次属主（REQ-20260906-002），同一属主认领才放行。
async function f_claim(agent, owner = 'dev-test') {
  const claimed = await agent.run(['claim', f_ID, '--by', owner]);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  const worktree = await f_worktreeOf(agent);
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径');
  return worktree.path;
}

// 私有：装配独立项目并返回 Agent 与 Git 观测句柄。lint 配置原样取自仓库；readme / cases 为条目文档原文。
function f_world(t, { readme = f_README_NUMBERED, cases = f_casesDoc(f_SPECS) } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_boundaryCommand);
  // 样例世界的 npm 边界：收口合回验证按项目清单的 lint 入口执行「npm run lint」，样例项目照常通过；其余 npm 调用一律失败。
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
  // 样例清单：依赖等字段取自仓库清单；命令入口声明样例自己的桩入口 scripts/atb.mjs。
  // name 覆盖为非 ATB 名字（BUG-20261218-018 适配）：避免被构建同源校验判成 ATB 构建本体、合回被拒。
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), name: 'fixture-sample-project', bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/${f_FILE}`, f_SAMPLE_HEAD + f_sampleCase(f_ANALYSIS_CASE));
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(f_STATUS, JSON.stringify({ id: f_ID, status: 'planned', title: '开发上报核对规格映射', createdAt: '2026-12-01T00:00:00Z', history: f_PLANNED_HISTORY }));
  fs.writeFileSync(`${f_DOC}/README.md`, readme);
  fs.writeFileSync(`${f_DOC}/test-cases.md`, cases);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data', f_FILE]);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git };
}

// 私有：被拦下的上报不得产生任何副作用——不写报告、不改状态、不释放认领锁、来源分支不新增提交。
function f_assertBlockedWithoutSideEffects({ result, worktreePath, statusBefore, devHeadBefore, devCommitsBefore, git }) {
  assert.notEqual(result.code, 0, '映射不一致时上报必须被拦下');
  assert.equal(fs.existsSync(`${f_DOC}/test-report.md`), false, '被拦下时不得在看板目录写报告');
  assert.equal(fs.existsSync(`${f_worktreeDoc(worktreePath)}/test-report.md`), false, '被拦下时不得在工作区写报告');
  assert.equal(f_statusText(), statusBefore, '被拦下时不得改写条目状态文件');
  assert.equal(fs.existsSync(f_LOCK), true, '被拦下时不得释放认领锁');
  assert.equal(f_devHead(git), devHeadBefore, '被拦下时来源分支提交哈希应保持不变');
  assert.equal(git.i_log().length, devCommitsBefore, '被拦下时不得触发收口提交');
}

/**
 * 场景：SC-01 规格都有对应用例时上报通过并说明映射核对结果，从 Agent CLI 上报。
 * 输入：【Git】已分析入库的条目，README 三项规格在用例文档都有同编号条目与用例引用；【命令】atb claim 后 atb report。
 * 预期：上报成功；先说明用例登记检查通过，再说明规格映射核对通过且三项规格均有对应用例；报告与状态照常写入。
 * 单号：REQ-20261201-003。
 */
test('SC-01 规格都有对应用例时上报通过并说明映射核对结果', async function testCompleteMappingPassesReport(t) {
  // 输入：SPEC-01，认领后不改文档，直接上报。
  const { agent, git } = f_world(t);
  const worktreePath = await f_claim(agent);
  const reported = await agent.run(['report', f_ID, '--summary', '开发完成']);

  // 预期 1：上报成功，两项检查都说明结果，且登记检查在前、映射核对在后。
  assert.equal(reported.code, 0, `规格映射齐全时上报应成功：${reported.err}`);
  const text = reported.out + reported.err;
  assert.match(text, /用例登记检查通过/, '现有用例登记检查的反馈应保留');
  assert.match(text, /规格映射核对通过/, '上报成功时应说明规格映射核对通过');
  assert.match(text, /README 3 项规格均有对应用例/, '应说明 README 里每项规格都有对应用例');
  assert.ok(text.indexOf('用例登记检查通过') < text.indexOf('规格映射核对通过'), '用例登记检查应先于规格映射核对输出');
  // 预期 2：上报成功后报告与状态照常写入，认领锁释放。
  assert.match(fs.readFileSync(`${f_DOC}/test-report.md`, 'utf8'), /开发完成/, '上报成功后应写入测试报告');
  assert.equal(JSON.parse(f_statusText()).lastReport?.summary, '开发完成', '上报成功后条目应记录本次上报');
  assert.equal(fs.existsSync(f_LOCK), false, '上报成功后应按原规则释放认领锁');
  assert.ok(git.i_log().length > 1, '上报成功后系统应收口提交');
});

/**
 * 场景：SC-02 README 多项规格只映射一项时上报被拦下，从 Agent CLI 上报。
 * 输入：【Git】已分析入库的条目；【命令】atb claim 后把用例文档改成只有 SPEC-01 一个条目，再 atb report。
 * 预期：上报非零退出，反馈点名 SPEC-02、SPEC-03 缺映射并提示补齐后重新上报；不进入待测试、不产生收口提交、来源分支哈希不变；条目分支上保留本轮文档提交，反馈注明该提交。
 * 单号：REQ-20261201-003。
 */
test('SC-02 README 多项规格只映射一项时上报被拦下', async function testPartiallyMappedCasesDocBlocksReport(t) {
  // 输入：SPEC-01 / SPEC-02 / SPEC-03，认领后用例文档只保留 SPEC-01 的条目。
  const { agent, git } = f_world(t);
  const worktreePath = await f_claim(agent);
  const casesFile = `${f_worktreeDoc(worktreePath)}/test-cases.md`;
  const wtGit = i_gitFace(worktreePath);
  const headBefore = wtGit.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const devHeadBefore = f_devHead(git);
  const devCommitsBefore = git.i_log().length;
  const statusBefore = f_statusText();
  fs.writeFileSync(casesFile, f_casesDoc([f_SPECS[0]]));
  const blocked = await agent.run(['report', f_ID, '--summary', '开发完成']);
  const text = blocked.out + blocked.err;

  // 预期 1：拦下上报，逐条点名缺失的规格编号，只列真正缺失的项。
  assert.match(text, /规格映射核验未通过/, '反馈应说明规格映射核验未通过');
  assert.match(text, /规格 SPEC-02 在用例文档没有对应条目/, '反馈应点名 SPEC-02 缺映射');
  assert.match(text, /规格 SPEC-03 在用例文档没有对应条目/, '反馈应点名 SPEC-03 缺映射');
  assert.doesNotMatch(text, /规格 SPEC-01 /, '已有对应条目的 SPEC-01 不应被列为问题');
  assert.match(text, /以 README 规格为准补齐用例文档后重新上报/, '反馈应提示以 README 为准补齐后重新上报');

  // 预期 2：拦下不产生上报副作用，也不触发收口提交。
  f_assertBlockedWithoutSideEffects({ result: blocked, worktreePath, statusBefore, devHeadBefore, devCommitsBefore, git });

  // 预期 3：条目分支上保留本轮文档提交，反馈注明的提交就是它。
  const landed = wtGit.i_log().at(-1);
  assert.notEqual(wtGit.i_run(['rev-parse', 'HEAD']).stdout.trim(), headBefore, '核对前应先把本轮条目文档提交到条目分支');
  assert.ok(landed.paths.includes(`${f_DOC_REL}/test-cases.md`), '条目分支上的新提交应包含用例文档');
  assert.match(text, new RegExp(`条目分支提交 ${landed.hash.slice(0, 7)}`), '反馈应注明核对所用的条目分支提交');
});

/**
 * 场景：SC-03 四种映射问题各自被拦下且原因准确，从 Agent CLI 上报。
 * 输入：【Git】已分析入库的条目；【命令】atb claim 后依次把用例文档改成多出不存在的编号、同一编号重复、规格文字与 README 不一致、有对应条目但没有用例引用，各 atb report 一次。
 * 预期：四次上报都非零退出，反馈分别给出对应原因，不误报其他规格；每次都不写报告、不触发收口提交。
 * 单号：REQ-20261201-003。
 */
test('SC-03 四种映射问题各自被拦下且原因准确', async function testEachMappingProblemIsReported(t) {
  // 输入：SPEC-03，四种不一致形态各构造一次用例文档。
  const { agent, git } = f_world(t);
  const worktreePath = await f_claim(agent);
  const casesFile = `${f_worktreeDoc(worktreePath)}/test-cases.md`;
  const devCommitsBefore = git.i_log().length;
  const variants = [
    { name: '多出不存在的编号', doc: `${f_casesDoc(f_SPECS)}\n### SPEC-09 不在清单里的规格。\n\n不在清单里的规格。\n\n${f_ref(f_ANALYSIS_CASE.name)}\n`, problem: /用例文档的规格编号 SPEC-09 不在 README 规格清单中/, clean: /SPEC-0[123] / },
    { name: '同一编号重复', doc: `${f_casesDoc(f_SPECS)}\n${f_casesDoc([f_SPECS[1]])}`, problem: /用例文档规格编号重复：SPEC-02/, clean: /README 规格清单编号重复/ },
    { name: '规格文字不一致', doc: f_casesDoc([f_SPECS[0], f_SPECS[1], ['SPEC-03', '不通过时拦下上报。 样例规格丙（被改写）。']]), problem: /规格 SPEC-03 的完整规格文字与用例文档不一致/, clean: /规格 SPEC-0[12] / },
    { name: '没有用例引用', doc: f_casesDoc([f_SPECS[0], f_SPECS[1], [f_SPECS[2][0], f_SPECS[2][1], false]]), problem: /规格 SPEC-03 没有用例引用/, clean: /规格 SPEC-0[12] / },
  ];
  for (const variant of variants) {
    fs.writeFileSync(casesFile, variant.doc);
    const blocked = await agent.run(['report', f_ID, '--summary', `开发完成：${variant.name}`]);
    const text = blocked.out + blocked.err;

    // 预期：该形态的原因被准确列出，其他规格不被误报；不写报告、不触发收口提交。
    assert.notEqual(blocked.code, 0, `${variant.name}时上报必须被拦下`);
    assert.match(text, variant.problem, `${variant.name}：反馈应给出对应原因`);
    assert.doesNotMatch(text, variant.clean, `${variant.name}：不应把其他规格列为问题`);
    assert.equal(fs.existsSync(`${f_DOC}/test-report.md`), false, `${variant.name}：不得写入测试报告`);
    assert.equal(git.i_log().length, devCommitsBefore, `${variant.name}：不得触发收口提交`);
  }
});

/**
 * 场景：SC-04 补齐用例文档后重新上报读取新提交并通过，从 Agent CLI 上报。
 * 输入：【Git】已分析入库的条目；【命令】atb claim 后用例文档只保留 SPEC-01，atb report 被拦下；补齐三项后再次 atb report。
 * 预期：第二次上报成功并说明规格映射核对通过；进入待测试、释放认领锁、自动收口，来源分支上的用例文档是补齐后的版本。
 * 单号：REQ-20261201-003。
 */
test('SC-04 补齐用例文档后重新上报读取新提交并通过', async function testFixedMappingPassesFromNewCommit(t) {
  // 输入：SPEC-04，先缺两项映射被拦下，再补齐后用同一认领重新上报。
  const { agent, git } = f_world(t);
  const worktreePath = await f_claim(agent);
  const casesFile = `${f_worktreeDoc(worktreePath)}/test-cases.md`;
  const devHeadBefore = f_devHead(git);
  fs.writeFileSync(casesFile, f_casesDoc([f_SPECS[0]]));
  const blocked = await agent.run(['report', f_ID, '--summary', '开发完成']);
  assert.notEqual(blocked.code, 0, '缺映射的首次上报应被拦下');
  assert.equal(f_devHead(git), devHeadBefore, '被拦下时来源分支提交哈希应与认领后相同');
  const fixedDoc = f_casesDoc(f_SPECS);
  fs.writeFileSync(casesFile, fixedDoc);
  const reported = await agent.run(['report', f_ID, '--summary', '开发完成']);

  // 预期 1：重新上报成功，按新提交复核通过。
  assert.equal(reported.code, 0, `补齐后重新上报应成功：${reported.err}`);
  assert.match(reported.out + reported.err, /规格映射核对通过/, '补齐后应说明规格映射核对通过');
  // 预期 2：进入待测试、释放认领锁、自动收口，收口后来源分支上的用例文档是补齐后的版本。
  assert.equal(JSON.parse(f_statusText()).lastReport?.summary, '开发完成', '补齐后条目应记录本次上报');
  assert.equal(fs.existsSync(f_LOCK), false, '补齐后上报成功应释放认领锁');
  assert.equal(git.i_run(['show', `dev:${f_DOC_REL}/test-cases.md`]).stdout, fixedDoc, '来源分支上的用例文档应是补齐后的版本');
  assert.ok(git.i_log().some(c => c.subject.startsWith('doc:') && c.subject.includes(f_ID) && c.paths.includes(`${f_DOC_REL}/test-cases.md`)), '系统收口应把补齐后的用例文档提交到 doc 组');
});

/**
 * 场景：SC-05 用例登记检查先不通过时不进入映射核对，从 Agent CLI 上报。
 * 输入：【Git】已分析入库的条目；【命令】atb claim 后新增一个不登记的开发用例，同时把用例文档改成只有 SPEC-01，atb report；补登记后再次 atb report。
 * 预期：首次上报非零退出；反馈是用例登记检查未通过并列出未登记用例，不出现规格映射问题；补登记后再次上报才被映射核对拦下并点名缺失的规格。
 * 单号：REQ-20261201-003。
 */
test('SC-05 用例登记检查先不通过时不进入映射核对', async function testRegistrationCheckRunsBeforeMappingCheck(t) {
  // 输入：SPEC-01-1，登记检查与映射核对同时不通过。
  const { agent } = f_world(t);
  const worktreePath = await f_claim(agent);
  fs.appendFileSync(`${worktreePath}/${f_FILE}`, f_sampleCase(f_DEV_CASE));
  fs.writeFileSync(`${f_worktreeDoc(worktreePath)}/test-cases.md`, f_casesDoc([f_SPECS[0]]));
  const blocked = await agent.run(['report', f_ID, '--summary', '开发完成']);
  const text = blocked.out + blocked.err;

  // 预期：只给出登记检查的结果，映射核对不执行。
  assert.notEqual(blocked.code, 0, '登记检查不通过时上报必须被拦下');
  assert.match(text, /用例登记检查未通过/, '反馈应说明用例登记检查未通过');
  assert.match(text, /开发新增用例/, '反馈应列出未登记的开发新增用例');
  assert.doesNotMatch(text, /规格映射/, '登记检查先不通过时不应输出映射核对结果');
  assert.equal(fs.existsSync(`${f_DOC}/test-report.md`), false, '被拦下时不得写入测试报告');

  // 输入：补登记开发新增用例后，用例文档仍然缺映射，再次上报。
  fs.appendFileSync(`${f_worktreeDoc(worktreePath)}/test-cases.md`, `\n${f_ref(f_DEV_CASE.name)}\n`);
  const stillBlocked = await agent.run(['report', f_ID, '--summary', '开发完成']);

  // 预期：登记检查通过后才轮到映射核对，此时点名缺失的规格。
  assert.notEqual(stillBlocked.code, 0, '登记补齐后映射不一致仍应被拦下');
  assert.match(stillBlocked.out + stillBlocked.err, /规格 SPEC-02 在用例文档没有对应条目/, '登记检查通过后应输出映射核对的缺失编号');
});

/**
 * 场景：SC-06 批量开发的上报与回执都核对规格映射，从 Agent CLI 上报并交回执。
 * 输入：【Git】已计划条目；【命令】atb batch create、batch next、以批次属主身份 claim 后用例文档只保留 SPEC-01，report --run；补齐后重新 report --run；再删掉 SPEC-03 并 run receipt；补齐后再 run receipt。
 * 预期：缺映射时上报与回执都非零退出，回执不记 reported、不自动提交；补齐后上报与回执成功。
 * 单号：REQ-20261201-003。
 */
test('SC-06 批量开发的上报与回执都核对规格映射', async function testBatchReportAndReceiptCheckMapping(t) {
  // 输入：SPEC-01，批量开发领取并以批次属主身份认领条目，用例文档只映射了 SPEC-01 就上报。
  // 批量领取后实施互斥锁归批次属主 dev-batch，认领要用同一个属主，否则被互斥拦下（REQ-20260906-002）。
  const { agent, git } = f_world(t);
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 batch create。
  const next = await agent.run(['loop', 'next', '--by', 'dev-batch', '--json']);
  assert.equal(next.code, 0, `loop 领取应成功：${next.err}`);
  const run = JSON.parse(next.out);
  assert.equal(run.itemId, f_ID, '批量领取应拿到样例条目');
  const worktreePath = await f_claim(agent, 'dev-batch');
  const casesFile = `${f_worktreeDoc(worktreePath)}/test-cases.md`;
  const runFile = `${f_BOARD}/runtime/dispatch/runs/${run.runId}/run.json`;
  fs.writeFileSync(casesFile, f_casesDoc([f_SPECS[0]]));
  const blockedReport = await agent.run(['report', f_ID, '--summary', '批量开发完成', '--run', run.runId]);

  // 预期 1：批量开发的上报同样被拦下，点名缺失的规格，不写报告。
  assert.notEqual(blockedReport.code, 0, '批量开发缺映射时上报必须被拦下');
  assert.match(blockedReport.out + blockedReport.err, /规格 SPEC-02 在用例文档没有对应条目/, '批量上报的失败反馈应点名缺失的规格');
  assert.equal(fs.existsSync(`${f_worktreeDoc(worktreePath)}/test-report.md`), false, '批量上报被拦下时不得写入测试报告');

  // 输入：补齐后重新上报；随后在上报与回执之间又删掉 SPEC-03 的映射。
  fs.writeFileSync(casesFile, f_casesDoc(f_SPECS));
  const reported = await agent.run(['report', f_ID, '--summary', '批量开发完成', '--run', run.runId]);
  assert.equal(reported.code, 0, `补齐后批量上报应成功：${reported.err}`);
  assert.match(reported.out, /规格映射核对通过/, '补齐后批量上报应说明规格映射核对通过');
  const reportFile = `${f_worktreeDoc(worktreePath)}/test-report.md`;
  const savedReport = fs.readFileSync(reportFile, 'utf8');
  const devCommitsBefore = git.i_log().length;
  fs.writeFileSync(casesFile, f_casesDoc([f_SPECS[0], f_SPECS[1]]));
  const receiptArgs = ['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md'];
  const blockedReceipt = await agent.run(receiptArgs);

  // 预期 2：回执拦下，运行不记 reported、不自动提交，原报告保留。
  assert.notEqual(blockedReceipt.code, 0, '回执发现映射不一致时必须拒绝');
  assert.match(blockedReceipt.out + blockedReceipt.err, /规格 SPEC-03 在用例文档没有对应条目/, '回执的失败反馈应点名缺失的规格');
  assert.notEqual(JSON.parse(fs.readFileSync(runFile, 'utf8')).phase, 'reported', '被拒绝的回执不得把运行记为 reported');
  assert.equal(JSON.parse(fs.readFileSync(runFile, 'utf8')).autoCommit, undefined, '被拒绝的回执不得自动提交');
  assert.equal(fs.readFileSync(reportFile, 'utf8'), savedReport, '回执被拦后原报告应原样保留');
  assert.equal(git.i_log().length, devCommitsBefore, '回执被拦后不得执行收口提交');

  // 输入：补齐后用同一运行重新交回执。
  fs.writeFileSync(casesFile, f_casesDoc(f_SPECS));
  const received = await agent.run(receiptArgs);

  // 预期 3：补齐后回执成功，运行记为 reported。
  assert.equal(received.code, 0, `补齐后原回执应成功：${received.err}`);
  assert.equal(JSON.parse(fs.readFileSync(runFile, 'utf8')).phase, 'reported', '补齐后运行应记为 reported');
});

/**
 * 场景：SC-07 README 没有编号规格的条目上报不受影响并注明未核对，从 Agent CLI 试运行并上报。
 * 输入：【Git】已分析入库的存量条目，README 规格节没有编号清单；【命令】atb claim 后先 atb report --dry-run，再 atb report。
 * 预期：试运行与正式上报都成功并注明「README 无编号规格，未做规格映射核对」，不显示映射核对通过；上报照常写入报告。
 * 单号：REQ-20261201-003。
 */
test('SC-07 README 没有编号规格的条目上报不受影响并注明未核对', async function testUnnumberedReadmeSkipsMappingWithNotice(t) {
  // 输入：SPEC-05 / SPEC-06-1，存量条目的 README 没有带编号的规格清单。
  const { agent } = f_world(t, { readme: f_README_PLAIN, cases: `# 测试用例 — ${f_ID}\n\n## 具体用例\n\n### SPEC 样本\n\n#### SC 样本用例\n\n样本说明。\n\n${f_ref(f_ANALYSIS_CASE.name)}\n` });
  await f_claim(agent);
  const dry = await agent.run(['report', f_ID, '--dry-run']);
  const reported = await agent.run(['report', f_ID, '--summary', '存量条目上报']);

  // 预期：试运行与正式上报都注明未做映射核对，不显示核对通过；上报照常成功。
  for (const [name, result] of [['试运行', dry], ['正式上报', reported]]) {
    const text = result.out + result.err;
    assert.equal(result.code, 0, `${name}：无编号规格的条目不应被拦下：${result.err}`);
    assert.match(text, /README 无编号规格，未做规格映射核对/, `${name}：应注明未做规格映射核对`);
    assert.doesNotMatch(text, /规格映射核对通过/, `${name}：未核对不得显示为核对通过`);
  }
  assert.equal(JSON.parse(f_statusText()).lastReport?.summary, '存量条目上报', '无编号规格的条目上报应照常记录');
});

/**
 * 场景：SC-08 试运行列出映射问题且不产生任何副作用，从 Agent CLI 试运行上报。
 * 输入：【Git】已分析入库的条目；【命令】atb claim 后用例文档只保留 SPEC-01，先 atb report --dry-run，再 atb report。
 * 预期：试运行非零退出，列出的问题行与正式上报被拦下时相同；不写报告、不改状态、不动认领锁、不提交（来源分支与条目分支都不新增提交）。
 * 单号：REQ-20261201-003。
 */
test('SC-08 试运行列出映射问题且不产生任何副作用', async function testDryRunListsMappingProblemsWithoutSideEffects(t) {
  // 输入：SPEC-06 / SPEC-06-1，缺两项映射，先试运行再正式上报。
  const { agent, git } = f_world(t);
  const worktreePath = await f_claim(agent);
  const wtGit = i_gitFace(worktreePath);
  fs.writeFileSync(`${f_worktreeDoc(worktreePath)}/test-cases.md`, f_casesDoc([f_SPECS[0]]));
  const statusBefore = f_statusText();
  const devHeadBefore = f_devHead(git);
  const devCommitsBefore = git.i_log().length;
  const wtHeadBefore = wtGit.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const dry = await agent.run(['report', f_ID, '--dry-run']);

  // 预期 1：试运行非零退出，并逐条列出缺失的规格编号。
  assert.notEqual(dry.code, 0, '存在映射问题时试运行应非零退出');
  assert.match(dry.out + dry.err, /规格 SPEC-02 在用例文档没有对应条目/, '试运行应点名 SPEC-02 缺映射');
  // 预期 2：试运行只读——不写报告、不改状态、不动认领锁，来源分支与条目分支都不新增提交。
  assert.equal(fs.existsSync(`${f_DOC}/test-report.md`), false, '试运行不得在看板目录写报告');
  assert.equal(fs.existsSync(`${f_worktreeDoc(worktreePath)}/test-report.md`), false, '试运行不得在工作区写报告');
  assert.equal(f_statusText(), statusBefore, '试运行不得改写条目状态文件');
  assert.equal(fs.existsSync(f_LOCK), true, '试运行不得释放认领锁');
  assert.equal(f_devHead(git), devHeadBefore, '试运行不得移动来源分支');
  assert.equal(git.i_log().length, devCommitsBefore, '试运行不得产生收口提交');
  assert.equal(wtGit.i_run(['rev-parse', 'HEAD']).stdout.trim(), wtHeadBefore, '试运行不得向条目分支提交文档');

  // 预期 3：正式上报被拦下时列出的问题行与试运行相同。
  const blocked = await agent.run(['report', f_ID, '--summary', '开发完成']);
  assert.notEqual(blocked.code, 0, '正式上报应同样被拦下');
  assert.deepEqual(f_problemLines(dry.out + dry.err), f_problemLines(blocked.out + blocked.err), '试运行与正式上报应列出相同的问题行');
});

/**
 * 场景：SC-09 开发指引说明上报会核对规格映射，经真实 CLI 创建、领取开发任务并读取交付技能。
 * 输入：【文件】已计划条目；【命令】atb batch create、batch next，读取执行规范文件与 atb-dev 技能。
 * 预期：主调度提示词、开发执行规范与 atb-dev 技能都写明：开发上报会核对规格映射，不通过会列出编号，补齐后重新上报；开发阶段新增或修改 README 规格同样要有用例对应。
 * 单号：REQ-20261201-003。
 */
test('SC-09 开发指引说明上报会核对规格映射', async function testDevGuidanceDescribesReportMappingCheck(t) {
  // 输入：SPEC-07，读取真实 batch create 的提示词、batch next 返回的执行规范文件与 atb-dev 技能（REQ-20261211-010 技能重组后按 atb-dev 目录整体核对）。
  const { agent } = f_world(t);
  // REQ-20261201-012：调度提示词入口为 atb loop prompt（映射合同在提示词的 litenvi 指引里）。
  const promptResult = await agent.run(['loop', 'prompt', '--json']);
  assert.equal(promptResult.code, 0, `读取开发调度提示词应成功：${promptResult.err}`);
  const prompt = JSON.parse(promptResult.out).prompt;
  const skill = f_packSkillText('atb-dev');

  // 预期：真正交付给开发执行者的文字都说明上报核对规格映射及补齐重报的办法。
  for (const [name, text] of [['开发调度提示词', prompt], ['atb-dev 技能', skill]]) {
    assert.match(text, /上报[\s\S]{0,80}规格映射/, `${name}应说明开发上报会核对规格映射`);
    assert.match(text, /补齐[\s\S]{0,60}重新上报/, `${name}应说明补齐后重新上报`);
    assert.match(text, /(新增|修改)[\s\S]{0,30}README[\s\S]{0,20}规格|README[\s\S]{0,20}规格[\s\S]{0,40}(新增|修改)/, `${name}应说明开发阶段新增或修改 README 规格同样要有用例对应`);
  }
});

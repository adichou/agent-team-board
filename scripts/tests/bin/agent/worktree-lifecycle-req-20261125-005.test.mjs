// REQ-20261125-005 独立工作区（git worktree）生命周期的命令行黑盒用例：认领创建工作区、在工作区开发、
// 收口合回 dev、停放、交回分析与驳回后重建。atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的
// bin 声明），Git 走内存 Git（支持 worktree），项目数据只落 lite 内存卷。
// 被测项目刻意使用不含 litenvi-node 的清单：本单验证的是与依赖无关的 Git 工作区流程，不把用例登记等
// litenvi 专属门槛混进来。工作区路径一律取自产品接口（atb show --json 的 worktree 字段），不写死目录约定。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-worktree-life-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 工作区存放根的 node_modules 链接（工作区布局的依赖解析路径）同样走真实盘：atb 安装检查沿源码
// 目录逐级向上核对依赖，须能透过链接读到看板目录那份 node_modules（主仓布局无此路径，不受影响）。
const f_STORAGE_NODE_MODULES = path.join(path.dirname(f_REPOSITORY), 'node_modules');
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID_A = 'REQ-20261008-001';
const f_ID_B = 'REQ-20261008-002';
const f_ID_C = 'REQ-20261008-003';
const f_FIX_JS = 'export const fix = 1;\n';
const f_WORKTREE_HINT = '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目在仓库里的相对目录（看板数据区）。
const f_itemRel = (id) => `agent-team-board/data/requirements/${id}`;
// 私有：条目状态文件与认领锁文件（运行数据始终在看板目录，不进工作区）。
const f_statusFile = (id) => `${f_BOARD}/runtime/status/${id}.json`;
const f_lockFile = (id) => `${f_BOARD}/runtime/.locks/${id}.lock`;
// 私有：批量运行的运行账本。
const f_runFile = (runId) => `${f_BOARD}/runtime/dispatch/runs/${runId}/run.json`;

function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// 私有：读条目状态（独立于命令回显的落盘事实）。
function f_state(id) {
  return f_readJson(f_statusFile(id));
}

// 私有：条目夹具——条目目录里的三份文档由装配写入；文案刻意不含界面关键词，避免触发界面演示门槛。
function f_item(id, status = 'planned') {
  const title = `独立工作区示例 ${id}`;
  return {
    id,
    status,
    title,
    readme: `# ${id} ${title}\n\n## 背景\n\n这是一条用于验证独立工作区流程的示例需求，说明文字足够长。\n\n## 痛点\n\n现有流程把所有改动混在同一份目录里，说明文字足够长。\n\n## 规格\n\n认领后在独立工作区里开发，收口后合回主开发分支，说明文字足够长。\n`,
  };
}

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：在指定 Git 工作目录（看板目录或工作区）里执行 Git 命令，返回原始结果。
function f_gitAt(cwd, argv) {
  return child.spawnSync('git', argv, { cwd, encoding: 'utf8' });
}

// 私有：dev 上主题带该单号的提交，按时间升序。
function f_commitsOf(git, id) {
  return git.i_log().filter((commit) => commit.subject.includes(id));
}

// 私有：条目目录里某份报告相对仓库根的路径（BUG-20261128-001：合回后复验阶段留痕的两份报告）。
function f_reportRel(id, fileName) {
  return `${f_itemRel(id)}/${fileName}`;
}

// 私有：把重试后的提交分成「重试前已有的那一段」和「其后新增的」两段，是否原样保留由用例自己断言
//（BUG-20261128-001：重试不得重复合回，但内容变化的报告允许再留痕，不能再拿整表相等当判据）。
function f_splitAfter(git, id, before) {
  const all = f_commitsOf(git, id);
  return { kept: all.slice(0, before.length), added: all.slice(before.length) };
}

// 私有：让主工作区里下一次提交指定文件的 Git 命令返回给定错误，只命中一次，模拟留痕提交被 Git 拒绝。
function f_failNextCommit(t, fileRel, stderr) {
  let armed = true;
  t.after(() => mgr.command('git').t_onRun(null));
  mgr.command('git').t_onRun((call) => {
    if (!armed || call.options.cwd !== f_ROOT || call.argv[0] !== 'commit' || !call.argv.includes(fileRel)) return undefined;
    armed = false;
    return { status: 128, stdout: '', stderr };
  });
}

// 私有：经真实命令重试已合回条目的收口，返回命令输出的 JSON 结果；是否成功由用例自己断言。
async function f_retryCleanup(agent, id) {
  const result = await agent.run(['worktree-cleanup', id, '--json']);
  return JSON.parse(result.out);
}

// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段；规格约定没有工作区时为 null）。
async function f_worktreeOf(agent, id) {
  return (await agent.json(['show', id])).worktree;
}

// 私有：装配一个独立项目：内存卷里的看板目录、若干条目、基线文件，以及 dev 上的一笔基线提交。
// files 为进入基线提交的文件（相对项目根）；git 为 false 时不建仓库（非 git 项目）；
// autoPlan 打开「完善完成后自动转入计划」。
function f_world(t, { items = [f_item(f_ID_A)], files = {}, git: withGit = true, autoPlan = false } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT, f_STORAGE_NODE_MODULES] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  // 项目自己的依赖目录：工作区上一级的依赖链接应指向它（SPEC-01，BUG-20261212-011 起链接在工作区上一级）。
  // REQ-20261212-001：开发并发度缺省为 3（并发模式，上报不再当场合回）；本文件验证的是并发度 = 1 的
  // 现行单在途流程（REQ-20261201-012 / REQ-20261125-005），样例项目显式固定为 1，缺省值变化不影响这些用例。
  f_write(f_ROOT, 'agent-team-board/runtime/dispatch/settings.json', JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
  f_write(f_ROOT, 'node_modules/.keep', '');
  for (const it of items) {
    f_write(f_ROOT, `${f_itemRel(it.id)}/README.md`, it.readme);
    f_write(f_ROOT, `${f_itemRel(it.id)}/design.md`, `# 设计 — ${it.id}\n\n示例设计说明。\n`);
    f_write(f_ROOT, `${f_itemRel(it.id)}/test-cases.md`, `# 测试用例 — ${it.id}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
    fs.writeFileSync(f_statusFile(it.id), JSON.stringify({
      id: it.id, type: 'requirement', title: it.title, status: it.status, parent: null, owner: null,
      createdAt: '2026-11-26T00:00:00.000Z', updatedAt: '2026-11-26T00:00:00.000Z',
      agentCompletedAt: null, lastReport: null, history: [],
    }));
  }
  if (autoPlan) {
    fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  }
  for (const [rel, text] of Object.entries(files)) f_write(f_ROOT, rel, text);
  const gitFace = i_gitFace(f_ROOT);
  if (withGit) {
    fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
    gitFace.i_run(['init', '-b', 'dev']);
    gitFace.i_run(['add', '-A', '--', '.']);
    gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  }
  // 人工终端：接受、置计划、确认完成、答复待决策并复工等人工专属操作经它直接执行命令，不经宿主工具
  //（REQ-20261130-002：这些操作由人在终端完成，不属于 Agent 行为）。
  const human = i_createHumanTerminal({ projectRoot: f_ROOT });
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), human, git: gitFace };
}

/**
 * 场景：SC-01 认领即创建独立工作区。
 * 输入：【Git】dev 上有一笔基线提交、看板目录干净；【命令】atb claim、atb show。
 * 预期：工作区出现在看板目录之外、目录名是条目编号，起点是 dev 最新提交，依赖链接建在工作区上一级（工作区存放根）并指向看板目录的那一份，工作区内不再出现 node_modules；看板目录的 Git 状态不变。
 * 单号：REQ-20261125-005（预期 4 口径随 BUG-20261212-011 修订：链接移出工作区）。
 */
test('SC-01 认领即创建独立工作区', async function testClaimCreatesSeparateWorktree(t) {
  const { agent, git } = f_world(t);
  // 输入：记下基线后认领
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const statusBefore = git.i_run(['status', '--porcelain']).stdout;
  const claim = await agent.run(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(claim.code, 0, `认领应成功：${claim.err || claim.out}`);
  // 预期 1：详情给出工作区路径与状态，认领输出说明工作区位置
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  assert.match(claim.out, /工作区：\S+/, '认领输出应多打印一行「工作区：<路径>」');
  assert.equal(worktree.state, 'active', '刚创建的工作区应是在途');
  // 预期 2：位置与命名——在看板目录之外，目录名是条目编号，目录真实存在
  const wt = worktree.path;
  assert.equal(path.basename(wt), f_ID_A, '工作区目录名应是条目编号');
  assert.equal(path.relative(f_ROOT, wt).startsWith('..'), true, '工作区应在看板目录之外');
  assert.equal(fs.existsSync(wt), true, '工作区目录应真实存在');
  // 预期 3：是本仓库的工作区，起点是认领前的 dev 提交
  assert.equal(path.resolve(f_gitAt(wt, ['rev-parse', '--show-toplevel']).stdout.trim()), path.resolve(wt), '工作区应是本仓库的一个 git worktree');
  assert.equal(f_gitAt(wt, ['rev-parse', 'HEAD']).stdout.trim(), devBefore, '工作区起点应是认领前的 dev 提交');
  // 预期 4：依赖链接建在工作区上一级（工作区存放根）并指向看板目录的那一份；工作区内不再
  //         出现 node_modules（BUG-20261212-011：node_modules/ 忽略规则不匹配软链接，工作区
  //         内的链接会以未跟踪形态被「上报前保存现场」收进分支、卡住合回）
  const linked = path.join(path.dirname(wt), 'node_modules');
  assert.equal(fs.existsSync(linked), true, '工作区上一级应有 ATB 依赖链接');
  assert.equal(fs.lstatSync(linked).isSymbolicLink(), true, '工作区上一级的 node_modules 应是链接');
  assert.equal(fs.realpathSync(linked), fs.realpathSync(path.join(f_ROOT, 'node_modules')), '工作区上一级的 node_modules 应指向看板目录的那一份');
  assert.equal(fs.existsSync(path.join(wt, 'node_modules')), false, '工作区内不应再出现 ATB 依赖链接');
  // 预期 5：看板目录的 Git 状态与认领前逐字相同
  assert.equal(git.i_run(['status', '--porcelain']).stdout, statusBefore, '认领不得改变看板目录的 Git 状态');
});

/**
 * 场景：SC-02 退回后再次认领复用同名工作区。
 * 输入：【命令】认领后在工作区里写一个文件；人工把条目退回已计划；另一会话再次认领。
 * 预期：两次的工作区路径相同，文件还在，工作区没有被重建（HEAD 不变），条目由新会话认领。
 * 单号：REQ-20261125-005。
 */
test('SC-02 退回后再次认领复用同名工作区', async function testReclaimReusesSameWorktree(t) {
  const { agent, human } = f_world(t);
  // 输入：认领并在工作区里留一个文件
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'notes.txt', '工作区里的草稿\n');
  const headBefore = f_gitAt(worktree.path, ['rev-parse', 'HEAD']).stdout;
  // 输入：人工退回已计划，另一会话再次认领
  await human.call(['status', f_ID_A, 'planned']);
  await agent.call(['claim', f_ID_A, '--by', 'w2']);
  const again = await f_worktreeOf(agent, f_ID_A);
  // 预期：路径完全相同，草稿还在，HEAD 没变，条目由 w2 认领
  assert.equal(path.resolve(again?.path ?? ''), path.resolve(worktree.path), '再次认领应沿用同一个工作区目录');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'notes.txt'), 'utf8'), '工作区里的草稿\n', '工作区里的文件应保留');
  assert.equal(f_gitAt(worktree.path, ['rev-parse', 'HEAD']).stdout, headBefore, '复用的工作区不应被重建');
  assert.equal(f_state(f_ID_A).status, 'in-progress', '再次认领后条目应回到开发中');
  assert.equal(f_state(f_ID_A).owner, 'w2', '条目应由新会话认领');
});

/**
 * 场景：SC-03 非 git 项目不创建工作区。
 * 输入：【文件】项目不是 Git 仓库；【命令】atb claim、atb show、atb report。
 * 预期：三条命令都成功，详情的 worktree 字段为 null，看板目录的上级目录没有新增任何条目。
 * 单号：REQ-20261125-005。
 */
test('SC-03 非 git 项目不创建工作区', async function testNonGitProjectHasNoWorktree(t) {
  const { agent } = f_world(t, { git: false });
  // 输入：记下上级目录清单后认领并上报
  const parentBefore = fs.readdirSync(path.dirname(f_ROOT)).sort();
  const claim = await agent.run(['claim', f_ID_A, '--by', 'w1']);
  const shown = await agent.json(['show', f_ID_A]);
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  // 预期：命令都成功，没有工作区，上级目录没有变化
  assert.equal(claim.code, 0, `非 git 项目认领应成功：${claim.err || claim.out}`);
  assert.equal(Object.hasOwn(shown, 'worktree'), true, '非 git 项目的条目详情也应带 worktree 字段');
  assert.equal(shown.worktree, null, '非 git 项目不应有工作区');
  assert.equal(report.code, 0, `非 git 项目上报应成功：${report.err || report.out}`);
  assert.deepEqual(fs.readdirSync(path.dirname(f_ROOT)).sort(), parentBefore, '非 git 项目不得在看板目录之外新建目录');
});

/**
 * 场景：SC-04 残留无效目录或 Git 命令失败时认领失败，空目录可以直接用。
 * 输入：【文件】工作区位置残留一个非空目录；【命令】认领；清空目录并注入 Git worktree 命令失败后再认领；撤销故障后第三次认领。
 * 预期：前两次认领失败且条目、锁、残留文件都不变；第三次认领成功并使用该目录。
 * 单号：REQ-20261125-005。
 */
test('SC-04 残留无效目录或 Git 命令失败时认领失败，空目录可以直接用', async function testInvalidLeftoverDirFailsClaim(t) {
  const { agent, human } = f_world(t, { items: [f_item(f_ID_A), f_item(f_ID_B)] });
  // 输入：先认领另一条目得知工作区放在哪个上级目录，再把它退回已计划释放实施占用
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktreeA = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktreeA?.path, 'string', f_WORKTREE_HINT);
  await human.call(['status', f_ID_A, 'planned']);
  const leftover = path.join(path.dirname(worktreeA.path), f_ID_B);
  fs.mkdirSync(leftover, { recursive: true });
  fs.writeFileSync(path.join(leftover, 'junk.txt'), '残留内容\n');
  const untouched = () => {
    assert.equal(f_state(f_ID_B).status, 'planned', '认领失败时条目应保持原状态');
    assert.equal(f_state(f_ID_B).owner, null, '认领失败时不应有认领人');
    assert.equal(fs.existsSync(f_lockFile(f_ID_B)), false, '认领失败时不应留下认领锁');
    assert.equal(fs.existsSync(`${f_BOARD}/runtime/.locks/impl.lock`), false, '认领失败时不应留下实施占用');
  };
  // 输入：目录被残留文件占用时认领
  const occupied = await agent.run(['claim', f_ID_B, '--by', 'w1']);
  // 预期 1：认领失败，提示「工作区目录无效」并给出路径
  assert.notEqual(occupied.code, 0, '工作区目录被占用时认领应失败');
  assert.match(occupied.out + occupied.err, /工作区目录无效/, '应提示工作区目录无效');
  assert.ok((occupied.out + occupied.err).includes(leftover), '应给出无效目录的路径');
  // 预期 2：条目与锁不变，残留文件原样
  untouched();
  assert.equal(fs.readFileSync(path.join(leftover, 'junk.txt'), 'utf8'), '残留内容\n', '残留文件不应被改动');
  // 输入：清空残留目录（只剩空目录），注入 Git worktree 命令失败
  fs.rmSync(path.join(leftover, 'junk.txt'));
  const removeFault = mgr.command('git').t_inject({ subcommand: 'worktree', exit: 128, stderr: 'fatal: fixture: worktree add denied\n' });
  let failed;
  try {
    failed = await agent.run(['claim', f_ID_B, '--by', 'w1']);
  } finally { removeFault(); }
  // 预期 3：认领失败并带回 Git 的错误信息，状态与锁同上
  assert.notEqual(failed.code, 0, '创建工作区的 Git 命令失败时认领应失败');
  assert.match(failed.out + failed.err, /worktree add denied/, '应带回 Git 的错误信息');
  untouched();
  assert.deepEqual(fs.readdirSync(leftover), [], 'Git 失败后空目录应保持原样');
  // 输入：撤销故障后第三次认领（空目录可以直接用）
  const third = await agent.run(['claim', f_ID_B, '--by', 'w1']);
  const worktreeB = await f_worktreeOf(agent, f_ID_B);
  // 预期 4：认领成功，工作区就是这个目录
  assert.equal(third.code, 0, `空目录应可直接用来创建工作区：${third.err || third.out}`);
  assert.equal(path.resolve(worktreeB?.path ?? ''), path.resolve(leftover), '工作区应使用原目录');
});

/**
 * 场景：SC-05 在工作区开发时看板目录不出现本单改动；看板目录的本单草稿随上报保存。
 * 输入：【文件】看板目录里有别的条目留下的未提交文件；【命令】认领后在工作区写实现、测试，改条目说明，删一个基线文件，再上报；上报前把一份草稿误写进看板目录。
 * 预期：上报前看板目录的 Git 状态不变；上报后工作区改动与本单草稿均进入 dev，其他条目的改动留在看板目录。
 * 单号：REQ-20261128-001。
 */
test('SC-05 在工作区开发时看板目录不出现本单改动；看板目录的本单草稿随上报保存', async function testBoardFolderStaysCleanDuringDev(t) {
  const { agent, git } = f_world(t, { files: { 'src/legacy.js': 'export const legacy = 1;\n' } });
  const readmeRel = `${f_itemRel(f_ID_A)}/README.md`;
  // 输入：别人的未提交文件 + 认领
  f_write(f_ROOT, 'src/others.js', '别的条目留下的未提交改动\n');
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const boardBefore = git.i_run(['status', '--porcelain']).stdout;
  // 输入：只在工作区里改动
  const wt = worktree.path;
  f_write(wt, 'src/fix.js', f_FIX_JS);
  f_write(wt, 'scripts/tests/fix.test.mjs', '// 本单测试\n');
  fs.appendFileSync(path.join(wt, readmeRel), '\n本单在工作区里补充的说明。\n');
  fs.rmSync(path.join(wt, 'src/legacy.js'));
  // 预期 1：看板目录的状态与之前逐字相同；工作区的状态列出这些路径
  assert.equal(git.i_run(['status', '--porcelain']).stdout, boardBefore, '在工作区开发不得改变看板目录的 Git 状态');
  const wtStatus = f_gitAt(wt, ['status', '--porcelain']).stdout;
  for (const rel of ['src/fix.js', 'scripts/tests/fix.test.mjs', readmeRel, 'src/legacy.js']) {
    assert.ok(wtStatus.includes(rel), `工作区的 Git 状态应列出 ${rel}：${wtStatus}`);
  }
  // 输入：把一份草稿误写进看板目录的条目目录，然后上报
  const strayRel = `${f_itemRel(f_ID_A)}/stray-notes.md`;
  const strayText = '误写进看板目录的草稿\n';
  f_write(f_ROOT, strayRel, strayText);
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  // 预期 2：上报成功
  assert.equal(report.code, 0, `上报应成功：${report.err || report.out}`);
  // 预期 3：工作区的改动（含删除）合回；本单草稿进入正式提交，其他条目改动留在看板目录
  const merged = f_commitsOf(git, f_ID_A).flatMap((commit) => commit.paths);
  for (const rel of ['src/fix.js', 'scripts/tests/fix.test.mjs', readmeRel]) {
    assert.ok(merged.includes(rel), `工作区里改的 ${rel} 应随合回进入 dev`);
  }
  assert.equal(merged.includes(strayRel), true, '主工作区里的本单草稿应进入文档提交');
  assert.equal(fs.readFileSync(path.join(f_ROOT, strayRel), 'utf8'), strayText, '保存后草稿内容应完整保留');
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'src/others.js'), 'utf8'), '别的条目留下的未提交改动\n', '别人的未提交文件不得被改动');
  assert.equal(git.i_isCommitted('src/others.js'), false, '别人的未提交文件不得被提交');
  assert.equal(git.i_isCommitted('src/legacy.js'), false, '工作区里删除的基线文件应随合回从 dev 上消失');
  assert.equal(fs.existsSync(path.join(f_ROOT, 'src/legacy.js')), false, '合回后看板目录里也不应有被删除的文件');
});

/**
 * 场景：SC-06 手工收口：合回为标准分组提交并删除工作区。
 * 输入：【命令】认领后在工作区写实现、测试并改条目说明；atb report（不带 --run）；atb commit log。
 * 预期：dev 上恰好新增 doc / test / feat 三个单亲提交，主题带条目标题与单号，合起来恰好包含四个路径；只快进；工作区删除；条目待测试；atb commit log 能查到。
 * 单号：REQ-20261125-005。
 */
test('SC-06 手工收口：合回为标准分组提交并删除工作区', async function testManualCloseoutMergesGroupsAndRemovesWorktree(t) {
  const { agent, git } = f_world(t);
  const readmeRel = `${f_itemRel(f_ID_A)}/README.md`;
  const reportRel = `${f_itemRel(f_ID_A)}/test-report.md`;
  const { title } = f_state(f_ID_A);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const countBefore = Number(git.i_run(['rev-list', '--count', 'HEAD']).stdout.trim());
  // 输入：认领后只在工作区里改动，然后手工上报
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  f_write(worktree.path, 'scripts/tests/fix.test.mjs', '// 本单测试\n');
  fs.appendFileSync(path.join(worktree.path, readmeRel), '\n本单在工作区里补充的说明。\n');
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  const log = await agent.json(['commit', 'log', f_ID_A]);
  // 预期 1：上报成功，输出列出 doc / test / feat 三组提交
  assert.equal(report.code, 0, `上报应成功：${report.err || report.out}`);
  for (const kind of ['doc', 'test', 'feat']) {
    assert.ok(report.out.includes(`${kind}: ${title} ${f_ID_A}`), `上报输出应列出 ${kind} 组提交：${report.out}`);
  }
  // 预期 2：dev 上恰好三个提交，主题依次是 doc / test / feat，合起来恰好四个路径，内容是工作区里写的
  const commits = f_commitsOf(git, f_ID_A);
  assert.deepEqual(commits.map((commit) => commit.subject), [`doc: ${title} ${f_ID_A}`, `test: ${title} ${f_ID_A}`, `feat: ${title} ${f_ID_A}`], '应按 doc / test / feat 各提交一组');
  assert.equal(Number(git.i_run(['rev-list', '--count', 'HEAD']).stdout.trim()) - countBefore, 3, 'dev 上应恰好新增 3 个提交');
  assert.deepEqual(commits.flatMap((commit) => commit.paths).sort(), [readmeRel, 'src/fix.js', 'scripts/tests/fix.test.mjs', reportRel].sort(), '三组提交合起来应恰好包含这四个路径');
  assert.equal(git.i_run(['show', 'HEAD:src/fix.js']).stdout, f_FIX_JS, 'dev 上的实现应是在工作区里写的内容');
  // 预期 3：只快进——每个提交只有一个父提交，认领前的 dev 提交是 HEAD 的祖先
  for (const commit of commits) {
    assert.equal(git.i_run(['log', '-1', '--format=%P', commit.hash]).stdout.trim().split(/\s+/).filter(Boolean).length, 1, `${commit.subject} 应是单亲提交`);
  }
  assert.equal(git.i_run(['merge-base', '--is-ancestor', devBefore, 'HEAD']).status, 0, 'dev 应只快进，不出现合并提交');
  // 预期 4：工作区已删除，详情里不再有工作区
  assert.equal(fs.existsSync(worktree.path), false, '合回后工作区目录应删除');
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '手工收口成功后不应再有工作区记录');
  assert.equal(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${worktree.branch}`]).status, 1, '手工收口应删除条目工作分支');
  // 预期 5：合回落账成功后条目自动置为已合入（REQ-20261215-003），上报信息保留，atb commit log 能查到这三笔提交
  const state = f_state(f_ID_A);
  assert.equal(state.status, 'merged', '合回落账成功后条目应自动置为已合入（REQ-20261215-003）');
  const lastHistory = (state.history || [])[(state.history || []).length - 1] || {};
  assert.match(String(lastHistory.note || ''), /代码合回 dev，自动置为已合入/, '历史应留痕自动置为已合入');
  assert.equal(typeof state.agentCompletedAt, 'string', '上报时间应原样保留（SPEC-05）');
  assert.deepEqual(log.map((row) => String(row.hash).slice(0, 10)), commits.map((commit) => commit.hash.slice(0, 10)), 'atb commit log 应能查到这三笔提交');
  // 预期 6：看板目录的 Git 状态里没有这些路径
  const boardStatus = git.i_run(['status', '--porcelain']).stdout;
  for (const rel of [readmeRel, 'src/fix.js', 'scripts/tests/fix.test.mjs', reportRel]) {
    assert.equal(boardStatus.includes(rel), false, `合回后看板目录不应再有 ${rel} 的未提交改动`);
  }
});

/**
 * 场景：SC-07 批量收口同口径，运行记录留痕。
 * 输入：【命令】atb loop next、claim；在工作区写实现；report --run；run receipt；loop check。
 * 预期：loop next 的返回带工作区路径；回执的自动提交为 committed 且共两组提交（doc、feat），均为单亲；工作区删除，运行账本记为已合回；批次没有被挂起。
 * 单号：REQ-20261125-005。
 */
test('SC-07 批量收口同口径，运行记录留痕', async function testBatchCloseoutMergesAndRecordsWorktree(t) {
  const { agent, git } = f_world(t);
  const next = await agent.json(['loop', 'next', '--by', 'b1', '--json']);
  // 预期 1：批量领取的返回带工作区路径
  assert.equal(typeof next.worktree?.path, 'string', 'atb loop next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）');
  await agent.call(['claim', next.itemId, '--by', 'b1']);
  const { branch } = await f_worktreeOf(agent, next.itemId);
  // 输入：在工作区写实现，上报并交回执
  f_write(next.worktree.path, 'src/feat.js', 'export const feat = 1;\n');
  await agent.call(['report', next.itemId, '--summary', '完成', '--by', 'b1', '--run', next.runId]);
  const receipt = await agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  const check = await agent.json(['loop', 'check']);
  // 预期 2：自动提交成功，共两组提交，主题带单号且都是单亲
  const { title } = f_state(next.itemId);
  const commits = f_commitsOf(git, next.itemId);
  assert.equal(receipt.autoCommit.status, 'committed', `回执的自动提交应为 committed：${JSON.stringify(receipt)}`);
  assert.equal(receipt.autoCommit.commits.length, 2, '应产生 doc 与 feat 两组提交');
  assert.deepEqual(commits.map((commit) => commit.subject), [`doc: ${title} ${next.itemId}`, `feat: ${title} ${next.itemId}`], 'doc 组与 feat 组的主题应带单号');
  for (const commit of commits) {
    assert.equal(git.i_run(['log', '-1', '--format=%P', commit.hash]).stdout.trim().split(/\s+/).filter(Boolean).length, 1, `${commit.subject} 应是单亲提交`);
  }
  // 预期 3：工作区已删除，运行账本记下工作区已合回
  assert.equal(fs.existsSync(next.worktree.path), false, '合回后工作区目录应删除');
  const run = f_readJson(f_runFile(next.runId));
  assert.equal(run.worktree?.state, 'merged', '批量回执完成清理后应在运行账本标记已合回');
  assert.equal(await f_worktreeOf(agent, next.itemId), null, '批量收口成功后不应再有工作区记录');
  assert.equal(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]).status, 1, '批量收口应删除条目工作分支');
  assert.equal(path.resolve(run.worktree?.path ?? ''), path.resolve(next.worktree.path), '运行账本应记下工作区路径');
  // 预期 4：批次没有被挂起
  assert.notEqual(check.nextAction, 'needs_attention', `批次不应被挂起：${JSON.stringify(check)}`);
});

/**
 * 场景：SC-08 根目录文档改动默认随收口进 dev（BUG-20261221-008 修订：不再带回看板目录保持未提交）。
 * 输入：【文件】基线里仓库根有 README.md；【命令】认领后在工作区改根 README.md 并写实现，再上报。
 * 预期：dev 上有提交包含实现；dev 上有触及根 README.md 的文档提交且内容是工作区版本；看板目录无
 * README.md 未提交差异；工作区删除。
 * 单号：REQ-20261125-005 / BUG-20261221-008。
 */
test('SC-08 根目录文档改动默认随收口进 dev', async function testRootReleaseDocsReturnUncommitted(t) {
  const { agent, git } = f_world(t, { files: { 'README.md': '# 根目录说明\n\n基线版本。\n' } });
  const changed = '# 根目录说明\n\n工作区里改过的版本。\n';
  // 输入：认领后在工作区改根文档并写实现
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  fs.writeFileSync(path.join(worktree.path, 'README.md'), changed);
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  // 预期：实现进提交，根文档随文档组进 dev，看板目录无未提交差异
  assert.equal(report.code, 0, `上报应成功：${report.err || report.out}`);
  const commits = f_commitsOf(git, f_ID_A);
  assert.ok(commits.some((commit) => commit.paths.includes('src/fix.js')), 'dev 上应有提交包含实现文件');
  const docCommit = commits.find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('README.md'));
  assert.ok(docCommit, `dev 上应有触及根 README.md 的文档提交：${JSON.stringify(commits.map((c) => [c.subject.slice(0, 40), c.paths]))}`);
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'README.md'), 'utf8'), changed, 'dev 合回后看板目录的 README.md 应是工作区版本');
  assert.doesNotMatch(git.i_run(['status', '--porcelain']).stdout, /README\.md/m, '看板目录不应有 README.md 的未提交差异');
  assert.equal(fs.existsSync(worktree.path), false, '收口成功后工作区应删除');
});

/**
 * 场景：SC-09 dev 有新提交时，合回前自动同步。
 * 输入：【Git】认领后在看板目录提交一笔别人的改动；【命令】在工作区写实现后上报。
 * 预期：合回成功，本单第一个提交的父提交是 dev 上那笔新提交，dev 上同时有两边的文件，新增提交都是单亲，工作区删除。
 * 单号：REQ-20261125-005。
 */
test('SC-09 dev 有新提交时，合回前自动同步', async function testMergeBackRebasesOntoLatestDev(t) {
  const { agent, git } = f_world(t);
  // 输入：认领后 dev 前进一笔
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(f_ROOT, 'src/other.js', 'export const other = 1;\n');
  git.i_run(['add', '--', 'src/other.js']);
  git.i_run(['commit', '-m', 'chore: 别人的改动']);
  const advanced = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：在工作区写实现后上报
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  // 预期：本单提交落在 dev 最新提交之上，两边文件都在，历史线性，工作区删除
  assert.equal(report.code, 0, `上报应成功：${report.err || report.out}`);
  const commits = f_commitsOf(git, f_ID_A);
  assert.ok(commits.length > 0, '合回后 dev 上应有本单的提交');
  const parents = git.i_run(['log', '-1', '--format=%P', commits[0].hash]).stdout.trim().split(/\s+/);
  assert.equal(parents[0], advanced, '本单第一个提交应落在 dev 最新提交之上');
  const tree = git.i_run(['ls-tree', '--name-only', 'HEAD', 'src/']).stdout;
  assert.match(tree, /src\/other\.js/, 'dev 上应保留别人的改动');
  assert.match(tree, /src\/fix\.js/, 'dev 上应有本单的实现');
  for (const commit of commits) {
    assert.equal(git.i_run(['log', '-1', '--format=%P', commit.hash]).stdout.trim().split(/\s+/).filter(Boolean).length, 1, `${commit.subject} 应是单亲提交`);
  }
  assert.equal(fs.existsSync(worktree.path), false, '合回后工作区目录应删除');
});

/**
 * 场景：SC-10 合回后再次上报不重复提交。
 * 输入：【命令】完成一次手工收口后，再 atb report 一次。
 * 预期：第二次上报成功；实现文件仍只出现在一个提交里；新增恰好一个 doc 提交，只包含测试报告。
 * 单号：REQ-20261125-005。
 */
test('SC-10 合回后再次上报被拒且不重复提交', async function testReportAfterMergeDoesNotRecommit(t) {
  const { agent, git } = f_world(t);
  // 前置：完成一次手工收口（合回落账成功，条目自动置为已合入——REQ-20261215-003）
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  await agent.call(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '前置收口应清理工作区记录');
  assert.equal(f_state(f_ID_A).status, 'merged', '前置收口后条目应为已合入（REQ-20261215-003）');
  const before = git.i_log();
  // 输入：再次上报（已合入条目没有上报入口，REQ-20261215-003 SPEC-13 取代原「只补交报告」口径）
  const again = await agent.run(['report', f_ID_A, '--summary', '复验', '--by', 'w1']);
  // 预期：上报被拒并说明条目已合入；不产生任何新提交，实现也不重复提交
  assert.notEqual(again.code, 0, `已合入条目再次上报应被拒绝：${again.err || again.out}`);
  assert.match(again.err + again.out, /已合入/, '拒绝文案应说明条目已合入');
  assert.equal(git.i_log().length, before.length, '被拒的上报不得产生任何新提交');
  assert.equal(git.i_log().filter((commit) => commit.paths.includes('src/fix.js')).length, 1, '实现文件仍只出现在一个提交里');
});

/**
 * 场景：SC-11 同步 dev 有冲突时上报不生效，并指明冲突文件。
 * 输入：【Git】认领后 dev 上把 src/shared.js 改成 B 并提交；【文件】工作区里把同一文件改成 C；【命令】atb report。
 * 预期：上报被拦下并指出冲突文件；状态、认领锁、工作区、dev、看板目录的文件都不变。
 * 单号：REQ-20261125-005。
 */
test('SC-11 同步 dev 有冲突时上报不生效，并指明冲突文件', async function testSyncConflictBlocksReport(t) {
  const { agent, git } = f_world(t, { files: { 'src/shared.js': '// 基线版本 A\n' } });
  // 输入：认领后 dev 上提交别人的改动，工作区里改同一个文件
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(f_ROOT, 'src/shared.js', '// 别人的版本 B\n');
  git.i_run(['add', '--', 'src/shared.js']);
  git.i_run(['commit', '-m', 'chore: 别人的改动']);
  const advanced = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  f_write(worktree.path, 'src/shared.js', '// 本单的版本 C\n');
  const statusBefore = fs.readFileSync(f_statusFile(f_ID_A), 'utf8');
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  // 预期 1：上报被拦下并指出冲突文件
  assert.notEqual(report.code, 0, '同步 dev 有冲突时上报应被拦下');
  assert.match(report.out + report.err, /同步 dev 冲突/, '应说明是同步 dev 时出现冲突');
  assert.match(report.out + report.err, /src\/shared\.js/, '应列出冲突文件');
  // 预期 2：上报不生效——状态文件与认领锁原样
  assert.equal(fs.readFileSync(f_statusFile(f_ID_A), 'utf8'), statusBefore, '上报被拦下时不得改写条目状态文件');
  assert.equal(fs.existsSync(f_lockFile(f_ID_A)), true, '上报被拦下时认领锁应保留');
  // 预期 3：工作区、dev、看板目录的文件都不变
  assert.equal(fs.existsSync(worktree.path), true, '上报被拦下时工作区应保留');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'src/shared.js'), 'utf8'), '// 本单的版本 C\n', '工作区里的改动应保留');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), advanced, 'dev 不应变化');
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'src/shared.js'), 'utf8'), '// 别人的版本 B\n', '看板目录的文件不应被改动');
});

/**
 * 场景：SC-12 看板目录不在 dev 且无法核验目标分支时合回失败，转人工。
 * 输入：【Git】认领并写实现后，把看板目录切到分支 feature-x，并注入工作树列表查询失败；【命令】atb report、atb show、atb confirm list。
 * 预期：上报本身完成；合回失败并提到当前分支；dev 与看板目录所在分支都不变；工作区保留并标注合回失败；条目进入待人工确认。
 * 单号：REQ-20261125-005。
 */
test('SC-12 无法核验目标分支时合回失败，转人工', async function testMergeBackFailsWhenBoardNotOnDev(t) {
  const { agent, git } = f_world(t);
  // 输入：认领并写实现后，把看板目录切到别的分支
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  const devBefore = git.i_run(['rev-parse', 'dev']).stdout.trim();
  git.i_run(['switch', '-c', 'feature-x']);
  const undo = mgr.command('git').t_inject({ subcommand: 'worktree', exit: 128, stderr: '无法读取工作树列表', once: true });
  t.after(undo);
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  const shown = await f_worktreeOf(agent, f_ID_A);
  const confirms = await agent.json(['confirm', 'list']);
  const text = report.out + report.err;
  // 预期 1：上报本身完成，输出说明合回失败并提到当前分支
  assert.equal(report.code, 0, `上报本身应完成：${text}`);
  assert.match(text, /合回/, '输出应说明这次是合回');
  assert.match(text, /失败|未能|无法/, '输出应说明合回没有成功');
  assert.match(text, /feature-x/, '输出应提到看板目录当前所在的分支');
  // 预期 2：dev 与看板目录所在分支都不变
  assert.equal(git.i_run(['rev-parse', 'dev']).stdout.trim(), devBefore, '合回失败时 dev 不应变化');
  assert.equal(git.i_run(['branch', '--show-current']).stdout.trim(), 'feature-x', '看板目录应仍在 feature-x');
  // 预期 3：工作区保留，状态记为合回失败并带原因
  assert.equal(fs.existsSync(worktree.path), true, '合回失败时工作区应保留');
  assert.equal(shown?.state, 'merge-failed', '工作区状态应是合回失败');
  assert.match(String(shown?.reason), /dev|feature-x/, '原因应提到 dev 或当前分支');
  // 预期 4：条目进入待人工确认
  assert.equal(confirms.items.some((item) => item.itemId === f_ID_A), true, '合回失败的条目应出现在待人工确认清单里');
});

/**
 * 场景：SC-13 看板目录有会冲突的未提交改动时合回失败，不覆盖。
 * 输入：【文件】基线里有 src/shared.txt 与根 README.md；工作区里把两个文件改成 W，看板目录里把同两个文件改成 H（不提交）；【命令】atb report。
 * 预期：合回失败并列出两个冲突文件；看板目录里两个文件仍是 H；dev 不变；工作区保留并标注合回失败。
 * 单号：REQ-20261125-005。
 */
test('SC-13 看板目录有会冲突的未提交改动时合回失败，不覆盖', async function testMergeBackDoesNotClobberUncommittedChanges(t) {
  const { agent, git } = f_world(t, { files: { 'src/shared.txt': '基线\n', 'README.md': '# 根目录说明\n\n基线版本。\n' } });
  // 输入：工作区与看板目录改了同两个文件
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'src/shared.txt', '工作区版本 W\n');
  fs.writeFileSync(path.join(worktree.path, 'README.md'), '# 根目录说明\n\n工作区版本 W\n');
  f_write(f_ROOT, 'src/shared.txt', '人工版本 H\n');
  fs.writeFileSync(path.join(f_ROOT, 'README.md'), '# 根目录说明\n\n人工版本 H\n');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  const shown = await f_worktreeOf(agent, f_ID_A);
  // 预期：合回失败并列出冲突文件，人工的改动不被覆盖
  assert.equal(report.code, 0, `上报本身应完成：${report.err || report.out}`);
  const text = report.out + report.err;
  assert.match(text, /合回/, '输出应说明这次是合回');
  assert.match(text, /失败|未能|无法/, '输出应说明合回没有成功');
  for (const rel of ['src/shared.txt', 'README.md']) {
    assert.ok(text.includes(rel), `应列出冲突文件 ${rel}：${text}`);
  }
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'src/shared.txt'), 'utf8'), '人工版本 H\n', '看板目录里的人工改动不应被覆盖');
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'README.md'), 'utf8'), '# 根目录说明\n\n人工版本 H\n', '看板目录里的人工改动不应被覆盖');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '合回失败时 dev 不应变化');
  assert.equal(fs.existsSync(worktree.path), true, '合回失败时工作区应保留');
  assert.equal(shown?.state, 'merge-failed', '工作区状态应是合回失败');
});

/**
 * 场景：SC-14 Git 写入失败后合回失败，用原运行重试成功。
 * 输入：【命令】批量领取并认领，工作区写实现，report --run；注入 Git merge 命令失败后 run receipt；撤销故障后 run autocommit。
 * 预期：回执的自动提交为 failed 且挂起，dev 不变，工作区保留并标注合回失败；重试后 dev 出现本单提交，工作区删除，待人工确认清单里不再有该条目。
 * 单号：REQ-20261125-005。
 */
test('SC-14 Git 写入失败后合回失败，用原运行重试成功', async function testMergeRetryAfterGitFailure(t) {
  const { agent, git } = f_world(t);
  const next = await agent.json(['loop', 'next', '--by', 'b1', '--json']);
  // 预期 0：批量领取的返回带工作区路径
  assert.equal(typeof next.worktree?.path, 'string', 'atb loop next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）');
  await agent.call(['claim', next.itemId, '--by', 'b1']);
  // 输入：写实现并上报；在回执前注入 Git merge 失败
  f_write(next.worktree.path, 'src/fix.js', f_FIX_JS);
  await agent.call(['report', next.itemId, '--summary', '完成', '--by', 'b1', '--run', next.runId]);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const removeFault = mgr.command('git').t_inject({ subcommand: 'merge', exit: 128, stderr: 'fatal: fixture: merge denied\n' });
  let receipt;
  try {
    receipt = await agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  } finally { removeFault(); }
  // 预期 1：合回失败并挂起，现场不变
  assert.equal(receipt.autoCommit.status, 'failed', `Git 失败时自动提交应为 failed：${JSON.stringify(receipt)}`);
  assert.ok(receipt.suspended, '合回失败应挂起当前条目');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '合回失败时 dev 不应变化');
  assert.equal(fs.existsSync(next.worktree.path), true, '合回失败时工作区应保留');
  assert.equal((await f_worktreeOf(agent, next.itemId))?.state, 'merge-failed', '工作区状态应是合回失败');
  // 输入：撤销故障后用原运行重试
  const retry = await agent.json(['run', 'autocommit', next.runId]);
  const confirms = await agent.json(['confirm', 'list']);
  // 预期 2：重试完成合回
  assert.equal(retry.autoCommit.status, 'committed', `重试应完成合回：${JSON.stringify(retry)}`);
  assert.ok(f_commitsOf(git, next.itemId).length > 0, '重试后 dev 上应出现本单的提交');
  assert.equal(fs.existsSync(next.worktree.path), false, '重试成功后工作区应删除');
  assert.equal(confirms.items.some((item) => item.itemId === next.itemId), false, '重试成功后条目应退出待人工确认');
});

/**
 * 场景：SC-15 受阻回执后停放，改动提交到书签分支。
 * 输入：【命令】批量领取并认领；在工作区写两个不提交的文件；run receipt --result blocked；atb show、loop check。
 * 预期：工作区保留并记为已停放与原因；工作区里没有未提交改动；书签分支存在且包含改动；dev 上没有这些改动；批次没有被挂起。
 * 单号：REQ-20261125-005。
 */
test('SC-15 受阻回执后停放，改动提交到书签分支', async function testBlockedReceiptParksWorktreeWithBookmark(t) {
  const { agent, git } = f_world(t);
  const wip = 'export const wip = 1;\n';
  const next = await agent.json(['loop', 'next', '--by', 'b1', '--json']);
  assert.equal(typeof next.worktree?.path, 'string', 'atb loop next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）');
  await agent.call(['claim', next.itemId, '--by', 'b1']);
  // 输入：工作区里的改动都不提交，交受阻回执
  f_write(next.worktree.path, 'src/wip.js', wip);
  f_write(next.worktree.path, 'src/new.txt', '新文件\n');
  const receipt = await agent.json(['run', 'receipt', next.runId, '--result', 'blocked', '--reason', '等待接口口径', '--safe-to-continue']);
  const shown = await f_worktreeOf(agent, next.itemId);
  const check = await agent.json(['loop', 'check']);
  // 预期 1：回执为受阻，工作区保留并记为已停放
  assert.equal(receipt.result, 'blocked', '回执结果应是受阻');
  assert.equal(fs.existsSync(next.worktree.path), true, '停放的工作区应保留');
  assert.equal(shown?.state, 'parked', '工作区状态应是已停放');
  assert.match(String(shown?.reason), /等待接口口径/, '停放原因应是回执里写的原因');
  // 预期 2：改动全部进了书签分支，工作区里不再有未提交改动
  assert.equal(f_gitAt(next.worktree.path, ['status', '--porcelain']).stdout, '', '停放后工作区里不应有未提交改动');
  const bookmark = shown?.bookmark;
  assert.equal(typeof bookmark, 'string', '详情应给出书签分支名');
  assert.equal(f_gitAt(f_ROOT, ['rev-parse', '--verify', `refs/heads/${bookmark}`]).status, 0, '书签分支应存在');
  assert.equal(git.i_run(['show', `${bookmark}:src/wip.js`]).stdout, wip, '书签分支应包含停放时的改动');
  // 预期 3：dev 上没有停放条目的改动
  assert.equal(git.i_isCommitted('src/wip.js'), false, 'dev 上不应出现停放条目的改动');
  // 预期 4：受阻不妨碍批次继续
  assert.notEqual(check.nextAction, 'needs_attention', `受阻回执后批次不应被挂起：${JSON.stringify(check)}`);
});

/**
 * 场景：SC-16 下一单从 dev 最新创建，不带停放条目的改动。
 * 输入：【文件】两个已计划条目甲、乙；【命令】把甲停放（同 SC-15）；loop next 领到乙并认领；在乙的工作区写实现并完成收口。
 * 预期：乙的工作区里没有甲的未合回改动；乙合回后 dev 上有乙的实现、没有甲的改动；甲的工作区仍在并保持停放。
 * 单号：REQ-20261125-005。
 */
test('SC-16 下一单从 dev 最新创建，不带停放条目的改动', async function testNextRunStartsFromDevWithoutParkedChanges(t) {
  const { agent, git } = f_world(t, { items: [f_item(f_ID_A), f_item(f_ID_B)] });
  // 输入：把甲停放
  const runA = await agent.json(['loop', 'next', '--by', 'b1', '--json']);
  assert.equal(runA.itemId, f_ID_A, '应先领取甲');
  assert.equal(typeof runA.worktree?.path, 'string', 'atb loop next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）');
  await agent.call(['claim', f_ID_A, '--by', 'b1']);
  f_write(runA.worktree.path, 'src/wip.js', 'export const wip = 1;\n');
  f_write(runA.worktree.path, 'src/new.txt', '新文件\n');
  await agent.json(['run', 'receipt', runA.runId, '--result', 'blocked', '--reason', '等待口径确认', '--safe-to-continue']);
  // 输入：领取下一单乙并完成收口
  const runB = await agent.json(['loop', 'next', '--by', 'b2', '--json']);
  assert.equal(runB.itemId, f_ID_B, '甲停放后应能领到乙');
  await agent.call(['claim', f_ID_B, '--by', 'b2']);
  const worktreeB = await f_worktreeOf(agent, f_ID_B);
  assert.equal(typeof worktreeB?.path, 'string', f_WORKTREE_HINT);
  for (const rel of ['src/wip.js', 'src/new.txt']) {
    assert.equal(fs.existsSync(path.join(worktreeB.path, rel)), false, `乙的工作区里不应有甲的 ${rel}`);
  }
  f_write(worktreeB.path, 'src/b.js', 'export const b = 1;\n');
  await agent.call(['report', f_ID_B, '--summary', '完成', '--by', 'b2', '--run', runB.runId]);
  await agent.json(['run', 'receipt', runB.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  const parkedA = await f_worktreeOf(agent, f_ID_A);
  // 预期：乙合回后 dev 上只有乙的改动；甲的工作区仍在并保持停放
  assert.equal(git.i_isCommitted('src/b.js'), true, '乙合回后 dev 上应有乙的实现');
  assert.equal(git.i_isCommitted('src/wip.js'), false, '乙合回后 dev 上不应有甲停放中的改动');
  assert.equal(fs.existsSync(runA.worktree.path), true, '甲的工作区应继续保留');
  assert.equal(parkedA?.state, 'parked', '甲的工作区应保持停放');
});

/**
 * 场景：SC-17 手工声明待人工决策后停放，复工再认领复用工作区并同步 dev。
 * 输入：【命令】乙先完整收口让 dev 前进；甲认领后在工作区写文件并 hold declare；人工 hold answer、hold resume；另一会话再次认领甲。
 * 预期：声明后甲的工作区记为已停放、原因与书签正确；复工后条目回到已计划；再次认领沿用同一工作区，里面有 dev 上的新提交带来的文件，停放前的改动仍在。
 * 单号：REQ-20261125-005。
 */
test('SC-17 手工声明待人工决策后停放，复工再认领复用工作区并同步 dev', async function testManualHoldParksAndResumeReusesWithSync(t) {
  const { agent, human, git } = f_world(t, { items: [f_item(f_ID_A), f_item(f_ID_B)] });
  // 输入：乙先完整收口，让 dev 多一笔 src/b.js（实施互斥：同一时间只能有一个实施任务，所以乙排在甲前面）
  await agent.call(['claim', f_ID_B, '--by', 'w3']);
  const worktreeB = await f_worktreeOf(agent, f_ID_B);
  assert.equal(typeof worktreeB?.path, 'string', f_WORKTREE_HINT);
  f_write(worktreeB.path, 'src/b.js', 'export const b = 1;\n');
  await agent.call(['report', f_ID_B, '--summary', '完成', '--by', 'w3']);
  // 输入：甲认领、写文件并声明待人工决策
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktreeA = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktreeA?.path, 'string', f_WORKTREE_HINT);
  const wip = 'export const wip = 1;\n';
  f_write(worktreeA.path, 'src/wip.js', wip);
  await agent.call(['hold', 'declare', f_ID_A, '--question', '接口采用哪种鉴权？', '--reason', '鉴权方式待定', '--by', 'w1']);
  const parked = await f_worktreeOf(agent, f_ID_A);
  // 预期 1：声明后工作区记为已停放，原因与书签正确
  assert.equal(parked?.state, 'parked', '声明待人工决策后工作区应是已停放');
  assert.match(String(parked?.reason), /鉴权方式待定/, '停放原因应是声明的原因');
  assert.equal(git.i_run(['show', `${parked?.bookmark}:src/wip.js`]).stdout, wip, '书签分支应包含停放时的改动');
  // 输入：人工作答并复工
  await human.call(['hold', 'answer', f_ID_A, '--q', 'q1', '--text', '用 Bearer', '--by', 'human']);
  await human.call(['hold', 'resume', f_ID_A, '--by', 'human']);
  // 预期 2：复工后条目回到已计划
  assert.equal(f_state(f_ID_A).status, 'planned', '复工后条目应回到已计划');
  // 输入：另一会话再次认领
  await agent.call(['claim', f_ID_A, '--by', 'w2']);
  const resumed = await f_worktreeOf(agent, f_ID_A);
  // 预期 3：沿用同一工作区，已同步 dev，停放前的改动仍在
  assert.equal(path.resolve(resumed?.path ?? ''), path.resolve(worktreeA.path), '再次认领应沿用同一工作区');
  assert.equal(resumed?.state, 'active', '再次认领后工作区应回到在途');
  assert.equal(fs.existsSync(path.join(resumed?.path ?? worktreeA.path, 'src/b.js')), true, '再次认领应把 dev 上的新提交同步进工作区');
  assert.equal(fs.existsSync(path.join(worktreeA.path, 'src/wip.js')), true, '停放前的改动应仍在工作区里');
});

/**
 * 场景：SC-18 书签提交失败时工作区和改动都保留。
 * 输入：【命令】批量领取并认领，工作区写一个文件；注入 Git commit 失败后 run receipt --result blocked。
 * 预期：回执成功且为受阻，并说明书签没有建立；工作区保留，文件内容原样在磁盘上且仍是未提交改动；dev 不变。
 * 单号：REQ-20261125-005。
 */
test('SC-18 书签提交失败时工作区和改动都保留', async function testBookmarkFailureKeepsWorktree(t) {
  const { agent, git } = f_world(t);
  const wip = 'export const wip = 1;\n';
  const next = await agent.json(['loop', 'next', '--by', 'b1', '--json']);
  assert.equal(typeof next.worktree?.path, 'string', 'atb loop next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）');
  await agent.call(['claim', next.itemId, '--by', 'b1']);
  // 输入：工作区写文件；在回执前注入 Git commit 失败
  f_write(next.worktree.path, 'src/wip.js', wip);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const removeFault = mgr.command('git').t_inject({ subcommand: 'commit', exit: 1, stderr: 'fatal: fixture: bookmark commit denied\n' });
  let raw;
  try {
    raw = await agent.run(['run', 'receipt', next.runId, '--result', 'blocked', '--reason', '等待决策', '--safe-to-continue', '--json']);
  } finally { removeFault(); }
  const receipt = JSON.parse(raw.out);
  // 预期：回执如实说明书签没有建立，现场原样保留
  assert.equal(raw.code, 0, `书签提交失败不应阻断回执：${raw.err || raw.out}`);
  assert.equal(receipt.result, 'blocked', '回执结果应是受阻');
  assert.match(raw.out + raw.err, /书签/, '回执应如实说明书签没有建立');
  assert.equal(fs.existsSync(next.worktree.path), true, '书签提交失败时工作区应保留');
  assert.equal(fs.readFileSync(path.join(next.worktree.path, 'src/wip.js'), 'utf8'), wip, '改动应原样留在磁盘上');
  assert.match(f_gitAt(next.worktree.path, ['status', '--porcelain']).stdout, /\?\? src\/wip\.js/, '改动应仍是工作区里的未提交文件');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '书签提交失败时 dev 不应变化');
});

/**
 * 场景：SC-19 批量开发交回分析：退回已接受并保留工作区。
 * 输入：【命令】批量领取并认领，工作区写实现并改条目说明；run receipt --result returned；atb show、loop next、refine next。
 * 预期：回执结果为交回分析且原因原样；条目回到已接受、没有认领人，历史最后一条带原因；工作区不变并记为已停放（原因以「交回分析：」开头）；运行账本记下结果与原因；批次能领到后面的条目；完善任务能领到它，条目目录在工作区里。
 * 单号：REQ-20261125-005。
 */
test('SC-19 批量开发交回分析：退回已接受并保留工作区', async function testBatchReturnAnalysisGoesBackToAccepted(t) {
  const { agent, git } = f_world(t, { items: [f_item(f_ID_A), f_item(f_ID_C)] });
  const reason = 'SC-01 断言与规格不符，疑似用例有误';
  const next = await agent.json(['loop', 'next', '--by', 'b1', '--json']);
  assert.equal(typeof next.worktree?.path, 'string', 'atb loop next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）');
  await agent.call(['claim', next.itemId, '--by', 'b1']);
  // 输入：工作区里留改动，交回分析
  f_write(next.worktree.path, 'src/wip.js', 'export const wip = 1;\n');
  fs.appendFileSync(path.join(next.worktree.path, f_itemRel(f_ID_A), 'README.md'), '\n开发中补充的说明。\n');
  const raw = await agent.run(['run', 'receipt', next.runId, '--result', 'returned', '--reason', reason, '--json']);
  const receipt = JSON.parse(raw.out);
  const state = f_state(f_ID_A);
  const shown = await f_worktreeOf(agent, f_ID_A);
  const run = f_readJson(f_runFile(next.runId));
  // 预期 1：回执结果为交回分析，原因原样
  assert.equal(raw.code, 0, `交回分析应成功：${raw.err || raw.out}`);
  assert.equal(receipt.result, 'returned', '回执结果应是交回分析');
  assert.equal(receipt.reason, reason, '回执原因应原样保留');
  // 预期 2：条目回到已接受，历史留痕带原因
  assert.equal(state.status, 'accepted', '交回分析后条目应回到已接受');
  assert.equal(state.owner, null, '交回分析后不应有认领人');
  const last = state.history.at(-1);
  assert.equal(last.from, 'in-progress', '历史最后一条应从开发中流出');
  assert.equal(last.to, 'accepted', '历史最后一条应流回已接受');
  assert.ok(last.note.includes(reason), '历史留痕应带上交回原因');
  // 预期 3：工作区不变，记为已停放，原因以「交回分析：」开头
  assert.equal(path.resolve(shown?.path ?? ''), path.resolve(next.worktree.path), '交回分析不应改变工作区');
  assert.equal(shown?.state, 'parked', '交回分析后工作区应是已停放');
  assert.ok(String(shown?.reason).startsWith('交回分析：'), '停放原因应以「交回分析：」开头');
  assert.ok(!git.i_log().some((commit) => commit.paths.includes('src/wip.js')), '交回分析的改动不得进入 dev');
  // 预期 4：运行账本记下结果与原因
  assert.equal(run.phase, 'returned', '运行账本的结果应是交回分析');
  assert.equal(run.reason, reason, '运行账本应记下回执原因');
  // 预期 5：实施占用已释放，批次能领到后面的条目
  const nextC = await agent.json(['loop', 'next', '--by', 'b2', '--json']);
  assert.equal(nextC.itemId, f_ID_C, '交回分析后批次应能继续领下一单');
  // 预期 6：完善任务能领到它，条目目录在工作区里
  const refine = await agent.json(['refine', 'next', '--by', 'r1', '--json']);
  assert.equal(refine.itemId, f_ID_A, '交回分析的条目应重新排进完善队列');
  assert.ok(path.resolve(refine.itemDir).startsWith(`${path.resolve(next.worktree.path)}${path.sep}`), '重新分析的条目目录应在工作区里');
  assert.equal(path.resolve(refine.worktree?.path ?? ''), path.resolve(next.worktree.path), '完善领取的返回应带工作区路径');
});

/**
 * 场景：SC-20 手工开发交回分析。
 * 输入：【命令】认领后在工作区写文件；atb return-analysis；atb show。
 * 预期：退出 0；条目回到已接受、没有认领人；工作区保留并记为已停放（原因以「交回分析：」开头），书签分支里有改动；认领锁已释放。
 * 单号：REQ-20261125-005。
 */
test('SC-20 手工开发交回分析', async function testManualReturnAnalysis(t) {
  const { agent, git } = f_world(t);
  const wip = 'export const wip = 1;\n';
  // 输入：认领、写文件、交回分析
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'src/wip.js', wip);
  const returned = await agent.run(['return-analysis', f_ID_A, '--reason', 'SC-02 断言与规格不符', '--by', 'w1']);
  const state = f_state(f_ID_A);
  const shown = await f_worktreeOf(agent, f_ID_A);
  // 预期：退回已接受，工作区停放，锁释放
  assert.equal(returned.code, 0, `交回分析应成功：${returned.err || returned.out}`);
  assert.equal(state.status, 'accepted', '交回分析后条目应回到已接受');
  assert.equal(state.owner, null, '交回分析后不应有认领人');
  assert.equal(fs.existsSync(worktree.path), true, '交回分析后工作区应保留');
  assert.equal(shown?.state, 'parked', '交回分析后工作区应是已停放');
  assert.ok(String(shown?.reason).startsWith('交回分析：'), '停放原因应以「交回分析：」开头');
  assert.equal(git.i_run(['show', `${shown?.bookmark}:src/wip.js`]).stdout, wip, '书签分支应包含交回时的改动');
  assert.equal(fs.existsSync(f_lockFile(f_ID_A)), false, '交回分析后认领锁应释放');
});

/**
 * 场景：SC-21 重新分析在工作区里进行，看板目录的文档保持原样。
 * 输入：【命令】手工交回分析后 refine next；在返回的条目目录里改说明与用例文档；refine done；atb show。
 * 预期：条目目录在工作区里；领取时系统为该条目发放认领锁，条目仍是已接受且不显示认领人；refine done 成功，看板目录的用例文档与之前逐字相同，工作区里是新内容；dev 没有新提交；条目转入计划；工作区不变；认领锁已释放。
 * 单号：REQ-20261125-005。
 */
test('SC-21 重新分析在工作区里进行，看板目录的文档保持原样', async function testReanalysisRunsInWorktree(t) {
  const { agent, git } = f_world(t, { autoPlan: true });
  const casesRel = `${f_itemRel(f_ID_A)}/test-cases.md`;
  // 输入：手工交回分析，再领取完善任务
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'src/wip.js', 'export const wip = 1;\n');
  await agent.call(['return-analysis', f_ID_A, '--reason', 'SC-02 断言与规格不符', '--by', 'w1']);
  const casesBefore = fs.readFileSync(path.join(f_ROOT, casesRel), 'utf8');
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const refine = await agent.json(['refine', 'next', '--by', 'r1', '--json']);
  // 预期 1：条目目录在工作区里；系统为重新分析发放该条目的认领锁，条目仍是已接受、不显示认领人
  assert.equal(refine.itemId, f_ID_A, '完善任务应领到交回分析的条目');
  assert.ok(path.resolve(refine.itemDir).startsWith(`${path.resolve(worktree.path)}${path.sep}`), '重新分析的条目目录应在工作区里');
  assert.equal(fs.existsSync(f_lockFile(f_ID_A)), true, '领取带工作区的条目时系统应发放该条目的认领锁');
  assert.equal(f_state(f_ID_A).status, 'accepted', '重新分析期间条目应仍是已接受');
  assert.equal(f_state(f_ID_A).owner, null, '重新分析期间不应显示认领人');
  // 输入：在工作区里的条目目录修订文档
  const casesAfter = `${casesBefore}\n重新分析结论：用例写错，已修订。\n`;
  fs.appendFileSync(path.join(refine.itemDir, 'README.md'), '\n重新分析补充的说明文字。\n');
  fs.writeFileSync(path.join(refine.itemDir, 'test-cases.md'), casesAfter);
  const done = await agent.run(['refine', 'done', refine.runId, '--summary', '结论：用例写错，已修订']);
  const shown = await f_worktreeOf(agent, f_ID_A);
  // 预期 2：核验通过；看板目录的文档保持原样，新内容只在工作区里
  assert.equal(done.code, 0, `重新分析应能完成：${done.err || done.out}`);
  assert.equal(fs.readFileSync(path.join(f_ROOT, casesRel), 'utf8'), casesBefore, '看板目录的用例文档应保持原样');
  assert.equal(fs.readFileSync(path.join(worktree.path, casesRel), 'utf8'), casesAfter, '工作区里的用例文档应是新内容');
  // 预期 3：不向 dev 提交
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '重新分析不得向 dev 提交');
  // 预期 4：自动转入计划，工作区不变，认领锁已释放
  assert.equal(f_state(f_ID_A).status, 'planned', '开启自动转入计划时重新分析完成后应回到已计划');
  assert.equal(path.resolve(shown?.path ?? ''), path.resolve(worktree.path), '重新分析不应改变工作区');
  assert.equal(fs.existsSync(f_lockFile(f_ID_A)), false, '完善回执后系统应释放该条目的认领锁');
});

/**
 * 场景：SC-22 续开发复用工作区，合回后看板目录才出现分析修订。
 * 输入：【命令】手工交回分析并在工作区里完成一次重新分析（补一个用例文件、修订用例文档）；claim、report。
 * 预期：再次认领沿用同一工作区且状态回到在途，工作区里有分析写的测试文件；上报合回后 dev 上有分析写的测试文件与修订后的用例文档；工作区删除。
 * 单号：REQ-20261125-005。
 */
test('SC-22 续开发复用工作区，合回后看板目录才出现分析修订', async function testDevAfterReanalysisReusesWorktree(t) {
  const { agent, git } = f_world(t, { autoPlan: true });
  const casesRel = `${f_itemRel(f_ID_A)}/test-cases.md`;
  const revised = 'scripts/tests/reanalysis-req-20261008-001.test.mjs';
  // 前置：交回分析，并在工作区里完成一次重新分析
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  await agent.call(['return-analysis', f_ID_A, '--reason', 'SC-02 断言与规格不符', '--by', 'w1']);
  const refine = await agent.json(['refine', 'next', '--by', 'r1', '--json']);
  f_write(worktree.path, revised, '// 重新分析补写的用例\n');
  fs.appendFileSync(path.join(worktree.path, casesRel), '\n重新分析结论：用例写错，已修订。\n');
  const done = await agent.run(['refine', 'done', refine.runId, '--summary', '结论：用例写错，已修订']);
  assert.equal(done.code, 0, `前置：重新分析应能完成：${done.err || done.out}`);
  // 输入：继续开发并上报
  await agent.call(['claim', f_ID_A, '--by', 'd2']);
  const resumed = await f_worktreeOf(agent, f_ID_A);
  assert.equal(path.resolve(resumed?.path ?? ''), path.resolve(worktree.path), '续开发应沿用重新分析时的工作区');
  assert.equal(resumed?.state, 'active', '续开发时工作区应回到在途');
  assert.equal(fs.existsSync(path.join(worktree.path, revised)), true, '续开发的工作区里应有分析写的测试文件');
  const report = await agent.run(['report', f_ID_A, '--summary', '按修订后的用例修正实现', '--by', 'd2']);
  // 预期：合回后 dev 上才有分析修订的内容
  assert.equal(report.code, 0, `续开发上报应成功：${report.err || report.out}`);
  assert.equal(git.i_run(['show', `HEAD:${revised}`]).status, 0, '合回后 dev 上应有分析写的测试文件');
  assert.match(git.i_run(['show', `HEAD:${casesRel}`]).stdout, /重新分析结论/, '合回后 dev 上应是修订后的用例文档');
  assert.equal(fs.existsSync(worktree.path), false, '合回后工作区应删除');
});

/**
 * 场景：SC-23 交回分析被拒绝、重新分析中途退出时，现场不被破坏。
 * 输入：【命令】(a) 对已计划、未认领的条目 atb return-analysis；(b) 对已认领的条目不带 --reason 执行 atb return-analysis；(c) 交回分析并被 refine next 领取后 atb refine release。
 * 预期：(a)(b) 都失败并说明原因，状态、锁、工作区与执行前相同；(c) 之后条目仍是已接受，工作区保留且仍停放，没有认领锁，再次 refine next 能重新领到。
 * 单号：REQ-20261125-005。
 */
test('SC-23 交回分析被拒绝、重新分析中途退出时，现场不被破坏', async function testReturnAnalysisRejected(t) {
  const { agent } = f_world(t);
  // 输入 (a)：对已计划、未认领的条目交回分析
  const before = await agent.json(['show', f_ID_A]);
  const rejected = await agent.run(['return-analysis', f_ID_A, '--reason', 'x']);
  const afterRejected = await agent.json(['show', f_ID_A]);
  // 预期 1：被拒绝并说明条目不是开发中；状态、历史、工作区与执行前相同
  assert.notEqual(rejected.code, 0, '未认领的条目不能交回分析');
  assert.match(rejected.out + rejected.err, /开发中/, '应说明条目不是开发中');
  assert.equal(afterRejected.status, before.status, '被拒绝的交回分析不得改变条目状态');
  assert.equal(afterRejected.owner, before.owner, '被拒绝的交回分析不得改变认领人');
  assert.deepEqual(afterRejected.history, before.history, '被拒绝的交回分析不得改写历史');
  assert.deepEqual(afterRejected.worktree, before.worktree, '被拒绝的交回分析不得改变工作区');
  assert.equal(fs.existsSync(f_lockFile(f_ID_A)), false, '被拒绝的交回分析不得留下认领锁');
  // 输入 (b)：已认领的条目不带原因
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const claimed = await agent.json(['show', f_ID_A]);
  const noReason = await agent.run(['return-analysis', f_ID_A, '--by', 'w1']);
  const afterNoReason = await agent.json(['show', f_ID_A]);
  // 预期 2：被拒绝并提示必须带 --reason；状态、历史、锁、工作区与执行前相同
  assert.notEqual(noReason.code, 0, '不带原因的交回分析应被拒绝');
  assert.match(noReason.out + noReason.err, /--reason/, '应提示交回分析必须带 --reason');
  assert.equal(afterNoReason.status, 'in-progress', '被拒绝的交回分析不得改变条目状态');
  assert.equal(afterNoReason.owner, 'w1', '被拒绝的交回分析不得改变认领人');
  assert.deepEqual(afterNoReason.history, claimed.history, '被拒绝的交回分析不得改写历史');
  assert.deepEqual(afterNoReason.worktree, claimed.worktree, '被拒绝的交回分析不得改变工作区');
  assert.equal(fs.existsSync(f_lockFile(f_ID_A)), true, '被拒绝的交回分析不得释放认领锁');
  // 输入 (c)：正式交回分析，被 refine next 领取后释放运行
  await agent.call(['return-analysis', f_ID_A, '--reason', 'SC-03 断言与规格不符', '--by', 'w1']);
  const refine = await agent.json(['refine', 'next', '--by', 'r1', '--json']);
  assert.equal(refine.itemId, f_ID_A, '完善任务应领到交回分析的条目');
  const parked = await f_worktreeOf(agent, f_ID_A);
  const released = await agent.run(['refine', 'release', refine.runId, '--reason', '换人重做']);
  const afterReleased = await f_worktreeOf(agent, f_ID_A);
  // 预期 3：释放后条目仍是已接受，工作区保留且仍停放，没有认领锁，可以重新领取
  assert.equal(released.code, 0, `释放重新分析应成功：${released.err || released.out}`);
  assert.equal(f_state(f_ID_A).status, 'accepted', '重新分析中途退出时条目应仍是已接受');
  assert.deepEqual(afterReleased, parked, '重新分析中途退出时工作区应原样保留');
  assert.equal(afterReleased?.state, 'parked', '重新分析中途退出时工作区应仍是已停放');
  assert.equal(fs.existsSync(f_lockFile(f_ID_A)), false, '重新分析中途退出时认领锁应已释放');
  const again = await agent.json(['refine', 'next', '--by', 'r2', '--json']);
  assert.equal(again.itemId, f_ID_A, '释放后应能重新领到该条目');
});

/**
 * 场景：SC-24 上报后退回已计划，从 dev 最新提交重新创建工作区（原「确认完成后被驳回」——
 * 驳回完成入口随 REQ-20261210-012 取消，构造路径改经人工退回已计划；已合入条目的真实退回
 * 又被 REQ-20261210-002 拦截，退回后的条目现场按装配口径构造；验证目标不变）。
 * 输入：【命令】完成一次手工收口；装配口径写回「已计划」现场；在看板目录提交一笔别人的改动；另一会话 claim。
 * 预期：重新创建的工作区是在途状态，HEAD 是含别人改动的那笔提交，里面有上一轮已合回的实现和别人的改动；条目由新会话认领。
 * 单号：REQ-20261125-005。 单号 REQ-20261210-002（装配口径）。 单号：REQ-20261210-012（构造路径承接修订）。
 */
test('SC-24 上报后退回已计划，从 dev 最新提交重新创建工作区', async function testRejectedAfterDoneRebuildsFromDev(t) {
  const { agent, git } = f_world(t);
  // 前置：完成一次收口（工作区随之删除）
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  await agent.call(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  assert.equal(fs.existsSync(worktree.path), false, '前置：首次收口后工作区应已删除');
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '前置收口应清理工作区记录');
  // 输入：按人工退回已计划后的清理口径构造条目现场（REQ-20261210-012 取消驳回完成后，本例的
  // 「退回」经装配口径模拟：已合入条目的真实退回被 REQ-20261210-002 拦截、退回清理口径
  // 与 i_setStatus 退回已计划分支一致——清 owner 与上报标记）
  const returned = f_state(f_ID_A);
  returned.status = 'planned';
  returned.owner = null;
  returned.agentCompletedAt = null;
  fs.writeFileSync(f_statusFile(f_ID_A), JSON.stringify(returned, null, 2) + '\n');
  // 输入：dev 前进一笔
  f_write(f_ROOT, 'src/other.js', 'export const other = 1;\n');
  git.i_run(['add', '--', 'src/other.js']);
  git.i_run(['commit', '-m', 'chore: 别人的改动']);
  const advanced = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const claim = await agent.run(['claim', f_ID_A, '--by', 'w2']);
  const rebuilt = await f_worktreeOf(agent, f_ID_A);
  // 预期：从 dev 最新提交重新创建工作区
  assert.equal(claim.code, 0, `退回后再次认领应成功：${claim.err || claim.out}`);
  assert.equal(typeof rebuilt?.path, 'string', '退回后再次认领应重新创建工作区');
  assert.equal(rebuilt.state, 'active', '重新创建的工作区应是在途');
  assert.equal(f_gitAt(rebuilt.path, ['rev-parse', 'HEAD']).stdout.trim(), advanced, '重新创建的工作区起点应是 dev 最新提交');
  assert.equal(fs.existsSync(path.join(rebuilt.path, 'src/fix.js')), true, '工作区里应有上一轮已合回的实现');
  assert.equal(fs.existsSync(path.join(rebuilt.path, 'src/other.js')), true, '工作区里应有 dev 上别人的改动');
  assert.equal(f_state(f_ID_A).status, 'in-progress', '再次认领后条目应回到开发中');
  assert.equal(f_state(f_ID_A).owner, 'w2', '条目应由新会话认领');
});

/**
 * 场景：SC-45 从特性分支认领，合回该分支。
 * 输入：【Git】在 feature-x 提交独有文件。【命令】认领、在工作区写入实现并上报。
 * 预期：工作区从 feature-x 起点创建，收口只更新 feature-x，dev 原样。
 * 单号：REQ-20261125-005。
 */
test('SC-45 从当前分支创建并合回该分支', async function testMergeBackToClaimBranch(t) {
  const { agent, git } = f_world(t);
  const devBefore = git.i_run(['rev-parse', 'dev']).stdout.trim();
  git.i_run(['switch', '-c', 'feature-x']);
  f_write(f_ROOT, 'src/feature.js', '// 特性分支独有文件\n');
  git.i_run(['add', '--', 'src/feature.js']);
  git.i_run(['commit', '-m', 'chore: 特性分支起点']);
  const start = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(worktree?.targetBranch, 'feature-x', '条目应记住认领时的分支');
  assert.equal(worktree?.baseCommit, start, '条目应记住认领时的提交');
  assert.equal(fs.existsSync(path.join(worktree.path, 'src/feature.js')), true, '工作区应包含特性分支独有文件');
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  assert.equal(report.code, 0, '应成功上报到目标分支');
  assert.equal(git.i_run(['show', 'feature-x:src/fix.js']).stdout, f_FIX_JS, '实现应合回 feature-x');
  assert.equal(git.i_run(['rev-parse', 'dev']).stdout.trim(), devBefore, 'dev 应保持不变');
  assert.equal(fs.existsSync(worktree.path), false, '合回后应清理独立工作区');
});

/**
 * 场景：SC-46 交回分析后工作区失效，回执不得回退到看板目录。
 * 输入：【命令】认领、交回分析、领取分析。【文件】移除工作区的 Git 指针，改写看板文档，再交回执。
 * 预期：回执拒绝并提示恢复工作区，条目保持已接受。
 * 单号：REQ-20261125-005。
 */
test('SC-46 交回分析不能用看板目录代替失效工作区', async function testReanalysisRejectsInvalidWorkspace(t) {
  const { agent } = f_world(t, { autoPlan: true });
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  await agent.call(['return-analysis', f_ID_A, '--reason', '断言需要检查', '--by', 'w1']);
  const refine = await agent.json(['refine', 'next', '--by', 'r1', '--json']);
  assert.ok(refine.worktree?.path, '重新分析应领取原工作区');
  fs.rmSync(path.join(refine.worktree.path, '.git'), { recursive: true, force: true });
  fs.appendFileSync(path.join(f_ROOT, f_itemRel(f_ID_A), 'README.md'), '\n看板目录的无关改动。\n');
  const result = await agent.run(['refine', 'done', refine.runId, '--summary', '完成核验']);
  assert.notEqual(result.code, 0, '原工作区失效时不应接受回执');
  assert.match(result.out + result.err, /恢复.*工作区/, '应明确提示恢复原工作区');
  assert.equal(f_state(f_ID_A).status, 'accepted', '条目应保持已接受');
});

/**
 * 场景：SC-47 首次 AI 分析在独立工作区写用例，开发认领继续使用同一份代码。
 * 输入：【命令】启用 litenvi 的 Git 项目首次领取已接受条目，写入测试和文档，交分析回执，再认领开发。
 * 预期：看板目录没有分析产物，分析和开发拿到同一路径，测试文件随工作区保留。
 * 单号：REQ-20261125-005。
 */
test('SC-47 首次测试分析与后续开发共用条目工作区', async function testFirstTestAnalysisCreatesWorkspace(t) {
  const { agent, human, git } = f_world(t, {
    items: [f_item(f_ID_A, 'accepted')],
    files: { 'package.json': JSON.stringify({ name: 'fixture', devDependencies: { 'litenvi-node': '0.1.0' } }) },
  });
  const start = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const refine = await agent.json(['refine', 'next', '--by', 'r1', '--json']);
  assert.ok(refine.worktree?.path, '首次分析应该已有独立工作区');
  assert.ok(refine.itemDir.startsWith(refine.worktree.path + path.sep), '分析文档目录应在条目工作区');
  assert.equal(fs.existsSync(f_lockFile(f_ID_A)), true, '分析写测试前应取得本条目写入锁');
  const rel = 'scripts/tests/analysis.fixture.mjs';
  f_write(refine.worktree.path, rel, '// 本单的分析用例。\n');
  fs.appendFileSync(path.join(refine.itemDir, 'README.md'), '\n分析补充了验证口径。\n');
  await agent.call(['refine', 'done', refine.runId, '--summary', '完善验证口径', '--no-red-tests', '--reason', '该夹具仅验证文件交接']);
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), start, '分析不应在来源分支提交');
  assert.equal(fs.existsSync(path.join(f_ROOT, rel)), false, '看板目录不应出现测试文件');
  assert.equal(fs.existsSync(f_lockFile(f_ID_A)), false, '分析回执后应释放本条目写入锁');
  await human.call(['status', f_ID_A, 'planned']);
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(worktree?.path, refine.worktree.path, '开发应复用首次分析创建的工作区');
  assert.equal(fs.readFileSync(path.join(worktree.path, rel), 'utf8'), '// 本单的分析用例。\n', '开发应读到分析写入的测试文件');
});

/**
 * 场景：SC-49 合回挂起后来源分支前进，重试保留双方改动。
 * 输入：【命令】从特性分支批量认领并上报；首次合回失败后，在该分支提交另一项改动，再重试。
 * 预期：重试合回特性分支，保留其新增提交和本单改动，dev 保持原样。
 * 单号：REQ-20261125-005。
 */
test('SC-49 重试合回会同步已前进的来源分支', async function testRetrySyncsAdvancedSourceBranch(t) {
  const { agent, git } = f_world(t);
  const devTip = git.i_run(['rev-parse', 'dev']).stdout.trim();
  git.i_run(['switch', '-c', 'feature-retry']);
  const run = await agent.json(['loop', 'next', '--by', 'b1', '--json']);
  await agent.call(['claim', run.itemId, '--by', 'b1']);
  f_write(run.worktree.path, 'src/fix.js', f_FIX_JS);
  await agent.call(['report', run.itemId, '--summary', '完成', '--by', 'b1', '--run', run.runId]);
  const undo = mgr.command('git').t_inject({ subcommand: 'merge', exit: 128, stderr: 'fixture: merge denied' });
  try {
    const receipt = await agent.json(['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
    assert.equal(receipt.autoCommit.status, 'failed', '首次失败应保留现场以便重试');
  } finally { undo(); }

  const parallel = '// 来源分支上的并行改动\n';
  f_write(f_ROOT, 'src/parallel.js', parallel);
  git.i_run(['add', '--', 'src/parallel.js']);
  git.i_run(['commit', '-m', 'chore: 来源分支前进']);
  const advanced = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const retried = await agent.json(['run', 'autocommit', run.runId]);
  assert.equal(retried.autoCommit.status, 'committed', '重试应安全合回来源分支');
  assert.equal(git.i_run(['merge-base', '--is-ancestor', advanced, 'feature-retry']).status, 0, '新提交应保留在来源分支历史中');
  assert.equal(git.i_run(['show', 'feature-retry:src/parallel.js']).stdout, parallel, '不得撤销并行改动');
  assert.equal(git.i_run(['show', 'feature-retry:src/fix.js']).stdout, f_FIX_JS, '应包含本单改动');
  assert.equal(git.i_run(['rev-parse', 'dev']).stdout.trim(), devTip, '不得更新无关的 dev 分支');
});

// 私有：准备关联测试并从真实报告入口触发收口。
async function f_prepareCloseoutVerification(agent, { claim = true } = {}) {
  if (claim) await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  const rel = 'scripts/tests/bin/example.test.mjs';
  const ref = JSON.stringify({ path: rel, method: 'testExample' });
  f_write(worktree.path, f_itemRel(f_ID_A) + '/test-cases.md', '# 测试用例\n\n```code-ref-js\n' + ref + '\n```\n');
  f_write(worktree.path, rel, "import { test } from 'node:test';\ntest('验证示例', function testExample() {});\n");
  return { worktree, rel };
}

/**
 * 场景：SC-03 本单收口的合回前测试失败。
 * 输入：【命令】认领后变更关联用例，上报时测试进程从 worktree 返回失败。
 * 预期：调起 worktree 测试，目标分支不快进。
 * 单号：REQ-20261127-002。
 */
test('本单收口 SC-03 条目工作区测试失败不合回', async function testCloseoutStopsOnPreMergeFailure(t) {
  const { agent, git } = f_world(t);
  const { worktree, rel } = await f_prepareCloseoutVerification(agent);
  const before = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const cwd = [];
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => {
    if (!call.argv.includes('--test') || !call.argv.some(arg => arg.endsWith(rel))) return undefined;
    cwd.push(call.options.cwd);
    return { status: 1, stdout: 'not ok 1 - 验证示例\n', stderr: '' };
  });
  await agent.run(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), before, '合回前关联测试失败必须阻止 dev 快进');
  assert.deepEqual(cwd, [worktree.path], '只应在条目工作区运行合回前关联用例');
  assert.equal(fs.existsSync(worktree.path), true, '验证失败应保留条目工作区');
});

/**
 * 场景：SC-04 本单收口合回后主工作区测试失败。
 * 输入：【命令】认领后变更关联用例，上报时第一次测试通过，主工作区复验失败。
 * 预期：两次测试在各自目录执行，主工作区已快进，并报告复验失败。
 * 单号：REQ-20261127-002。
 */
test('本单收口 SC-04 即使没有依赖变更也复验主工作区', async function testCloseoutRechecksMainAfterFastForward(t) {
  const { agent, git } = f_world(t);
  const { worktree, rel } = await f_prepareCloseoutVerification(agent);
  const before = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const cwd = [];
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => {
    if (!call.argv.includes('--test') || !call.argv.some(arg => arg.endsWith(rel))) return undefined;
    cwd.push(call.options.cwd);
    const atRoot = call.options.cwd === f_ROOT;
    return { status: atRoot ? 1 : 0, stdout: (atRoot ? 'not ok' : 'ok') + ' 1 - 验证示例\n', stderr: '' };
  });
  const result = await agent.run(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), before, '合回前验证通过应更新 dev');
  assert.deepEqual(cwd, [worktree.path, f_ROOT], '应先验证条目工作区，再复验主工作区');
  assert.match(result.out + result.err, /复验[^\n]*(失败|未通过)/, '合回后复验失败应向调用者明确反馈');
});

/**
 * 场景：SC-05 本单收口遇到仅锁文件变化且安装失败。
 * 输入：【命令】在工作区更新锁文件和登记用例，上报触发整个收口；包管理器返回安装失败。
 * 预期：快进后由主工作区发起安装，失败时没有执行复验。
 * 单号：REQ-20261127-002。
 */
test('本单收口 SC-05 仅锁文件变化也安装依赖', async function testCloseoutInstallsChangedLockfile(t) {
  const oldLock = '{"name":"demo","lockfileVersion":3,"packages":{}}\n';
  const newLock = '{"name":"demo","lockfileVersion":3,"packages":{"node_modules/demo-lib":{"version":"1.0.0"}}}\n';
  const { agent } = f_world(t, { files: { 'package-lock.json': oldLock } });
  const { worktree, rel } = await f_prepareCloseoutVerification(agent);
  const calls = [];
  f_write(worktree.path, 'package-lock.json', newLock);
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => {
    if (!call.argv.includes('--test') || !call.argv.some(arg => arg.endsWith(rel))) return undefined;
    calls.push({ command: 'test', cwd: call.options.cwd });
    return { status: 0, stdout: 'ok 1 - 验证示例\n', stderr: '' };
  });
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, context) {
      calls.push({ command: argv.join(' '), cwd: context.cwd(), lock: fs.readFileSync(path.join(f_ROOT, 'package-lock.json'), 'utf8') });
      return { status: 1, stdout: '', stderr: '依赖镜像暂不可用' };
    },
  });
  const result = await agent.run(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'package-lock.json'), 'utf8'), newLock, '锁文件应已经合回主工作区');
  assert.deepEqual(calls, [{ command: 'test', cwd: worktree.path }, { command: 'install', cwd: f_ROOT, lock: newLock }], '安装应在合回后执行，安装失败时不得执行复验');
  assert.match(result.out + result.err, /依赖镜像暂不可用/, '安装失败需要提供可诊断原因');
});

/**
 * 场景：SC-06 本单收口复验失败后仍检视代码。
 * 输入：【命令】工作区测试通过、主工作区测试失败，从上报触发。
 * 预期：检视内容已经写入条目目录，失败反馈仍可见。
 * 单号：REQ-20261127-002。
 */
test('本单收口 SC-06 主工作区复验失败也生成检视', async function testCloseoutReviewsAfterRedRecheck(t) {
  const { agent } = f_world(t);
  const { rel } = await f_prepareCloseoutVerification(agent);
  f_write((await f_worktreeOf(agent, f_ID_A)).path, 'src/fix.js', f_FIX_JS);
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => {
    if (!call.argv.includes('--test') || !call.argv.some(arg => arg.endsWith(rel))) return undefined;
    const failed = call.options.cwd === f_ROOT && !call.argv.includes('--experimental-test-coverage');
    return { status: failed ? 1 : 0, stdout: (failed ? 'not ok' : 'ok') + ' 1 - 验证示例\n', stderr: '' };
  });
  const result = await agent.run(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);
  const review = path.join(f_ROOT, f_itemRel(f_ID_A), 'dev-changes.md');
  assert.equal(fs.existsSync(review), true, '合回后应自动写出代码检视文档，即使本轮复验失败');
  assert.match(fs.readFileSync(review, 'utf8'), /src\/fix\.js/, '检视文档应包含本次合回的代码改动');
  assert.match(result.out + result.err, /复验[^\n]*(失败|未通过)/, '生成检视不应盖掉复验失败的状态');
});

/**
 * 场景：SC-07 本单收口测试期间 dev 前进。
 * 输入：【命令】上报触发测试，在第一次测试命令返回前让 dev 多一笔无冲突提交。
 * 预期：再次同步并验证，最终保留双方代码。
 * 单号：REQ-20261127-002。
 */
test('本单收口 SC-07 dev 前进则重新验证', async function testCloseoutRechecksAdvancedDev(t) {
  const { agent, git } = f_world(t);
  const { worktree, rel } = await f_prepareCloseoutVerification(agent);
  const observed = [];
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => {
    if (call.options.cwd !== worktree.path || !call.argv.includes('--test') || !call.argv.some(arg => arg.endsWith(rel))) return undefined;
    observed.push(fs.existsSync(path.join(worktree.path, 'src/other.js')));
    if (observed.length === 1) {
      f_write(f_ROOT, 'src/other.js', 'export const other = 2;\n');
      git.i_run(['add', 'src/other.js']);
      git.i_run(['commit', '-m', 'chore: 开发分支前进']);
    }
    return { status: 0, stdout: 'ok 1 - 验证示例\n', stderr: '' };
  });
  await agent.run(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);
  assert.deepEqual(observed, [false, true], '第一次绿灯失效后必须重新同步 dev 并验证更新后的工作区');
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'src/other.js'), 'utf8'), 'export const other = 2;\n', '最终合回应保留开发分支的新改动');
  assert.equal(fs.existsSync(path.join(f_ROOT, rel)), true, '复验通过后本单改动才应合回');
});

/**
 * 场景：SC-08 本单收口主工作区复验失败后重试。
 * 输入：【命令】批量上报和回执后，主工作区测试首次失败，随后重试该运行。
 * 预期：记录失败并可重试，只再执行失败的主工作区测试；正式合回提交与已成功的检视提交原样保留、各只有一次，
 *       重试后只新增一笔内容变化的测试报告提交（BUG-20261128-001：合回后报告改为留痕提交）。
 * 单号：REQ-20261127-002；BUG-20261128-001 修订重试后的提交断言。
 */
test('本单收口 SC-08 复验重试不重复合回或检视', async function testCloseoutRetriesWithoutAnotherMerge(t) {
  const { agent, git } = f_world(t);
  const next = await agent.json(['loop', 'next', '--by', 'w1', '--json']);
  await agent.call(['claim', next.itemId, '--by', 'w1']);
  const { worktree, rel } = await f_prepareCloseoutVerification(agent, { claim: false });
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  const calls = [];
  let fail = true;
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => {
    if (!call.argv.includes('--test') || !call.argv.some(arg => arg.endsWith(rel))) return undefined;
    const isReview = call.argv.includes('--experimental-test-coverage');
    const failed = fail && !isReview && call.options.cwd === f_ROOT;
    calls.push([call.options.cwd, isReview]);
    return { status: failed ? 1 : 0, stdout: (failed ? 'not ok' : 'ok') + ' 1 - 验证示例\n', stderr: '' };
  });
  // 预期基线：认领时记录的合回目标是看板分支。
  assert.equal((await agent.json(['show', next.itemId])).worktree.targetBranch, 'dev', '批量收口须以 dev 为合回目标');
  await agent.call(['report', next.itemId, '--summary', '开发自测通过', '--by', 'w1', '--run', next.runId]);
  const receipt = await agent.run(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.match(receipt.out + receipt.err, /复验[^\n]*(失败|未通过)/, '批量回执应显示代码已合回后的复验失败');
  const commits = f_commitsOf(git, next.itemId);
  const count = calls.length;
  const review = path.join(f_ROOT, f_itemRel(next.itemId), 'dev-changes.md');
  assert.equal(fs.existsSync(review), true, '第一次整轮收口应已生成检视报告');
  const reviewBefore = fs.readFileSync(review, 'utf8');
  fail = false;
  await agent.run(['run', 'autocommit', next.runId]);
  assert.deepEqual(calls.slice(count), [[f_ROOT, false]], '重试应只运行此前失败的主工作区复验');
  // 预期：合回提交与已成功的检视提交原样保留；重试让测试报告由失败变通过，只允许再留痕这一份报告。
  const { kept, added } = f_splitAfter(git, next.itemId, commits);
  assert.deepEqual(kept, commits, '重试不得重复合回，也不得再提交已成功生成的检视报告');
  assert.deepEqual(added.map((commit) => commit.paths), [[f_reportRel(next.itemId, 'test-report.md')]], '重试后只允许新增内容变化的测试报告提交');
  assert.equal(fs.readFileSync(review, 'utf8'), reviewBefore, '重试后保留已成功生成的检视报告');
});

// 私有：在批量开发中认领并上报，等待真实回执入口收口。
async function f_reportBatchCloseout(agent, prepare) {
  const next = await agent.json(['loop', 'next', '--by', 'w1', '--json']);
  await agent.call(['claim', next.itemId, '--by', 'w1']);
  const setup = await f_prepareCloseoutVerification(agent, { claim: false });
  f_write(setup.worktree.path, 'src/fix.js', f_FIX_JS);
  prepare(setup);
  await agent.call(['report', next.itemId, '--summary', '开发自测样例通过', '--by', 'w1', '--run', next.runId]);
  return next;
}

// 私有：记录验证子进程的目录，按用例输入控制其退出结果。
function f_observeCloseoutTests(t, rel, calls, failMain = false) {
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun(call => {
    if (!call.argv.includes('--test') || !call.argv.some(arg => arg.endsWith(rel))) return undefined;
    const review = call.argv.includes('--experimental-test-coverage');
    const failed = failMain && !review && call.options.cwd === f_ROOT;
    if (!review) calls.push(['test', call.options.cwd]);
    return { status: failed ? 1 : 0, stdout: (failed ? 'not ok' : 'ok') + ' 1 - 验证示例\n', stderr: '' };
  });
}

/**
 * 场景：批量合回后的依赖安装失败，重试从安装继续。
 * 输入：【文件】条目工作区更新 package-lock.json；【命令】第一次 npm install 失败，随后重试该批量运行。
 * 预期：第一次没有复验或检视，重试按安装、复验、检视顺序完成；合回提交原样保留、不重复合回，
 *       重试后只新增首次成功生成的检视报告提交和内容变化的测试报告提交（BUG-20261128-001：合回后报告改为留痕提交）。
 * 单号：REQ-20261127-002；BUG-20261128-001 修订重试后的提交断言。
 */
test('本单收口 SC-09 依赖安装失败后重试', async function testCloseoutRetriesDependencyInstall(t) {
  // 输入：锁文件有改动，安装首次报错。
  const { agent, git } = f_world(t, { files: { 'package-lock.json': '{"lockfileVersion":3,"packages":{}}\n' } });
  const calls = [];
  let failed = true;
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, context) {
      calls.push([argv.join(' '), context.cwd()]);
      return { status: failed ? 1 : 0, stdout: '', stderr: failed ? '镜像暂不可用' : '' };
    },
  });
  const next = await f_reportBatchCloseout(agent, ({ worktree, rel }) => {
    f_write(worktree.path, 'package-lock.json', '{"lockfileVersion":3,"packages":{"node_modules/demo":{"version":"1.0.0"}}}\n');
    f_observeCloseoutTests(t, rel, calls);
  });
  // 预期基线：认领时记录的合回目标是看板分支。
  assert.equal((await agent.json(['show', next.itemId])).worktree.targetBranch, 'dev', '批量收口须以 dev 为合回目标');
  const review = path.join(f_ROOT, f_itemRel(next.itemId), 'dev-changes.md');
  const result = await agent.run(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  const initial = calls.length;
  const commits = f_commitsOf(git, next.itemId);

  // 预期 1：安装失败时跳过复验和检视。
  assert.match(result.out + result.err, /镜像暂不可用/, '首次回执应说明安装失败原因');
  assert.equal(calls.some(([step, cwd]) => step === 'test' && cwd === f_ROOT), false, '安装失败时主工作区不可复验');
  assert.equal(fs.existsSync(review), false, '复验尚未执行时不可生成检视报告');

  // 预期 2：重试只从主工作区安装继续，再复验和检视。
  failed = false;
  await agent.run(['run', 'autocommit', next.runId]);
  assert.deepEqual(calls.slice(initial), [['install', f_ROOT], ['test', f_ROOT]], '重试应先安装再复验，且不再验证条目工作区');
  // 预期：合回提交原样保留；重试首次生成检视报告，并让测试报告补上安装与复验结果，各留痕一笔。
  const { kept, added } = f_splitAfter(git, next.itemId, commits);
  assert.deepEqual(kept, commits, '安装重试不得重复正式合回');
  assert.deepEqual(added.map((commit) => commit.paths), [
    [f_reportRel(next.itemId, 'dev-changes.md')],
    [f_reportRel(next.itemId, 'test-report.md')],
  ], '重试后只允许新增首次成功生成的检视报告提交和内容变化的测试报告提交');
  assert.equal(fs.existsSync(review), true, '重试后的复验结束应生成检视报告');
});

/**
 * 场景：合回与复验成功，检视写入失败后只重试检视。
 * 输入：【文件】向 dev-changes.md 写入时注入 EACCES；【命令】批量回执后移除故障并重试。
 * 预期：失败可见，重试生成检视，不重新验证或合回；合回提交原样保留，重试后只新增首次成功生成的检视报告提交
 *       和去掉失败记录的测试报告提交（BUG-20261128-001：合回后报告改为留痕提交）。
 * 单号：REQ-20261127-002；BUG-20261128-001 修订重试后的提交断言。
 */
test('本单收口 SC-10 单独重试失败的检视', async function testCloseoutRetriesReviewOnly(t) {
  // 输入：验证子进程通过，仅检视文件不可写。
  const { agent, git } = f_world(t);
  const calls = [];
  const next = await f_reportBatchCloseout(agent, ({ rel }) => f_observeCloseoutTests(t, rel, calls));
  // 预期基线：认领时记录的合回目标是看板分支。
  assert.equal((await agent.json(['show', next.itemId])).worktree.targetBranch, 'dev', '批量收口须以 dev 为合回目标');
  const review = path.join(f_ROOT, f_itemRel(next.itemId), 'dev-changes.md');
  const undo = fs.t_inject({ op: 'writeFileSync', path: review, code: 'EACCES' });
  let result;
  try {
    result = await agent.run(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  } finally {
    undo();
  }
  const commits = f_commitsOf(git, next.itemId);
  const verified = calls.slice();

  // 预期 1：复验已执行，检视失败可查。
  assert.deepEqual(calls.at(-1), ['test', f_ROOT], '生成检视之前应已运行主工作区复验');
  assert.match(result.out + result.err, /检视[^\n]*(失败|未完成)/, '回执应单独标明代码检视失败');
  assert.equal(fs.existsSync(review), false, '检视失败不得留下成功报告');

  // 预期 2：后续重试不重新验证或合回。
  await agent.run(['run', 'autocommit', next.runId]);
  assert.deepEqual(calls, verified, '单独重试检视不得重新验证任何工作区');
  // 预期：合回提交原样保留；重试首次提交检视报告，测试报告去掉检视失败的记录后再留痕一笔。
  const { kept, added } = f_splitAfter(git, next.itemId, commits);
  assert.deepEqual(kept, commits, '单独重试检视不得重复正式合回');
  assert.deepEqual(added.map((commit) => commit.paths), [
    [f_reportRel(next.itemId, 'dev-changes.md')],
    [f_reportRel(next.itemId, 'test-report.md')],
  ], '重试后只允许新增首次成功生成的检视报告提交和去掉失败记录的测试报告提交');
  assert.match(fs.readFileSync(review, 'utf8'), /src\/fix\.js/, '重试生成的检视应包含本次合回的改动');
});

/**
 * 场景：真实报告入口收口后，报告保留开发自测、合回前验证和合回后复验。
 * 输入：【命令】开发自测摘要通过，条目工作区验证通过，主工作区复验失败。
 * 预期：看板目录中的报告按顺序展示三阶段并保留复验红灯。
 * 单号：REQ-20261127-002。
 */
test('本单收口 SC-11 报告保留三个阶段', async function testCloseoutWritesThreeReportStages(t) {
  // 输入：合回前绿灯，合回后红灯。
  const { agent } = f_world(t);
  const { rel } = await f_prepareCloseoutVerification(agent);
  f_observeCloseoutTests(t, rel, [], true);
  await agent.run(['report', f_ID_A, '--summary', '开发自测样例通过', '--by', 'w1']);
  const report = fs.readFileSync(path.join(f_ROOT, f_itemRel(f_ID_A), 'test-report.md'), 'utf8');

  // 预期 1：三个阶段分开，并按执行顺序展示结果。
  assert.match(report, /^#{1,6} [^\n]*开发自测[^\n]*\n[\s\S]*开发自测样例通过[\s\S]*^#{1,6} [^\n]*合回前验证[^\n]*\n[\s\S]*^#{1,6} [^\n]*合回后复验[^\n]*\n[\s\S]*(失败|未通过)/m, '报告应依次保留开发自测、合回前验证和主工作区复验红灯');
});

/**
 * 场景：SC-PLAN-01 移入计划时保存本条目文档。
 * 输入：【文件】本条目 README 有新内容，src/other.js 有独立改动；【命令】移入计划。
 * 预期：状态为已计划，README 进入单独提交，目录外改动仍未提交。
 * 单号：REQ-20261128-001
 */
test('SC-PLAN-01 移入计划只提交条目文档', async function testPlanSavesItemDocuments(t) {
  const { agent, human, git } = f_world(t, { items: [f_item(f_ID_A, 'accepted')], files: { 'src/other.js': '旧内容\n' } });
  const readme = f_itemRel(f_ID_A) + '/README.md';
  const text = '# 已确认的条目文档\n';
  // 输入：保存条目文档，并准备一份无关改动。
  f_write(f_ROOT, readme, text);
  f_write(f_ROOT, 'src/other.js', '其他改动\n');
  await human.call(['status', f_ID_A, 'planned']);

  // 预期 1：状态变更后，历史中有条目文档的新内容。
  assert.equal(f_state(f_ID_A).status, 'planned', '文档保存后应移入计划');
  assert.equal(git.i_run(['show', 'HEAD:' + readme]).stdout, text, '移入计划应将当前条目文档提交到 Git');
  // 预期 2：条目目录外的改动仍留在工作区。
  assert.equal(git.i_run(['show', 'HEAD:src/other.js']).stdout, '旧内容\n', '文档提交不得包含条目目录外改动');
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'src/other.js'), 'utf8'), '其他改动\n', '目录外改动应原样保留');
});

/**
 * 场景：SC-PLAN-02 文档提交失败时保留已接受状态。
 * 输入：【文件】本条目 README 有待提交内容；【Git】提交返回指定错误；【命令】移入计划。
 * 预期：命令反馈提交错误，已接受状态及文档内容保留。
 * 单号：REQ-20261128-001
 */
test('SC-PLAN-02 文档提交失败保留已接受状态', async function testPlanStopsWhenDocumentCommitFails(t) {
  const { agent, human } = f_world(t, { items: [f_item(f_ID_A, 'accepted')] });
  const readme = f_itemRel(f_ID_A) + '/README.md';
  const text = '# 待保存的条目文档\n';
  // 输入：文档有改动，Git 提交将失败。
  f_write(f_ROOT, readme, text);
  const undo = mgr.command('git').t_inject({ subcommand: 'commit', exit: 128, stderr: 'fixture: 文档提交被拒绝' });
  t.after(undo);
  const result = await human.run(['status', f_ID_A, 'planned']);

  // 预期 1：失败阻止状态变化且原因可见。
  assert.notEqual(result.code, 0, '文档未提交时移入计划应失败');
  assert.match(result.err + result.out, /文档提交被拒绝/, '应报告 Git 提交失败的原因');
  // 预期 2：维护者仍能读到完整的现场。
  assert.equal(f_state(f_ID_A).status, 'accepted', '失败后应保持已接受');
  assert.equal(fs.readFileSync(path.join(f_ROOT, readme), 'utf8'), text, '失败后应保留待提交文档');
});

/**
 * 场景：SC-SAVE-01 上报同步前保存条目工作区中的说明。
 * 输入：【Git】认领后 dev 新增 src/other.js；【文件】条目工作区 README 有未提交修改；【命令】report。
 * 预期：同步开始前 README 已保存到 Git，同步合回后双方内容均在 dev。
 * 单号：REQ-20261128-001
 */
test('SC-SAVE-01 上报同步前保存条目工作区文档', async function testReportSavesBeforeSync(t) {
  const { agent, git } = f_world(t);
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const wt = await f_worktreeOf(agent, f_ID_A);
  const readme = f_itemRel(f_ID_A) + '/README.md';
  const changed = '# 工作区中的修订说明\n';
  // 输入：开发分支前进，条目工作区另有未提交说明。
  f_write(f_ROOT, 'src/other.js', 'export const other = 1;\n');
  git.i_run(['add', '--', 'src/other.js']);
  git.i_run(['commit', '-m', 'chore: 开发分支前进']);
  f_write(wt.path, readme, changed);
  const seen = [];
  t.after(() => mgr.command('git').t_onRun(null));
  mgr.command('git').t_onRun(call => {
    if (call.options.cwd === wt.path && call.argv[0] === 'merge' && call.argv[1] === 'dev') {
      seen.push(f_gitAt(wt.path, ['show', 'HEAD:' + readme]).stdout);
    }
  });
  const result = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);

  // 预期 1：读取同步时的工作区提交，核对现场已经保存。
  assert.equal(seen.length, 1, '上报时应同步前进后的开发分支');
  assert.equal(seen[0], changed, '同步开始前条目工作区的未提交文档应已写入 Git');
  // 预期 2：上报结果和开发分支的最终文件与输入一致。
  assert.equal(result.code, 0, `现场保存后应合回：${result.err || result.out}`);
  assert.equal(git.i_run(['show', 'HEAD:' + readme]).stdout, changed, '最终提交应保留本条目的说明');
  assert.equal(git.i_run(['show', 'HEAD:src/other.js']).stdout, 'export const other = 1;\n', '最终提交应保留开发分支改动');
});

/**
 * 场景：CLI 上报合回后，两份报告各自留痕提交，主工作区不残留。
 * 输入：【文件】看板目录里有别的条目的未提交检视报告；【命令】认领条目、装配关联测试，执行 report；【Git】隔离仓库的目标工作区。
 * 预期：检视报告与含复验节的测试报告各占一笔 doc 提交，只含自身文件、主题与普通路径的报告提交一致，提交内容与磁盘一致；
 *       本单条目目录没有未提交改动；别的条目的未提交报告原样保留、不进任何提交。
 * 单号：BUG-20261128-001。
 */
test('SC-POST-REPORT-01 合回复验后的报告写入目标提交', async function testCommittedReportsAfterRecheck(t) {
  // 输入：合回前及合回后的关联测试均通过；看板目录里另有别的条目的未提交检视报告。
  const { agent, git } = f_world(t, { items: [f_item(f_ID_A), f_item(f_ID_B)] });
  const other = f_reportRel(f_ID_B, 'dev-changes.md');
  f_write(f_ROOT, other, '# 别的条目的检视报告\n');
  const { rel } = await f_prepareCloseoutVerification(agent);
  f_observeCloseoutTests(t, rel, []);
  // 预期基线：上报前 dev 上没有本单提交，两份报告都还不存在。
  const item = f_itemRel(f_ID_A);
  assert.deepEqual(f_commitsOf(git, f_ID_A), [], '上报前 dev 上不应有本单提交');
  assert.equal(fs.existsSync(path.join(f_ROOT, f_reportRel(f_ID_A, 'test-report.md'))), false, '上报前不应有测试报告');
  await agent.call(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);

  // 预期 1：工作区报告已生成并记录复验。
  const report = fs.readFileSync(path.join(f_ROOT, item, 'test-report.md'), 'utf8');
  const review = fs.readFileSync(path.join(f_ROOT, item, 'dev-changes.md'), 'utf8');
  assert.match(report, /合回后复验/, '工作区测试报告应包含合回后复验');
  assert.ok(review.trim(), '工作区应生成非空的代码检视报告');

  // 预期 2：当前提交保留两份报告的最终内容。
  assert.equal(git.i_run(['show', 'HEAD:' + item + '/test-report.md']).stdout, report, '目标提交应保存包含复验节的测试报告');
  assert.equal(git.i_run(['show', 'HEAD:' + item + '/dev-changes.md']).stdout, review, '目标提交应保存复验后的代码检视报告');

  // 预期 3：两份报告各占一笔 doc 提交，只含自身文件，主题与普通路径的报告提交一致。
  const { title } = f_state(f_ID_A);
  assert.deepEqual(f_commitsOf(git, f_ID_A).slice(-2).map(({ subject, paths }) => ({ subject, paths })), [
    { subject: `doc: 开发代码变更报告 ${f_ID_A}`, paths: [`${item}/dev-changes.md`] },
    { subject: `doc: ${title} ${f_ID_A}`, paths: [`${item}/test-report.md`] },
  ], '检视报告与测试报告应各留痕一笔 doc 提交，且只含自身文件');

  // 预期 4：主工作区不残留本单报告；别的条目的未提交报告原样保留，不进本单提交。
  assert.equal(git.i_run(['status', '--porcelain', '--', item]).stdout, '', '本单条目目录不应有未提交改动');
  assert.equal(git.i_run(['status', '--porcelain', '--', other]).stdout.trim(), `?? ${other}`, '别的条目的未提交检视报告应原样保留');
  assert.equal(f_commitsOf(git, f_ID_A).some((commit) => commit.paths.includes(other)), false, '别的条目的报告不得进入本单提交');
});

/**
 * 场景：SC-POST-REPORT-02 主工作区复验失败时，两份报告照样留痕，失败信息可见。
 * 输入：【命令】认领条目、装配关联测试，执行 report；【Git】隔离仓库的目标工作区；主工作区复验返回失败。
 * 预期：收口反馈复验失败；测试报告带着失败记录，检视报告照常生成，两者都已提交且与磁盘一致；本单条目目录没有未提交改动。
 * 单号：BUG-20261128-001。
 */
test('SC-POST-REPORT-02 复验失败时报告照样留痕且不残留', async function testCommitsReportsWhenRecheckFails(t) {
  // 输入：合回前验证通过，主工作区复验失败。
  const { agent, git } = f_world(t);
  const { rel } = await f_prepareCloseoutVerification(agent);
  f_observeCloseoutTests(t, rel, [], true);
  const result = await agent.run(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);

  // 预期：复验失败如实反馈；报告保留失败记录并照常生成检视；两份报告都已入库，条目目录不残留。
  assert.match(result.out + result.err, /复验[^\n]*(失败|未通过)/, `收口应反馈主工作区复验失败：${result.out}${result.err}`);
  const item = f_itemRel(f_ID_A);
  const report = fs.readFileSync(path.join(f_ROOT, item, 'test-report.md'), 'utf8');
  const review = fs.readFileSync(path.join(f_ROOT, item, 'dev-changes.md'), 'utf8');
  assert.match(report, /合回后复验[\s\S]*(失败|未通过)/, '测试报告应保留主工作区复验失败的事实');
  assert.match(review, /scripts\/tests\/bin\/example\.test\.mjs/, '复验失败也应生成针对本次合回的检视报告');
  assert.equal(git.i_run(['show', 'HEAD:' + item + '/test-report.md']).stdout, report, '目标提交应保存带失败记录的测试报告');
  assert.equal(git.i_run(['show', 'HEAD:' + item + '/dev-changes.md']).stdout, review, '目标提交应保存复验失败时生成的检视报告');
  assert.equal(git.i_run(['status', '--porcelain', '--', item]).stdout, '', '复验失败时本单条目目录也不应有未提交改动');
});

/**
 * 场景：SC-POST-REPORT-03 系统提交测试报告时 Git 拒绝，重试只补交一次。
 * 输入：【命令】认领条目、装配关联测试，执行 report；【Git】主工作区的测试报告提交首次返回错误；随后 atb worktree-cleanup 重试。
 * 预期：首次反馈说明测试报告留痕提交失败并带出 Git 原因，报告完整留在磁盘但未入库，此前的检视报告提交不受影响；
 *       重试只补交测试报告且内容与磁盘一致，合回提交和检视报告不重复，条目目录不再残留。
 * 单号：BUG-20261128-001。
 */
test('SC-POST-REPORT-03 测试报告留痕提交失败后重试只补交一次', async function testRetriesAfterReportCommitFailure(t) {
  // 输入：合回前后关联测试均通过；主工作区提交测试报告时 Git 首次拒绝。
  const { agent, git } = f_world(t);
  const { rel } = await f_prepareCloseoutVerification(agent);
  f_observeCloseoutTests(t, rel, []);
  const report = f_reportRel(f_ID_A, 'test-report.md');
  f_failNextCommit(t, report, 'fixture: 测试报告提交被拒绝');
  const first = await agent.run(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);

  // 预期 1：失败如实反馈；报告完整留在磁盘但未入库；此前的检视报告提交不受影响。
  assert.match(first.out + first.err, /测试报告留痕提交失败[^\n]*测试报告提交被拒绝/, `首次收口应说明测试报告留痕提交失败及 Git 原因：${first.out}${first.err}`);
  const onDisk = fs.readFileSync(path.join(f_ROOT, report), 'utf8');
  assert.match(onDisk, /合回后复验/, '提交失败不得回滚或截断已生成的测试报告');
  assert.notEqual(git.i_run(['status', '--porcelain', '--', report]).stdout.trim(), '', '提交失败后测试报告应仍是未提交改动');
  const before = f_commitsOf(git, f_ID_A);
  assert.deepEqual(before.slice(-1)[0].paths, [f_reportRel(f_ID_A, 'dev-changes.md')], '测试报告提交失败不应影响此前已成功的检视报告提交');

  // 预期 2：重试只补交测试报告，内容与磁盘一致，条目目录不再残留。
  const retried = await f_retryCleanup(agent, f_ID_A);
  assert.equal(retried.status, 'committed', `重试应完成收口，不应要求人工处理：${retried.reason}`);
  const { kept, added } = f_splitAfter(git, f_ID_A, before);
  assert.deepEqual(kept, before, '重试不得重复合回或再提交检视报告');
  assert.deepEqual(added.map((commit) => commit.paths), [[report]], '重试应只补交测试报告');
  assert.equal(git.i_run(['show', 'HEAD:' + report]).stdout, onDisk, '补交的测试报告应与磁盘内容一致');
  assert.equal(git.i_run(['status', '--porcelain', '--', f_itemRel(f_ID_A)]).stdout, '', '补交后本单条目目录不应有未提交改动');
});

/**
 * 场景：SC-POST-REPORT-04 系统提交检视报告时 Git 拒绝，重试只提交一次检视报告。
 * 输入：【命令】认领条目、装配关联测试，执行 report；【Git】主工作区的检视报告提交首次返回错误；随后 atb worktree-cleanup 重试。
 * 预期：首次反馈说明代码检视失败并带出 Git 原因，检视报告留在磁盘未入库，测试报告带着这次失败留痕；
 *       重试不重跑验证，检视报告只提交一笔且内容与首次生成一致，测试报告去掉失败记录后再留痕一笔，条目目录不再残留。
 * 单号：BUG-20261128-001。
 */
test('SC-POST-REPORT-04 检视报告留痕提交失败后重试只提交一次检视', async function testRetriesAfterReviewCommitFailure(t) {
  // 输入：合回前后关联测试均通过；主工作区提交检视报告时 Git 首次拒绝。
  const { agent, git } = f_world(t);
  const { rel } = await f_prepareCloseoutVerification(agent);
  const calls = [];
  f_observeCloseoutTests(t, rel, calls);
  const review = f_reportRel(f_ID_A, 'dev-changes.md');
  const report = f_reportRel(f_ID_A, 'test-report.md');
  f_failNextCommit(t, review, 'fixture: 检视报告提交被拒绝');
  const first = await agent.run(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);

  // 预期 1：失败如实反馈；检视报告留在磁盘未入库；测试报告带着检视失败的事实留痕。
  assert.match(first.out + first.err, /代码检视失败[^\n]*检视报告提交被拒绝/, `首次收口应说明代码检视失败及 Git 原因：${first.out}${first.err}`);
  const reviewText = fs.readFileSync(path.join(f_ROOT, review), 'utf8');
  assert.notEqual(git.i_run(['status', '--porcelain', '--', review]).stdout.trim(), '', '提交失败后检视报告应仍是未提交改动');
  assert.notEqual(git.i_run(['show', 'HEAD:' + review]).status, 0, '提交失败后检视报告不应出现在当前提交里');
  const before = f_commitsOf(git, f_ID_A);
  assert.deepEqual(before.slice(-1)[0].paths, [report], '测试报告应连同检视失败的事实留痕');
  assert.match(git.i_run(['show', 'HEAD:' + report]).stdout, /代码检视失败/, '留痕的测试报告应记录检视失败');
  const count = calls.length;

  // 预期 2：重试不重跑验证；检视报告只提交一笔；测试报告去掉失败记录后再留痕一笔。
  const retried = await f_retryCleanup(agent, f_ID_A);
  assert.equal(retried.status, 'committed', `重试应完成收口，不应要求人工处理：${retried.reason}`);
  assert.equal(calls.length, count, '重试不得重跑任何验证');
  const { kept, added } = f_splitAfter(git, f_ID_A, before);
  assert.deepEqual(kept, before, '重试不得重复合回');
  assert.deepEqual(added.map((commit) => commit.paths), [[review], [report]], '重试应只提交检视报告和去掉失败记录的测试报告');
  assert.equal(git.i_run(['show', 'HEAD:' + review]).stdout, reviewText, '提交的检视报告应与首次生成的内容一致');
  assert.doesNotMatch(git.i_run(['show', 'HEAD:' + report]).stdout, /代码检视失败/, '重试成功后测试报告不应再带检视失败记录');
  assert.equal(git.i_run(['status', '--porcelain', '--', f_itemRel(f_ID_A)]).stdout, '', '重试后本单条目目录不应有未提交改动');
});

/**
 * 场景：SC-POST-REPORT-05 测试报告留痕提交失败后人工补提交，重试不重复提交并完成收口。
 * 输入：【命令】认领条目、装配关联测试，执行 report；【Git】主工作区的测试报告提交首次返回错误，随后按普通路径的提示
 *       在终端人工补提交（消息含单号）；再 atb worktree-cleanup 重试。
 * 预期：重试认出这笔人工补交的报告提交并完成收口：不重跑验证、不新增提交，已提交的报告与磁盘一致，条目目录不残留，工作区记录清理。
 * 单号：BUG-20261128-001。
 */
test('SC-POST-REPORT-05 测试报告提交失败后人工补提交，重试不重复提交', async function testRetriesAfterManualReportCommit(t) {
  // 输入：合回前后关联测试均通过；主工作区提交测试报告时 Git 首次拒绝。
  const { agent, git } = f_world(t);
  const { rel } = await f_prepareCloseoutVerification(agent);
  const calls = [];
  f_observeCloseoutTests(t, rel, calls);
  const report = f_reportRel(f_ID_A, 'test-report.md');
  const { title } = f_state(f_ID_A);
  f_failNextCommit(t, report, 'fixture: 测试报告提交被拒绝');
  const first = await agent.run(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);
  assert.match(first.out + first.err, /测试报告留痕提交失败/, `首次收口应说明测试报告留痕提交失败：${first.out}${first.err}`);

  // 输入：人工在终端补提交这份报告（消息含单号），然后重试。
  const onDisk = fs.readFileSync(path.join(f_ROOT, report), 'utf8');
  git.i_run(['add', '--', report]);
  git.i_run(['commit', '-m', `doc: ${title} ${f_ID_A}`]);
  const manual = f_commitsOf(git, f_ID_A);
  assert.deepEqual(manual.slice(-1)[0].paths, [report], '前置：人工补提交应只包含测试报告');
  const count = calls.length;

  // 预期：重试认出这笔人工补交的报告提交并完成收口，不重跑验证、不新增提交、不残留。
  const retried = await f_retryCleanup(agent, f_ID_A);
  assert.equal(retried.status, 'committed', `重试应完成收口，不应要求人工处理：${retried.reason}`);
  assert.equal(calls.length, count, '报告已入库时重试不得重跑验证');
  assert.deepEqual(f_commitsOf(git, f_ID_A), manual, '报告已入库时重试不得再提交');
  assert.equal(git.i_run(['show', 'HEAD:' + report]).stdout, onDisk, '已提交的测试报告应与磁盘内容一致');
  assert.equal(git.i_run(['status', '--porcelain', '--', f_itemRel(f_ID_A)]).stdout, '', '重试后本单条目目录不应有未提交改动');
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '收口完成后应清理工作区记录');
});

/**
 * 场景：SC-POST-REPORT-06 检视报告留痕提交失败后人工补提交，重试不重复提交检视并完成收口。
 * 输入：【命令】认领条目、装配关联测试，执行 report；【Git】主工作区的检视报告提交首次返回错误，按反馈提示在终端
 *       人工补提交检视报告（消息含单号）；再 atb worktree-cleanup 重试。
 * 预期：重试认出这笔人工补交的检视报告：检视报告始终只有一笔提交、内容与首次生成一致；测试报告去掉失败记录后再留痕一笔；
 *       收口完成，条目目录不残留。
 * 单号：BUG-20261128-001。
 */
test('SC-POST-REPORT-06 检视报告提交失败后人工补提交，重试不重复提交检视', async function testRetriesAfterManualReviewCommit(t) {
  // 输入：合回前后关联测试均通过；主工作区提交检视报告时 Git 首次拒绝。
  const { agent, git } = f_world(t);
  const { rel } = await f_prepareCloseoutVerification(agent);
  f_observeCloseoutTests(t, rel, []);
  const review = f_reportRel(f_ID_A, 'dev-changes.md');
  const report = f_reportRel(f_ID_A, 'test-report.md');
  f_failNextCommit(t, review, 'fixture: 检视报告提交被拒绝');
  const first = await agent.run(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);
  assert.match(first.out + first.err, /代码检视失败[^\n]*检视报告提交被拒绝/, `首次收口应说明代码检视失败及 Git 原因：${first.out}${first.err}`);

  // 输入：人工在终端补提交检视报告（消息含单号），然后重试。
  const reviewText = fs.readFileSync(path.join(f_ROOT, review), 'utf8');
  git.i_run(['add', '--', review]);
  git.i_run(['commit', '-m', `doc: 开发代码变更报告 ${f_ID_A}`]);
  const manual = f_commitsOf(git, f_ID_A);
  assert.deepEqual(manual.slice(-1)[0].paths, [review], '前置：人工补提交应只包含检视报告');
  assert.match(git.i_run(['show', 'HEAD:' + report]).stdout, /代码检视失败/, '前置：留痕的测试报告记录着检视失败');

  // 预期：检视报告只有人工补交的一笔；测试报告去掉失败记录后再留痕一笔；收口完成、不残留。
  const retried = await f_retryCleanup(agent, f_ID_A);
  assert.equal(retried.status, 'committed', `重试应完成收口，不应要求人工处理：${retried.reason}`);
  const { kept, added } = f_splitAfter(git, f_ID_A, manual);
  assert.deepEqual(kept, manual, '重试不得重复合回');
  assert.deepEqual(added.map((commit) => commit.paths), [[report]], '重试只允许再提交去掉失败记录的测试报告');
  assert.equal(f_commitsOf(git, f_ID_A).filter((commit) => commit.paths.includes(review)).length, 1, '检视报告不得重复提交');
  assert.equal(git.i_run(['show', 'HEAD:' + review]).stdout, reviewText, '检视报告内容应与首次生成的一致');
  assert.doesNotMatch(git.i_run(['show', 'HEAD:' + report]).stdout, /代码检视失败/, '重试成功后测试报告不应再带检视失败记录');
  assert.equal(git.i_run(['status', '--porcelain', '--', f_itemRel(f_ID_A)]).stdout, '', '重试后本单条目目录不应有未提交改动');
});

/**
 * 场景：SC-POST-REPORT-07 测试报告提交成功后、提交号登记之前进程中途中断，重试仍能完成收口。
 * 输入：【命令】认领条目、装配关联测试，执行 report；【文件】系统提交测试报告后，把工作区记录恢复成提交那一刻的内容
 *       （等同进程在登记提交号前退出，之后的保存都没有落盘）；随后 atb worktree-cleanup 重试。
 * 预期：重试认出这笔未登记的报告提交并完成收口：不重跑验证、不新增提交，已提交的报告与磁盘一致，条目目录不残留，工作区记录清理。
 * 单号：BUG-20261128-001。
 */
test('SC-POST-REPORT-07 报告提交后提交号未登记时中断，重试仍完成收口', async function testRetriesAfterUnregisteredReportCommit(t) {
  // 输入：合回前后关联测试均通过；在系统提交测试报告的瞬间记下当时已落盘的工作区记录。
  const { agent, git } = f_world(t);
  const { rel } = await f_prepareCloseoutVerification(agent);
  const calls = [];
  f_observeCloseoutTests(t, rel, calls);
  const report = f_reportRel(f_ID_A, 'test-report.md');
  const record = `${f_BOARD}/runtime/workspaces/${f_ID_A}.json`;
  let persisted = null;
  t.after(() => mgr.command('git').t_onRun(null));
  mgr.command('git').t_onRun((call) => {
    if (persisted === null && call.options.cwd === f_ROOT && call.argv[0] === 'commit' && call.argv.includes(report)) {
      persisted = fs.readFileSync(record, 'utf8');
    }
    return undefined;
  });
  await agent.call(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);

  // 中断现场：报告提交已在 Git 里，工作区记录仍是提交那一刻的内容（提交号尚未登记）。
  const committed = f_commitsOf(git, f_ID_A);
  assert.deepEqual(committed.slice(-1)[0].paths, [report], '首次收口应已提交测试报告');
  assert.equal(typeof persisted, 'string', '应观察到系统提交测试报告');
  assert.equal(persisted.includes(committed.at(-1).hash), false, '中断现场：测试报告的提交号尚未登记');
  fs.writeFileSync(record, persisted);
  const onDisk = fs.readFileSync(path.join(f_ROOT, report), 'utf8');
  const count = calls.length;

  // 预期：重试认出这笔未登记的报告提交并完成收口，不重跑验证、不新增提交、不残留。
  const retried = await f_retryCleanup(agent, f_ID_A);
  assert.equal(retried.status, 'committed', `重试应完成收口，不应要求人工处理：${retried.reason}`);
  assert.equal(calls.length, count, '报告已入库时重试不得重跑验证');
  assert.deepEqual(f_commitsOf(git, f_ID_A), committed, '重试不得重复合回或再提交内容未变的报告');
  assert.equal(git.i_run(['show', 'HEAD:' + report]).stdout, onDisk, '已提交的测试报告应与磁盘内容一致');
  assert.equal(git.i_run(['status', '--porcelain', '--', f_itemRel(f_ID_A)]).stdout, '', '重试后本单条目目录不应有未提交改动');
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '收口完成后应清理工作区记录');
});

/**
 * 场景：SC-POST-REPORT-08 复验失败待重试时，主工作区出现别人的提交，重试停下交人工处理。
 * 输入：【命令】认领条目、装配关联测试，执行 report（主工作区复验失败）；【Git】重试前别人在看板目录提交一笔无关改动；
 *       随后 atb worktree-cleanup 重试。
 * 预期：重试不把结果归到本次合回：不重跑复验、不新增提交，反馈要求人工处理并指向「在当前 dev 上重新复验」入口，现场保留。
 * 单号：BUG-20261128-001；BUG-20261129-008 修订拒绝原因的断言（仍保持拒绝，原因改指向恢复入口）。
 */
test('SC-POST-REPORT-08 复验待重试时主工作区出现别人的提交，重试停下待人工处理', async function testRetryStopsOnForeignCommit(t) {
  // 输入：合回后主工作区复验失败；重试前别人在看板目录提交一笔无关改动。
  const { agent, git } = f_world(t);
  const { rel } = await f_prepareCloseoutVerification(agent);
  const calls = [];
  f_observeCloseoutTests(t, rel, calls, true);
  const first = await agent.run(['report', f_ID_A, '--summary', '开发自测通过', '--by', 'w1']);
  assert.match(first.out + first.err, /复验[^\n]*(失败|未通过)/, `首次收口应反馈复验失败：${first.out}${first.err}`);
  const own = f_commitsOf(git, f_ID_A);
  f_write(f_ROOT, 'src/other.js', 'export const other = 1;\n');
  git.i_run(['add', '--', 'src/other.js']);
  git.i_run(['commit', '-m', 'chore: 别人的改动']);
  const count = calls.length;

  // 预期：重试不把结果归到本次合回——不重跑复验、不新增提交、提示人工处理，现场保留。
  const retried = await agent.run(['worktree-cleanup', f_ID_A, '--json']);
  assert.notEqual(retried.code, 0, `主工作区有别人的提交时重试不得继续：${retried.out}`);
  const text = retried.out + retried.err;
  assert.match(text, /主工作区已前进/, `应提示主工作区已不在本次合回的提交上：${text}`);
  assert.ok(text.includes('--at-current'), `应指向在当前 dev 上重新复验的恢复入口：${text}`);
  assert.equal(calls.length, count, '主工作区提交已变化时不得重跑复验');
  assert.deepEqual(f_commitsOf(git, f_ID_A), own, '不得为本次合回新增任何提交');
  assert.equal(typeof (await f_worktreeOf(agent, f_ID_A))?.path, 'string', '现场应保留待人工处理');
});

/**
 * 场景：整理提交期间有业务文件留在工作区。
 * 输入：经 CLI 上报，模拟 Git 在合回整理提交的业务组提交（软重置后按 doc/test/业务重提阶段）
 *       时新增一个不在提交计划里的业务文件。注入点选业务组提交而非更早的首笔 commit：
 *       上报阶段的首笔 commit 是「同步前现场保存」（REQ-20261128-001 SPEC-02），那时留下的
 *       文件会在合回前被现场收编兜底进提交计划，覆盖不到「整理提交漏掉业务组」的本单缺陷。
 * 预期：阻止快进，点名遗留路径并保留工作区。
 * 单号：BUG-20261203-006。
 */
test('BUG-20261203-006 整理后仍有未提交业务文件时停止合回', async function testStopsMergeWithUncommittedBusinessFile(t) {
  const { agent, git } = f_world(t);
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  const leftover = 'src/leftover.js';
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  t.after(() => mgr.command('git').t_onRun(null));
  let injected = false;
  mgr.command('git').t_onRun((call) => {
    if (injected || call.options.cwd !== worktree.path || call.argv[0] !== 'commit') return undefined;
    const message = call.argv[call.argv.indexOf('-m') + 1];
    // 整理提交的业务组（需求单「feat:」/Bug 单「fix:」主题）经 git commit --only 落地（现场保存是 chore 主题）。
    if (typeof message !== 'string' || !/^(?:feat|fix): /.test(message)) return undefined;
    injected = true;
    f_write(worktree.path, leftover, f_FIX_JS);
    return undefined;
  });
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  assert.equal(injected, true, '夹具应在整理提交时留下未被安排提交的文件');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '有遗留业务文件时不得快进 dev');
  assert.ok((report.out + report.err).includes(leftover), '上报应点名未提交文件');
  assert.equal(fs.readFileSync(path.join(worktree.path, leftover), 'utf8'), f_FIX_JS, '应保留遗留实现');
  assert.equal((await f_worktreeOf(agent, f_ID_A)).state, 'merge-failed', '应记录合回失败');
});

/**
 * 场景：整理提交后工作区遗留的未提交改动仅为按归还规则带回看板目录的路径（BUG-20261203-006
 * 人工决策 q1 的排除口径；BUG-20261222-015 修订：根文档一律随本单 doc 组进 dev、不再有「暂不进
 * dev」归还形态，归还只剩别的条目目录里的文件）：本单改动的根 README.md 随文档组提交进 dev，
 * 别的条目目录里的文件原样带回看板目录。
 * 输入：经 CLI 上报；工作区里写实现、改根 README.md（不写任何标记），并改另一个条目目录里的 design.md。
 * 预期：合回不停下——上报成功、dev 快进且实现与根 README.md 都进提交、退回文件不进任何提交并
 *       带回看板目录保持未提交、主仓无 README.md 未提交差异、工作区目录删除且记录清空。
 * 单号：BUG-20261203-006 / BUG-20261222-015（REQ-20261125-005 SC-08 为回归约束，本条目合回后复验按本单登记用例执行）。
 */
test('BUG-20261203-006 整理后根文档随组提交与退回文件不拦截合回', async function testGateSparesReleaseDocsAndReturnedFiles(t) {
  const { agent, git } = f_world(t, {
    items: [f_item(f_ID_A), f_item(f_ID_B)],
    files: { 'README.md': '# 根目录说明\n\n基线版本。\n' },
  });
  const changedDoc = '# 根目录说明\n\n工作区里改过的版本。\n';
  const returnedRel = `${f_itemRel(f_ID_B)}/design.md`;
  const changedReturned = '# 设计 — REQ-20261008-002\n\n在工作区里补了一笔别的条目的文档。\n';
  // 输入：认领后在工作区写实现，同时改动根 README.md（不写标记）与退回文件两类路径
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  fs.writeFileSync(path.join(worktree.path, 'README.md'), changedDoc);
  fs.writeFileSync(path.join(worktree.path, returnedRel), changedReturned);
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  // 预期：闸门不把按归还规则带回看板目录的退回文件当遗留，合回照常完成（根 README.md 已随文档组提交）。
  // 注意口径：合回失败不改变上报退出码（上报成功、合回失败走挂起确认），所以「没有停下」
  // 以 dev 快进与工作区清理为判据，不以退出码为判据。
  assert.equal(report.code, 0, `上报本身应成功：${report.out}${report.err}`);
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, 'dev 应快进（遗留仅为归还路径时不得停下合回）');
  const commits = f_commitsOf(git, f_ID_A);
  assert.ok(commits.some((commit) => commit.paths.includes('src/fix.js')), '实现应进 dev 的提交');
  const docCommit = commits.find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('README.md'));
  assert.ok(docCommit, `根目录 README.md 应随文档组提交进 dev：${JSON.stringify(commits.map((c) => [c.subject.slice(0, 40), c.paths]))}`);
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'README.md'), 'utf8'), changedDoc, '根 README.md 应以本单改动内容进 dev 检出');
  assert.equal(commits.some((commit) => commit.paths.includes(returnedRel)), false, '别的条目的文档不得卷入本单提交');
  assert.equal(fs.readFileSync(path.join(f_ROOT, returnedRel), 'utf8'), changedReturned, '退回文件差异应带回看板目录');
  const boardStatus = git.i_run(['status', '--porcelain', '-uall']).stdout;
  assert.doesNotMatch(boardStatus, /README\.md/m, '主仓不应有根 README.md 的未提交差异');
  assert.match(boardStatus, new RegExp(`M ${returnedRel.replace(/\//g, '\\/')}`, 'm'), '看板目录的退回文件应保持未提交');
  assert.equal(fs.existsSync(worktree.path), false, '合回后工作区目录应删除');
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '合回完成后不应再有工作区记录');
});

// 私有：阻断首次删除后，用真实模拟 Git 注销工作区，再放回残留快照。
async function f_prepareUnregisteredResidue(t, unique) {
  const { agent, git } = f_world(t);
  const { worktree, rel } = await f_prepareCloseoutVerification(agent);
  f_observeCloseoutTests(t, rel, []);
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  const command = mgr.command('git');
  t.after(() => command.t_onRun(null));
  command.t_onRun(call => {
    if (!call.argv.includes('worktree') || !call.argv.includes('remove')) return undefined;
    return { status: 128, stdout: '', stderr: 'Directory not empty' };
  });
  await agent.run(['report', f_ID_A, '--summary', '自测通过', '--by', 'w1']);
  assert.match((await f_worktreeOf(agent, f_ID_A))?.reason ?? '', /Directory not empty/, '应已合回且首次删除失败');
  command.t_onRun(null);
  const removed = git.i_run(['worktree', 'remove', worktree.path]);
  assert.equal(removed.status, 0, '环境装配：Git 应注销工作区');
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  if (unique) f_write(worktree.path, 'notes.txt', '尚未交付');
  return { agent, git, worktree };
}

/**
 * 场景：工作区记录注销后残留只剩已入库内容时，同一条目重试清理应删目录并闭环。
 * 输入：【数据】已注销工作区的残留（仅已入库文件）；【接口】对原条目再次发起清理重试。
 * 预期：回执工作区状态 merged；残留目录删除、工作区记录清除；清理不新增提交。
 * 单号：BUG-20261203-004。
 */
test('注销工作区后只剩已入库残留可重试', async function testRetriesUnregisteredWorktreeResidue(t) {
  const { agent, git, worktree } = await f_prepareUnregisteredResidue(t, false);
  const before = f_commitsOf(git, f_ID_A);
  const retried = await f_retryCleanup(agent, f_ID_A);
  assert.equal(retried.worktreeState, 'merged', retried.reason);
  assert.equal(fs.existsSync(worktree.path), false, "残留目录应删除");
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, "工作区记录应清除");
  assert.deepEqual(f_commitsOf(git, f_ID_A), before, '清理不得重复提交');
});

/**
 * 场景：注销工作区的残留含未交付的独有文件时，清理保持待处理并指出文件路径。
 * 输入：【数据】残留含独有文件 notes.txt；【接口】发起清理重试。
 * 预期：回执状态 cleanup-pending；独有内容原样保留；提示定位 notes.txt。
 * 单号：BUG-20261203-004。
 */
test('注销工作区后有独有文件应标出路径并保留', async function testPreservesUniqueUnregisteredWorktreeFile(t) {
  const { agent, worktree } = await f_prepareUnregisteredResidue(t, true);
  const retried = await f_retryCleanup(agent, f_ID_A);
  assert.equal(retried.worktreeState, 'cleanup-pending', '含独有文件时保持待清理');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'notes.txt'), 'utf8'), '尚未交付', '独有内容应原样保留');
  assert.match(retried.reason, /notes\.txt/, '提示须定位未交付文件');
});

/**
 * 场景：注销工作区的残留同时含已入库文件、Git 忽略项与失效 .git 指针时，三类都视为可清内容。
 * 输入：【数据】残留含已入库文件、node_modules 忽略项与失效 .git 指针文件；【接口】发起
 * 清理重试。
 * 预期：忽略项不拦住清理；整个残留目录删除、工作区记录清除；清理不新增提交。
 * 单号：BUG-20261203-004（SPEC-01「或 Git 忽略项」分支；实际残留实例含 .DS_Store、失效
 * .git 指针与 node_modules 软链接，此用例覆盖其中的忽略项与指针文件两类）。
 */
test('注销工作区后 Git 忽略项可随重试清除', async function testPrunesIgnoredResidue(t) {
  const { agent, git, worktree } = await f_prepareUnregisteredResidue(t, false);
  f_write(worktree.path, 'node_modules/cache.bin', '依赖缓存内容\n');
  const before = f_commitsOf(git, f_ID_A);
  const retried = await f_retryCleanup(agent, f_ID_A);
  assert.equal(retried.worktreeState, 'merged', `Git 忽略项不应拦住清理：${retried.reason}`);
  assert.equal(fs.existsSync(worktree.path), false, '含忽略项的残留目录应整体删除');
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '清理完成后工作区记录应清除');
  assert.deepEqual(f_commitsOf(git, f_ID_A), before, '清理不得新增提交');
});

/**
 * 场景：注销工作区残留里的失效 .git 指针文件不应让残留被当作仍有效的工作区而退回老路。
 * 输入：【数据】残留含失效 .git 指针文件；【接口】发起清理重试。
 * 预期：失效指针不拦住清理（不走「工作区或工作分支已变化」老路）；整个残留目录删除、记录
 * 清除；清理不新增提交。
 * 单号：BUG-20261203-004。
 */
test('注销工作区后失效 git 指针文件不应挡住清理', async function testPrunesStaleGitPointerResidue(t) {
  const { agent, git, worktree } = await f_prepareUnregisteredResidue(t, false);
  fs.writeFileSync(path.join(worktree.path, '.git'), 'gitdir: ../.git/worktrees/REQ-20261008-001\n');
  const before = f_commitsOf(git, f_ID_A);
  const retried = await f_retryCleanup(agent, f_ID_A);
  assert.equal(retried.worktreeState, 'merged', `失效 .git 指针不应拦住清理：${retried.reason}`);
  assert.equal(fs.existsSync(worktree.path), false, '含失效指针的残留目录应整体删除');
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '清理完成后工作区记录应清除');
  assert.deepEqual(f_commitsOf(git, f_ID_A), before, '清理不得新增提交');
});

/**
 * 场景：注销工作区残留里已入库文件内容被改动（漂移）时不得静默删除，恢复后同一条目重试可继续。
 * 输入：【数据】残留里已入库文件内容与合回快照 / 提交树都不一致；【接口】先发起清理重试，
 * 人工把内容恢复成已入库版本后再重试。
 * 预期：第一次保持待清理、提示指出被改动文件路径、改动内容原样保留、现场保留；恢复后重试
 * 完成清理（目录删除、记录清除）。
 * 单号：BUG-20261203-004（SPEC-02 分支：内容漂移的已入库文件）。
 */
test('注销工作区后已入库文件被改动应保留且恢复后可重试', async function testPreservesModifiedCommittedResidueUntilRestored(t) {
  const { agent, worktree } = await f_prepareUnregisteredResidue(t, false);
  fs.writeFileSync(path.join(worktree.path, 'src/fix.js'), 'export const fix = 2;\n');
  const first = await f_retryCleanup(agent, f_ID_A);
  assert.equal(first.worktreeState, 'cleanup-pending', '已入库文件内容被改动时应保持待清理');
  assert.match(first.reason, /src\/fix\.js/, '提示须指出被改动文件的路径');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'src/fix.js'), 'utf8'), 'export const fix = 2;\n', '改动内容应原样保留');
  assert.equal(typeof (await f_worktreeOf(agent, f_ID_A))?.path, 'string', '现场应保留以便重试');
  // 输入：人工把残留恢复成已入库内容后重试。
  fs.writeFileSync(path.join(worktree.path, 'src/fix.js'), f_FIX_JS);
  const second = await f_retryCleanup(agent, f_ID_A);
  assert.equal(second.worktreeState, 'merged', `恢复已入库内容后重试应完成清理：${second.reason}`);
  assert.equal(fs.existsSync(worktree.path), false, '重试成功后残留目录应删除');
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '重试成功后工作区记录应清除');
});

/**
 * 场景：注销工作区残留含嵌套子目录独有文件与软链接时，都按未入库内容点名并保留。
 * 输入：【数据】残留含子目录独有文件与非忽略路径下的软链接；【接口】发起清理重试。
 * 预期：保持待清理；提示带相对路径点名子目录独有文件、点名软链接；两者原样保留，其余已入库
 * 残留不被部分删除。
 * 单号：BUG-20261203-004（SPEC-02 分支：嵌套独有文件与软链接）。
 */
test('注销工作区后嵌套独有文件与软链接应带路径点名并保留', async function testPreservesNestedUniqueAndSymlinkResidue(t) {
  const { agent, worktree } = await f_prepareUnregisteredResidue(t, false);
  f_write(worktree.path, 'notes/deep.txt', '子目录里的独有笔记\n');
  fs.symlinkSync('./src/fix.js', path.join(worktree.path, 'link.ln'));
  const retried = await f_retryCleanup(agent, f_ID_A);
  assert.equal(retried.worktreeState, 'cleanup-pending', '含嵌套独有文件或软链接时应保持待清理');
  assert.match(retried.reason, /notes\/deep\.txt/, '提示须带相对路径点名子目录里的独有文件');
  assert.match(retried.reason, /link\.ln/, '提示须点名无法按内容比对的软链接');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'notes/deep.txt'), 'utf8'), '子目录里的独有笔记\n', '嵌套独有文件应原样保留');
  assert.equal(fs.readlinkSync(path.join(worktree.path, 'link.ln')), './src/fix.js', '软链接应原样保留');
  assert.equal(fs.existsSync(path.join(worktree.path, 'src/fix.js')), true, '其余已入库残留不应被部分删除');
});

// 私有：让模拟 Git 在「合回整理提交的分组提交」落地的那一刻做一件事（BUG-20261203-006 补充用例的注入点）。
// 只命中工作区里主题为 feat:/fix: 的 commit，也就是合回整理提交的业务组（上报阶段的现场保存是 chore 主题、
// 规格映射核对是 doc 主题，都早于上报快照，在那两个时点留下的文件会被收编进提交计划，覆盖不到本单缺陷）；
// 命中一次后不再触发；返回 undefined 表示照常执行真实命令。
function f_atRegroupCommit(t, worktreePath, act) {
  let hit = false;
  t.after(() => mgr.command('git').t_onRun(null));
  mgr.command('git').t_onRun((call) => {
    if (hit || call.options.cwd !== worktreePath || call.argv[0] !== 'commit') return undefined;
    const message = call.argv[call.argv.indexOf('-m') + 1];
    if (typeof message !== 'string' || !/^(?:feat|fix): /.test(message)) return undefined;
    hit = true;
    act();
    return undefined;
  });
  return () => hit;
}

/**
 * 场景：整理提交后，工作区里同时有「提交计划外的业务文件」和「已随文档组提交的根发布文档」
 *（BUG-20261222-015 修订：根文档一律随本单 doc 组进 dev，不再有「暂不进 dev」归还形态）。
 * 输入：认领后写实现并改根 README.md（不写任何标记）；经 CLI 上报，模拟 Git 在业务组
 * 提交时留下一个计划外的业务文件。
 * 预期：停下合回（dev 不快进、记合回失败）；点名的是业务遗留路径，已随文档组提交的根发布文档不算
 *       遗留、不被点名，其改动已落在文档组提交里、内容原样保留等重试。
 * 单号：BUG-20261203-006 / BUG-20261222-015。
 */
test('BUG-20261203-006 遗留路径与已分组根文档并存时只点名遗留并停下合回', async function testGateNamesOnlyLeftoverBesideSparePaths(t) {
  const { agent, git } = f_world(t, { files: { 'README.md': '# 根目录说明\n\n基线版本。\n' } });
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  const leftover = 'src/leftover.js';
  const changedDoc = '# 根目录说明\n\n工作区里改过的版本。\n';
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  fs.writeFileSync(path.join(worktree.path, 'README.md'), changedDoc);
  const fired = f_atRegroupCommit(t, worktree.path, () => f_write(worktree.path, leftover, f_FIX_JS));
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  const text = report.out + report.err;
  // 预期：遗留判定只看计划外的业务路径
  assert.equal(fired(), true, '夹具应在整理提交时留下计划外的业务文件');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '有遗留业务文件时不得快进 dev');
  assert.ok(text.includes(leftover), `应点名遗留业务路径：${text}`);
  assert.equal(/未提交改动[^\n]*README\.md/.test(text), false, `根发布文档不算遗留，不应出现在遗留清单里：${text}`);
  assert.equal((await f_worktreeOf(agent, f_ID_A)).state, 'merge-failed', '应记录合回失败');
  assert.equal(fs.readFileSync(path.join(worktree.path, leftover), 'utf8'), f_FIX_JS, '遗留实现应保留');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'README.md'), 'utf8'), changedDoc, '根发布文档的改动应已落提交、内容原样保留');
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'README.md'), 'utf8'), '# 根目录说明\n\n基线版本。\n', '停下合回时看板目录的根文档不得被改写');
});

/**
 * 场景：兜底闸停下合回后，人工核对遗留文件，再重试合回。
 * 输入：批量领取并认领，写实现并改根 README.md（不写任何标记——BUG-20261222-015 起根文档一律
 *       随文档组进 dev）后上报；交回执触发合回，模拟 Git 在业务组提交留下计划外的业务文件，闸门
 *       停下（回执记合回失败、dev 不动、遗留文件保留在工作区）；注入只触发一次，随后人工核对后经
 *       atb run autocommit 用原运行重试。
 * 预期：重试完成合回——dev 快进、实现与遗留文件都进 dev、同一路径不重复出现在两笔提交里、
 *       根 README.md 随文档组提交进 dev（重试不重复）、主仓无未提交差异、工作区删除、记录清空、
 *       条目退出待人工确认。
 * 单号：BUG-20261203-006 / BUG-20261222-015。
 */
test('BUG-20261203-006 停下后人工重试可完成合回且不重复提交', async function testRetryAfterGateStopsCompletesMerge(t) {
  const { agent, git } = f_world(t, { files: { 'README.md': '# 根目录说明\n\n基线版本。\n' } });
  const next = await agent.json(['loop', 'next', '--by', 'b1', '--json']);
  const id = next.itemId;
  await agent.call(['claim', id, '--by', 'b1']);
  const worktree = await f_worktreeOf(agent, id);
  const leftover = 'src/leftover.js';
  const changedDoc = '# 根目录说明\n\n工作区里改过的版本。\n';
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  fs.writeFileSync(path.join(worktree.path, 'README.md'), changedDoc);
  const fired = f_atRegroupCommit(t, worktree.path, () => f_write(worktree.path, leftover, f_FIX_JS));
  await agent.run(['report', id, '--summary', '完成', '--by', 'b1', '--run', next.runId]);
  assert.equal((await f_worktreeOf(agent, id))?.state, 'active', '环境装配：批量流程里上报本身不触发合回');
  const first = await agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(fired() && first.autoCommit.status === 'failed', true, `环境装配：首次合回应被闸门停下：${JSON.stringify(first)}`);
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '闸门停下时 dev 不应前进');
  assert.equal((first.suspended?.reason ?? '').includes(leftover), true, `回执应点名遗留路径：${JSON.stringify(first)}`);
  assert.equal(fs.readFileSync(path.join(worktree.path, leftover), 'utf8'), f_FIX_JS, '停下时遗留文件应保留在工作区');
  // 输入：人工核对遗留文件后，用原运行重试合回（注入已触发过一次，不再留新文件）
  const receipt = await agent.json(['run', 'autocommit', next.runId]);
  const text = JSON.stringify(receipt);
  // 预期：人工核对后重试完成合回，重试前的分组提交不会被再提一遍
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, `重试后 dev 应快进：${text}`);
  assert.equal(receipt.autoCommit.status, 'committed', `重试应完成合回：${text}`);
  assert.equal((await agent.json(['confirm', 'list'])).items.some((item) => item.itemId === id), false, '重试成功后条目应退出待人工确认');
  const commits = f_commitsOf(git, id);
  assert.equal(commits.filter((commit) => commit.paths.includes('src/fix.js')).length, 1, `实现应恰好进一笔提交：${JSON.stringify(commits.map((c) => c.paths))}`);
  assert.equal(commits.filter((commit) => commit.paths.includes(leftover)).length, 1, `遗留文件应恰好进一笔提交：${JSON.stringify(commits.map((c) => c.paths))}`);
  assert.equal(commits.filter((commit) => commit.paths.includes('README.md')).length, 1, `根 README.md 应恰好随一笔文档提交进 dev：${JSON.stringify(commits.map((c) => c.paths))}`);
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'README.md'), 'utf8'), changedDoc, '根 README.md 应以本单改动内容进 dev 检出');
  assert.doesNotMatch(git.i_run(['status', '--porcelain', '-uall']).stdout, /README\.md/m, '主仓不应有根 README.md 的未提交差异');
  assert.equal(fs.existsSync(worktree.path), false, '重试成功后工作区目录应删除');
  assert.equal(await f_worktreeOf(agent, id), null, '重试成功后不应再有工作区记录');
});

/**
 * 场景：整理提交期间，一个已入库的业务文件在工作区被删除（遗留是「删除」而不是新文件）。
 * 输入：基线含 src/legacy.js；认领后写实现并上报，模拟 Git 在业务组提交时删掉 src/legacy.js。
 * 预期：停下合回——dev 不快进、点名被删路径、dev 上该文件仍在、工作区保留并记合回失败。
 * 单号：BUG-20261203-006。
 */
test('BUG-20261203-006 整理后遗留已入库文件的删除时停止合回', async function testGateStopsOnLeftoverDeletion(t) {
  const legacy = 'src/legacy.js';
  const { agent, git } = f_world(t, { files: { [legacy]: 'export const legacy = 1;\n' } });
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  const fired = f_atRegroupCommit(t, worktree.path, () => fs.rmSync(path.join(worktree.path, legacy)));
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  const text = report.out + report.err;
  assert.equal(fired(), true, '夹具应在整理提交时删掉一个已入库的业务文件');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '有计划外的删除时不得快进 dev');
  assert.ok(text.includes(legacy), `应点名被删除的遗留路径：${text}`);
  assert.equal(git.i_run(['show', `HEAD:${legacy}`]).stdout, 'export const legacy = 1;\n', 'dev 上的文件不应被删');
  assert.equal(fs.existsSync(path.join(worktree.path, legacy)), false, '工作区的删除现场应原样保留');
  assert.equal((await f_worktreeOf(agent, f_ID_A)).state, 'merge-failed', '应记录合回失败');
});

/**
 * 场景：整理提交后计划外的遗留路径超过 5 个。
 * 输入：认领后写实现并上报，模拟 Git 在业务组提交时留下 7 个计划外的业务文件。
 * 预期：停下合回；上报输出点名前 5 个路径并带「等」字提示还有更多；完整原因（工作区记录的
 *       errorFull）列出全部 7 个路径，供人工逐个核对。
 * 单号：BUG-20261203-006。
 */
test('BUG-20261203-006 遗留路径超过五个时点名前五个并保留完整清单', async function testGateListsFiveWithFullDetail(t) {
  const { agent, git } = f_world(t);
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  const leftovers = Array.from({ length: 7 }, (_, index) => `src/extra-${index}.js`);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  const fired = f_atRegroupCommit(t, worktree.path, () => {
    for (const rel of leftovers) f_write(worktree.path, rel, f_FIX_JS);
  });
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  const text = report.out + report.err;
  assert.equal(fired(), true, '夹具应在整理提交时留下 7 个计划外的业务文件');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '有遗留业务文件时不得快进 dev');
  const named = leftovers.filter((rel) => text.includes(rel));
  assert.ok(named.length >= 5, `至少应点名前 5 个遗留路径（实际 ${named.length}）：${text}`);
  assert.ok(/等/.test(text), `路径超过 5 个时应提示还有更多：${text}`);
  const record = fs.readdirSync(`${f_BOARD}/runtime`)
    .flatMap((entry) => `${f_BOARD}/runtime/${entry}`);
  assert.ok(Array.isArray(record), '运行数据目录应可读取');
  const recordDir = fs.existsSync(`${f_BOARD}/runtime/workspaces`) ? `${f_BOARD}/runtime/workspaces` : null;
  assert.ok(recordDir, `环境装配：应有工作区记录目录，实际 ${record.join('、')}`);
  const full = fs.readdirSync(recordDir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => fs.readFileSync(path.join(recordDir, name), 'utf8'))
    .join('\n');
  for (const rel of leftovers) assert.ok(full.includes(rel), `完整原因应列出全部遗留路径，缺 ${rel}`);
});

/**
 * 场景：根发布文档的改动出现在上报快照之后（现场保存以后才改），不在提交计划的排除集合里。
 * 输入：基线含根 README.md；认领后写实现并上报，模拟 Git 在业务组提交时改写根 README.md。
 * 预期：仍按遗留处理、停下合回——排除集合只认上报快照里的路径，快照之后才出现的改动未经核验，
 *       不得借「看起来像根发布文档」放行；dev 不快进、工作区保留并记合回失败。
 * 单号：BUG-20261203-006。
 */
test('BUG-20261203-006 快照之后才改的根发布文档不算归还路径', async function testGateStopsOnLateRootDocChange(t) {
  const baselineDoc = '# 根目录说明\n\n基线版本。\n';
  const { agent, git } = f_world(t, { files: { 'README.md': baselineDoc } });
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  const fired = f_atRegroupCommit(t, worktree.path, () => {
    fs.writeFileSync(path.join(worktree.path, 'README.md'), '# 根目录说明\n\n快照之后才改的版本。\n');
  });
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  const text = report.out + report.err;
  assert.equal(fired(), true, '夹具应在整理提交时才改写根发布文档');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '快照外的改动未经核验，不得快进 dev');
  assert.ok(text.includes('README.md'), `应点名快照之后才出现的根发布文档改动：${text}`);
  assert.equal((await f_worktreeOf(agent, f_ID_A))?.state, 'merge-failed', '应记录合回失败');
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'README.md'), 'utf8'), baselineDoc, '看板目录的根文档不得被未核验的改动覆盖');
});

/**
 * 场景：整理提交完成后，读取工作区改动的 Git 命令失败，闸门无法确认是否还有遗留。
 * 输入：认领后写实现并上报；模拟 Git 在业务组提交落地后，工作区里的 git status 一律失败。
 * 预期：按合回失败处理——dev 不快进、工作区与实现保留、记合回失败；不得在无法核对的情况下继续快进。
 * 单号：BUG-20261203-006。
 */
test('BUG-20261203-006 整理后读取工作区改动失败时按合回失败处理', async function testGateFailsWhenStatusUnreadable(t) {
  const { agent, git } = f_world(t);
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  let blocked = false;
  t.after(() => mgr.command('git').t_onRun(null));
  mgr.command('git').t_onRun((call) => {
    if (call.options.cwd !== worktree.path) return undefined;
    if (call.argv[0] === 'commit') {
      const message = call.argv[call.argv.indexOf('-m') + 1];
      if (typeof message === 'string' && /^(?:feat|fix): /.test(message)) blocked = true;
      return undefined;
    }
    if (blocked && call.argv.includes('status')) { return { status: 128, stdout: '', stderr: 'fatal: fixture: index.lock exists\n' }; }
    return undefined;
  });
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  const text = report.out + report.err;
  assert.equal(blocked, true, '夹具应在业务组提交后让 git status 失败');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, `无法核对遗留时不得快进 dev：${text}`);
  assert.match(text, /合回失败/, `应反馈合回失败：${text}`);
  assert.equal((await f_worktreeOf(agent, f_ID_A))?.state, 'merge-failed', '应记录合回失败');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'src/fix.js'), 'utf8'), f_FIX_JS, '实现应保留在工作区');
});

/**
 * 场景：工作区只改了根发布文档，没有任何实现或测试（业务与测试分组为空）。
 * 输入：基线含根 README.md；认领后只改根 README.md 并上报（BUG-20261222-015 修订：根文档一律
 *       随本单 doc 组进 dev，「只剩根文档」的改动直接进文档组提交，不再有归还形态，与同文件
 *       其余兜底闸用例同一语义迁移）。
 * 预期：合回照常完成——闸门不因「只剩根发布文档」停下；dev 上本单的提交是含根 README.md 与
 *       条目目录内文档的文档组提交，不含任何业务或测试文件；主仓无根文档未提交差异；
 *       工作区目录删除、记录清空，不留下合回失败。
 * 单号：BUG-20261203-006 / BUG-20261222-015。
 */
test('BUG-20261203-006 只改根发布文档没有实现时合回照常完成', async function testGateSparesWhenOnlyRootDocChanged(t) {
  const { agent, git } = f_world(t, { files: { 'README.md': '# 根目录说明\n\n基线版本。\n' } });
  const changedDoc = '# 根目录说明\n\n只改了根文档。\n';
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  fs.writeFileSync(path.join(worktree.path, 'README.md'), changedDoc);
  const report = await agent.run(['report', f_ID_A, '--summary', '只改发布文档', '--by', 'w1']);
  const text = report.out + report.err;
  assert.equal(report.code, 0, `上报本身应成功：${text}`);
  assert.equal(fs.existsSync(worktree.path), false, `提交计划为空时合回也应完成并删除工作区：${text}`);
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '合回完成后不应再有工作区记录');
  const commits = f_commitsOf(git, f_ID_A);
  assert.equal(commits.length > 0, true, '根文档与收口自动写入的测试报告应以文档组提交进 dev');
  const docCommit = commits.find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('README.md'));
  assert.ok(docCommit, `根 README.md 应随文档组提交进 dev：${JSON.stringify(commits.map((c) => [c.subject.slice(0, 40), c.paths]))}`);
  assert.equal(commits.every((commit) => commit.subject.startsWith('doc:')), true, `没有实现与测试时本单提交不应含业务或测试组：${JSON.stringify(commits.map((c) => c.subject.slice(0, 40)))}`);
  assert.equal(fs.readFileSync(path.join(f_ROOT, 'README.md'), 'utf8'), changedDoc, '根 README.md 应以本单改动内容进 dev 检出');
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '合回应快进 dev');
  assert.doesNotMatch(git.i_run(['status', '--porcelain', '-uall']).stdout, /README\.md/m, '主仓不应有根 README.md 的未提交差异');
});

/**
 * 场景：整理后遗留的只有别的条目目录里的文件（退回文件），且是别的条目目录下新增的文件。
 * 输入：看板里另有一条 Bug；认领需求后写实现，并在那条 Bug 的目录里新增一份文档，上报。
 * 预期：合回照常完成——dev 快进且实现进 dev、别的条目的新增文件不进任何提交、文件原样带回看板目录
 *       并保持未提交、工作区删除、记录清空。
 * 单号：BUG-20261203-006。
 */
test('BUG-20261203-006 只遗留别的条目目录新增文件时不拦截合回', async function testGateSparesUntrackedReturnedFile(t) {
  const other = { ...f_item('BUG-20261008-009'), type: 'bug' };
  const { agent, git } = f_world(t, { items: [f_item(f_ID_A), other] });
  // f_world 只装配需求目录；Bug 条目的目录由本用例按条目编号补上基线文档
  const bugRel = 'agent-team-board/data/bugs/BUG-20261008-009';
  const boardStatusFile = `${f_BOARD}/runtime/status/BUG-20261008-009.json`;
  const state = f_readJson(boardStatusFile);
  f_write(f_ROOT, `${bugRel}/README.md`, other.readme);
  git.i_run(['add', '-A', '--', bugRel]);
  git.i_run(['commit', '-m', 'chore: 基线补一条 Bug']);
  assert.equal(state.type, 'requirement', '环境装配：登记夹具按需求类型写入，本用例只借它的目录');
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  const returnedRel = `${bugRel}/notes-extra.md`;
  const returnedText = '# 补充说明\n\n别的条目目录里新增的文件。\n';
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  f_write(worktree.path, returnedRel, returnedText);
  const report = await agent.run(['report', f_ID_A, '--summary', '完成', '--by', 'w1']);
  const text = report.out + report.err;
  assert.equal(report.code, 0, `上报本身应成功：${text}`);
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, `dev 应快进：${text}`);
  const commits = f_commitsOf(git, f_ID_A);
  assert.equal(commits.some((commit) => commit.paths.includes('src/fix.js')), true, '实现应进 dev 的提交');
  assert.equal(commits.some((commit) => commit.paths.includes(returnedRel)), false, '别的条目的新增文件不得卷入本单提交');
  assert.equal(fs.readFileSync(path.join(f_ROOT, returnedRel), 'utf8'), returnedText, '退回文件应原样带回看板目录');
  assert.match(git.i_run(['status', '--porcelain', '-uall']).stdout, /\?\? agent-team-board\/data\/bugs\/BUG-20261008-009\/notes-extra\.md/m, '带回的文件应保持未提交');
  assert.equal(fs.existsSync(worktree.path), false, '合回后工作区目录应删除');
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '合回完成后不应再有工作区记录');
});

// 私有：BUG-20261203-004 补充用例的现场装配——与 f_prepareUnregisteredResidue 走同一条真实流程
//（认领、登记用例、上报、首次删除被 Git 拒绝、随后 Git 注销工作区），区别只是允许指定进入基线
// 提交的文件（files，相对项目根）和注销后残留下来的内容（residue：相对工作区路径 → 文本或二进制；
// 传空对象表示只留一个空目录）。上报前在工作区写入的本单改动（src/fix.js）与原装配一致。
// 不预置业务步骤的结果。
async function f_prepareResidueWorld(t, { files = {}, residue = {} } = {}) {
  const { agent, git } = f_world(t, { files });
  const { worktree, rel } = await f_prepareCloseoutVerification(agent);
  f_observeCloseoutTests(t, rel, []);
  f_write(worktree.path, 'src/fix.js', f_FIX_JS);
  const command = mgr.command('git');
  t.after(() => command.t_onRun(null));
  command.t_onRun(call => {
    if (!call.argv.includes('worktree') || !call.argv.includes('remove')) return undefined;
    return { status: 128, stdout: '', stderr: 'Directory not empty' };
  });
  await agent.run(['report', f_ID_A, '--summary', '自测通过', '--by', 'w1']);
  assert.match((await f_worktreeOf(agent, f_ID_A))?.reason ?? '', /Directory not empty/, '应已合回且首次删除失败');
  command.t_onRun(null);
  const removed = git.i_run(['worktree', 'remove', worktree.path]);
  assert.equal(removed.status, 0, '环境装配：Git 应注销工作区');
  fs.mkdirSync(worktree.path, { recursive: true });
  for (const [relPath, content] of Object.entries(residue)) {
    fs.mkdirSync(path.dirname(path.join(worktree.path, relPath)), { recursive: true });
    fs.writeFileSync(path.join(worktree.path, relPath), content);
  }
  return { agent, git, worktree };
}

// 私有：残留清理成功后的共同预期——清理结束、目录与记录都不在了。
async function f_assertResiduePruned(retried, agent, worktree) {
  assert.equal(retried.worktreeState, 'merged', `残留应随重试清理：${retried.reason}`);
  assert.equal(fs.existsSync(worktree.path), false, '残留目录应删除');
  assert.equal(retried.removed, true, '回执应报告工作区目录已不存在');
  assert.equal(await f_worktreeOf(agent, f_ID_A), null, '清理完成后工作区记录应清除');
}

/**
 * 场景：注销工作区的残留是空目录时，重试应直接删掉并闭环。
 * 输入：【数据】残留为空目录；【接口】发起清理重试。
 * 预期：空目录删除、工作区记录清除、清理结束；清理不新增提交。
 * 单号：BUG-20261203-004（SPEC-01 边界：空残留目录）。
 */
test('注销工作区后空残留目录可直接清掉', async function testPrunesEmptyUnregisteredResidue(t) {
  const { agent, git, worktree } = await f_prepareResidueWorld(t, { residue: {} });
  assert.deepEqual(fs.readdirSync(worktree.path), [], '环境装配：残留应是空目录');
  const before = f_commitsOf(git, f_ID_A);
  const retried = await f_retryCleanup(agent, f_ID_A);
  await f_assertResiduePruned(retried, agent, worktree);
  assert.deepEqual(f_commitsOf(git, f_ID_A), before, '清理不得新增提交');
});

/**
 * 场景：注销工作区残留的 .git 指针是绝对路径且指向本仓已删除的登记目录时，按残留口径清理。
 * 输入：【数据】残留含指向已不存在登记目录的绝对路径 .git 指针；【接口】发起清理重试。
 * 预期：不因指针存在去核对分支报「工作区或工作分支已变化」，按残留清理完成（目录删除、记录
 * 清除）；清理不新增提交。
 * 单号：BUG-20261203-004（失效 .git 指针的真实形态：绝对路径指向本仓已不存在的登记目录）。
 */
test('注销工作区后指向本仓已删登记的绝对路径指针不应挡住清理', async function testPrunesAbsoluteStalePointerResidue(t) {
  const { agent, git, worktree } = await f_prepareResidueWorld(t, { residue: { 'src/fix.js': f_FIX_JS } });
  const registration = path.join(f_ROOT, '.git', 'worktrees', f_ID_A);
  fs.writeFileSync(path.join(worktree.path, '.git'), `gitdir: ${registration}\n`);
  assert.equal(fs.existsSync(registration), false, '环境装配：登记目录应已不存在');
  const before = f_commitsOf(git, f_ID_A);
  const retried = await f_retryCleanup(agent, f_ID_A);
  await f_assertResiduePruned(retried, agent, worktree);
  assert.deepEqual(f_commitsOf(git, f_ID_A), before, '清理不得新增提交');
});

/**
 * 场景：注销工作区残留含与合回提交一致的已入库基线文件（不在回带清单）时，按可清内容处理。
 * 输入：【数据】残留含本单改动文件与内容一致的条目 design.md；【接口】发起清理重试。
 * 预期：与提交一致的文件不拦清理——整体清理完成（目录删除、记录清除）；清理不新增提交。
 * 单号：BUG-20261203-004（SPEC-01：与提交一致但不在回带清单里的文件）。
 */
test('注销工作区后未改动的已入库基线文件可随重试清除', async function testPrunesUnchangedBaselineResidue(t) {
  const designRel = `${f_itemRel(f_ID_A)}/design.md`;
  const { agent, git, worktree } = await f_prepareResidueWorld(t, { residue: { 'src/fix.js': f_FIX_JS, [designRel]: `# 设计 — ${f_ID_A}\n\n示例设计说明。\n` } });
  const before = f_commitsOf(git, f_ID_A);
  const retried = await f_retryCleanup(agent, f_ID_A);
  await f_assertResiduePruned(retried, agent, worktree);
  assert.deepEqual(f_commitsOf(git, f_ID_A), before, '清理不得新增提交');
});

/**
 * 场景：注销工作区残留含与合回提交逐字节一致的二进制已入库文件时，不应误判为独有文件。
 * 输入：【数据】项目入库二进制资源，残留含同内容二进制文件；【接口】发起清理重试。
 * 预期：二进制一致性比对生效——整体清理完成（目录删除、记录清除）；清理不新增提交。
 * 单号：BUG-20261203-004（SPEC-01：二进制已入库文件）。
 */
test('注销工作区后与提交一致的二进制文件不应被误判为独有文件', async function testPrunesCommittedBinaryResidue(t) {
  const binRel = 'assets/logo.bin';
  const binary = Buffer.from([0x00, 0xff, 0xfe, 0x80, 0x81, 0x41, 0x42, 0x00, 0x0a, 0xd8]);
  const { agent, git, worktree } = await f_prepareResidueWorld(t, {
    files: { [binRel]: binary },
    residue: { 'src/fix.js': f_FIX_JS, [binRel]: binary },
  });
  assert.equal(git.i_run(['show', `dev:${binRel}`]).status, 0, '环境装配：二进制文件应已入库');
  assert.deepEqual(fs.readFileSync(path.join(worktree.path, binRel)), binary, '环境装配：残留里的二进制内容应与提交一致');
  const before = f_commitsOf(git, f_ID_A);
  const retried = await f_retryCleanup(agent, f_ID_A);
  await f_assertResiduePruned(retried, agent, worktree);
  assert.deepEqual(f_commitsOf(git, f_ID_A), before, '清理不得新增提交');
});

/**
 * 场景：删除残留目录本身失败（如权限、磁盘写满）时保留现场，故障排除后同一条目重试完成清理。
 * 输入：【数据】残留含本单文件，文件系统注入删除失败故障；【接口】先发起清理重试（失败），
 * 撤掉故障后再重试。
 * 预期：第一次停在清理待处理并说明原因、不谎报已删除、残留内容与工作区记录保留、不新增提交；
 * 故障排除后重试完成清理。
 * 单号：BUG-20261203-004（SPEC-02 异常分支：残留删除失败与重试）。
 */
test('注销工作区后删除残留失败时保留现场且故障排除后可重试', async function testRetriesAfterResidueDeleteFailure(t) {
  const { agent, git, worktree } = await f_prepareResidueWorld(t, { residue: { 'src/fix.js': f_FIX_JS } });
  const fault = fs.t_inject({ op: 'rmSync', path: worktree.path, code: 'EACCES' });
  t.after(() => fault());
  const before = f_commitsOf(git, f_ID_A);
  const first = await f_retryCleanup(agent, f_ID_A);
  assert.equal(first.worktreeState, 'cleanup-pending', '删除失败时应保持待清理');
  assert.match(first.reason ?? '', /EACCES|删除|清理待处理/, '应说明清理没有完成的原因');
  assert.equal(first.removed, false, '回执不应谎报目录已删除');
  assert.equal(fs.readFileSync(path.join(worktree.path, 'src/fix.js'), 'utf8'), f_FIX_JS, '残留内容应原样保留');
  assert.equal(typeof (await f_worktreeOf(agent, f_ID_A))?.path, 'string', '工作区记录应保留以便重试');
  assert.deepEqual(f_commitsOf(git, f_ID_A), before, '失败的重试不得新增提交');
  // 输入：故障排除（撤掉注入）后重试。
  fault();
  const second = await f_retryCleanup(agent, f_ID_A);
  await f_assertResiduePruned(second, agent, worktree);
  assert.deepEqual(f_commitsOf(git, f_ID_A), before, '重试成功后也不得新增提交');
});

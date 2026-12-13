// BUG-20261212-012 合回盘点按提交历史列出路径的命令行黑盒用例：软链接在中间提交被加进版本库、
// 之后又被移除（磁盘保留、已忽略），最终差异里已没有它，但合回前的验证输入盘点仍按提交历史把它
// 列进名单，取指纹时对软链接抛「不是可安全回带的常规文件」，合回整体失败且面板归「原因未知」。
// 经 atb report 验证真实合回：净差异保留草稿和现场成果，排除已移除软链接。
// Git 走 litenvi-node 本地链接提供的双提交差异查询，项目数据只落内存卷。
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
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-mergeback-symlink-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'BUG-20261212-012';
const f_WS_FILE = `${f_BOARD}/runtime/workspaces/${f_ID}.json`;
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目在仓库里的相对目录（看板数据区，Bug 类型）。
const f_ITEM_REL = `agent-team-board/data/bugs/${f_ID}`;

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：在指定 Git 工作目录（看板目录或工作区）里执行 Git 命令，返回原始结果。
function f_gitAt(cwd, argv) {
  return child.spawnSync('git', argv, { cwd, encoding: 'utf8' });
}

// 私有：装配一个独立项目：内存卷里的看板目录、一条已计划的 Bug 条目、lint 脚本（触发合回前
// 验证的输入盘点），以及 dev 上的一笔基线提交。基线不含 node_modules，软链接由用例作为
// 「误提交的依赖链接」自行装配；node_modules 的忽略规则放在 dev 基线（litenvi-node 1.2.0 的
// 虚拟 Git 不能暂存被忽略路径，规则若在污染提交里才加，会在 lite 下成为计划外遗留——真实 Git
// 按最终差异会把它列进计划，不受此装配影响）。开发并发度固定为 1：上报当场合回
//（REQ-20261212-001 缺省并发模式不再当场合回，本单验证的是合回盘点本身）。
function f_world(t) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({
    name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' },
    scripts: { lint: 'node lint.js' },
  }, null, 2)}\n`);
  f_write(f_ROOT, 'lint.js', '// 示例 lint 脚本\n');
  // 上报当场合回：并发度 1（运行数据不进 Git）。
  f_write(f_ROOT, 'agent-team-board/runtime/dispatch/settings.json',
    JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
  // 条目夹具：Bug 三段、不带编号规格（避免触发规格映射核对），文案不含界面关键词。
  f_write(f_ROOT, `${f_ITEM_REL}/README.md`, `# ${f_ID} 合回盘点示例\n\n## 问题现象\n\n合回时被一个最终差异里不存在的路径卡住，说明文字足够长。\n\n## 复现步骤\n\n认领后在工作区开发并上报，说明文字足够长。\n\n## 期望行为\n\n合回只盘点最终差异与未提交改动，说明文字足够长。\n`);
  f_write(f_ROOT, `${f_ITEM_REL}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  f_write(f_ROOT, `${f_ITEM_REL}/test-cases.md`, `# 测试用例 — ${f_ID}\n\n## 用例统计\n\n示例：暂无可执行用例。\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'bug', title: `合回盘点示例 ${f_ID}`, status: 'planned', parent: null, owner: null,
    createdAt: '2026-12-13T00:00:00.000Z', updatedAt: '2026-12-13T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  // vendor 目录：软链接恢复时的指向目标（形态对齐真实事故的「指向依赖目录」）。
  f_write(f_ROOT, 'vendor/keep.txt', '');
  // 外部命令边界：项目 lint 脚本经虚拟 npm 执行，只记录调用并返回成功（合回前验证会跑 lint）。
  const lintCalls = [];
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, context) {
      lintCalls.push([argv.join(' '), context.cwd()]);
      return { status: 0, stdout: '', stderr: '' };
    },
  });
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, lintCalls };
}

// 私有：把工作分支污染成「软链接加过又移除」的现场：软链接进过提交历史、最终树里没有、
// 磁盘上仍是软链接、且已被 .gitignore 忽略。返回 dev 基线的忽略规则原文（供净零前置断言）。
// 内存 Git 不能暂存被忽略路径、不支持 rm --cached，故按三笔提交等效装配：暂撤忽略规则 →
// 提交软链接 → 移除软链接并恢复忽略规则；终态与真实事故一致（历史含该路径、最终差异净零、
// 磁盘链接保留且被忽略）。返回时工作区状态干净（忽略项不出现在 porcelain）。
function f_polluteBranchWithSymlink(t, wt) {
  const ignoreBase = f_gitAt(wt, ['show', 'HEAD:.gitignore']).stdout;
  assert.ok(ignoreBase.includes('node_modules/'), `前置：dev 基线忽略规则应含 node_modules：${ignoreBase}`);
  // 装配第 1 步：暂撤忽略规则（让软链接能进版本库）。
  f_write(wt, '.gitignore', ignoreBase.replace('node_modules/\n', ''));
  let r = f_gitAt(wt, ['add', '.gitignore']);
  assert.equal(r.status, 0, `前置：忽略规则暂撤应成功：${r.stderr || r.stdout}`);
  r = f_gitAt(wt, ['commit', '-m', 'chore: 暂撤忽略规则']);
  assert.equal(r.status, 0, `前置：忽略规则暂撤提交应成功：${r.stderr || r.stdout}`);
  // 装配第 2 步：软链接提交进版本库（内存 Git 对指向目录的链接无法按文件暂存，先指向普通
  // 文件提交，形态与真实事故一致：node_modules 以软链接进入历史）。
  fs.symlinkSync(path.join(wt, 'package.json'), path.join(wt, 'node_modules'));
  r = f_gitAt(wt, ['add', 'node_modules']);
  assert.equal(r.status, 0, `前置：软链接应能提交进版本库：${r.stderr || r.stdout}`);
  r = f_gitAt(wt, ['commit', '-m', 'chore: 误提交依赖软链接']);
  assert.equal(r.status, 0, `前置：软链接提交应成功：${r.stderr || r.stdout}`);
  // 装配第 3 步：移除软链接并恢复忽略规则（净零：.gitignore 回到 dev 原文、node_modules 出树）。
  r = f_gitAt(wt, ['rm', 'node_modules']);
  assert.equal(r.status, 0, `前置：软链接移除应成功：${r.stderr || r.stdout}`);
  f_write(wt, '.gitignore', ignoreBase);
  r = f_gitAt(wt, ['add', '.gitignore']);
  assert.equal(r.status, 0, `前置：忽略规则恢复暂存应成功：${r.stderr || r.stdout}`);
  r = f_gitAt(wt, ['commit', '-m', 'chore: 移除依赖软链接并恢复忽略']);
  assert.equal(r.status, 0, `前置：移除提交应成功：${r.stderr || r.stdout}`);
  // 磁盘上保留软链接（指向目录，形态与真实事故一致）；此时它已被忽略、不在版本库里。
  fs.symlinkSync(path.join(wt, 'vendor'), path.join(wt, 'node_modules'));
  return ignoreBase;
}

// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段）。
async function f_worktreeOf(agent, id) {
  return (await agent.json(['show', id])).worktree;
}

/**
 * 场景：中间提交曾包含软链接的分支经上报合回。
 * 输入：【Git】构造已移除的软链接、正常草稿提交与未提交的现场文件；【命令】认领后上报。
 * 预期：合回清单包含草稿和现场成果，dev 内容正确，软链接不进入分组提交，工作区被清理。
 * 单号：BUG-20261212-012
 */
test('SC-01 历史软链接不妨碍尚有真实净差异的分支合回', async function testPollutedBranchMergesBackAfterSymlinkRemoved(t) {
  const { agent, git } = f_world(t);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const claim = await agent.run(['claim', f_ID, '--by', 'w1']);
  assert.equal(claim.code, 0, `前置：认领应成功：${claim.err || claim.out}`);
  const worktree = await f_worktreeOf(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', '前置：认领应登记工作区路径');
  const wt = worktree.path;
  const ignoreBase = f_polluteBranchWithSymlink(t, wt);
  const history = f_gitAt(wt, ['log', '--format=%H', '--name-only', '--no-renames', 'dev..HEAD']).stdout;
  assert.ok(history.includes('node_modules'), `前置：提交历史应列出 node_modules：${history}`);
  assert.notEqual(f_gitAt(wt, ['show', 'HEAD:node_modules']).status, 0, '前置：最终树不应含 node_modules');
  assert.equal(f_gitAt(wt, ['show', 'HEAD:.gitignore']).stdout, ignoreBase, '前置：忽略规则应恢复至 dev 原文');
  assert.equal(f_gitAt(wt, ['status', '--porcelain', '-uall']).stdout, '', '前置：Git 应忽略留在磁盘上的链接');
  assert.equal(fs.lstatSync(path.join(wt, 'node_modules')).isSymbolicLink(), true, '前置：磁盘上仍应为软链接');

  f_write(wt, 'src/draft.js', '// 草稿成果\n');
  const add = f_gitAt(wt, ['add', 'src/draft.js']);
  assert.equal(add.status, 0, `前置：应暂存草稿文件：${add.stderr}`);
  const draft = f_gitAt(wt, ['commit', '-m', `feat: 草稿成果 ${f_ID}`]);
  assert.equal(draft.status, 0, `前置：应提交草稿文件：${draft.stderr}`);
  const diff = f_gitAt(wt, ['diff', '--name-only', '--no-renames', devBefore, 'HEAD']);
  assert.equal(diff.stdout, 'src/draft.js\n', `前置：双提交净差异只应包含草稿文件：${diff.stderr}`);
  f_write(wt, 'src/fix.js', '// 现场成果\n');
  const report = await agent.run(['report', f_ID, '--summary', '完成', '--by', 'w1']);

  // 预期 1：上报完成（SC-13 口径：合回结果在输出与工作区状态里体现，上报命令本身不失败）
  assert.equal(report.code, 0, `上报应完成：${report.err || report.out}`);
  // 预期 2：全程不出现「不是可安全回带的常规文件」（EXPECT-01：加过又移除的路径不再卡合回）
  const text = report.out + report.err;
  assert.doesNotMatch(text, /不是可安全回带的常规文件/, `合回输出不应再报非常规文件：${text.slice(0, 400)}`);
  // 预期 3：合回成功——dev 前进，工作区随清理删除（EXPECT-01 验收）
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '合回应使 dev 前进');
  assert.equal(fs.existsSync(f_WS_FILE), false, '合回成功后工作区记录应删除');
  assert.equal(await f_worktreeOf(agent, f_ID), null, '合回成功后详情不应再有工作区');
  // 验证分组提交自身和 dev 文件内容，分别检查草稿、未提交现场和历史软链接。
  const merged = f_gitAt(f_ROOT, ['log', '--format=%s%x00%H', '--name-only', '--no-renames', `${devBefore}..HEAD`]).stdout;
  const mergedPaths = merged.split('\n').filter((l) => l && !l.includes('\0'));
  assert.ok(mergedPaths.some((p) => p.endsWith('/test-report.md')), `上报生成的未提交文件应随合回进 dev：${merged}`);
  assert.ok(mergedPaths.includes('src/draft.js'), `草稿文件应进入 dev 分组提交：${merged}`);
  assert.ok(mergedPaths.includes('src/fix.js'), `上报时的现场文件应进入 dev 分组提交：${merged}`);
  assert.equal(f_gitAt(f_ROOT, ['show', 'HEAD:src/draft.js']).stdout, '// 草稿成果\n', 'dev 应保留草稿文件原文');
  assert.equal(f_gitAt(f_ROOT, ['show', 'HEAD:src/fix.js']).stdout, '// 现场成果\n', 'dev 应保留现场文件原文');
  assert.ok(merged.includes(f_ID), `dev 上应有本单提交：${merged}`);
  assert.ok(!mergedPaths.includes('node_modules'), `node_modules 不得进任何合回提交：${merged}`);
  // 预期 5：dev 最终树上没有 node_modules 路径（EXPECT-01：内容与形态都不带上去）
  const devTree = f_gitAt(f_ROOT, ['ls-tree', '--name-only', '-r', 'HEAD']).stdout.split('\n');
  assert.ok(!devTree.includes('node_modules'), `dev 树里不应有 node_modules：${devTree.filter((p) => p.includes('node_modules'))}`);
});

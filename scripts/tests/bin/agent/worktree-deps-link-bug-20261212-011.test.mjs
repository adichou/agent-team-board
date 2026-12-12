// BUG-20261212-011 工作区依赖软链接位置与合回全链路的命令行黑盒用例：认领创建的依赖链接应位于
// 工作区上一级（工作区存放根）并指向看板目录的那一份，工作区内不再出现 node_modules（修复目标
// 形态，design.md 方案 B）；依赖解析不回退；上报收口全链路合回成功；项目 .gitignore 不被改写。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），项目数据只落 lite 内存卷。
// 装配边界说明：本单的「合回失败：不是可安全回带的常规文件」一环需要真实 Git 对软链接的语义
// （带斜杠忽略规则不匹配软链接、add -A 收编软链接），lite 内存 Git 的最小忽略模型把 node_modules/
// 当目录前缀整体忽略、不枚举软链接条目，无法复现该语义；本文件在 lite 环境可表达的范围内部署
// 红灯（依赖链接位置 = 方案 B 的可观测目标形态）与护栏（依赖解析、全链路、.gitignore），真实 Git
// 语义的复现过程与结果单独记录在条目 test-cases.md（非登记证据）。工作区路径取自产品接口
//（atb show --json 的 worktree 字段），不写死目录约定。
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
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-deps-link-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_ID = 'BUG-20261212-011';
const f_ITEM = `agent-team-board/data/bugs/${f_ID}`;
const f_WORKTREE_HINT = '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）';
after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：bug 条目夹具正文——三段齐全，文案足够长，不含界面关键词。
function f_readme() {
  return `# ${f_ID} 工作区依赖软链接示例\n\n`
    + '## 问题现象\n\n认领创建工作区后，ATB 建的 node_modules 软链接没有被 Git 忽略，出现在未跟踪文件里，说明文字足够长。\n\n'
    + '## 复现步骤\n\n认领条目创建工作区，改一处源码后上报，观察保存现场提交与合回结果，说明文字足够长。\n\n'
    + '## 预期行为\n\n依赖软链接不进入版本库也不卡住合回，依赖解析与修复前一致，说明文字足够长。\n';
}

// 私有：条目用例文档。带 refs 时登记一条真实用例（驱动合回前验证，与实例中 litenvi 项目
// 登记用例后触发合回验证的条件一致）。
function f_testCasesDoc(refs = []) {
  const lines = [
    `# 测试用例 — ${f_ID}`, '',
    '## 用例统计', '',
    '样例项目：1 条登记用例，仅用于驱动收口验证。', '',
    '## 具体用例', '',
    '### EXPECT-01 收口验证样例', '',
    '##### SC-01 样例具名用例', '',
  ];
  for (const ref of refs) {
    lines.push('```code-ref-js', JSON.stringify(ref), '```', '');
  }
  return lines.join('\n');
}

// 私有：在某个目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：读条目详情里的工作区信息（atb show --json 的 worktree 字段）。
async function f_worktreeOf(agent, id) {
  return (await agent.json(['show', id])).worktree;
}

// 私有：用户级 node 命令替身——上报成功后的合回验证以 spawnSync('node', ['--test', …]) 同步运行
// 已登记用例，按项目既有装配遮蔽 node 同步面：--test 形态按 --test-name-pattern 提取目标文件内
// 的具名用例并回 TAP ok 行（不执行断言），其余同步面保持系统 node 原行为；异步面整体转发系统 node。
function f_installSyncNodeStub() {
  mgr.t_defineUserCommand('node', {
    i_run(argv, ctx, proc) {
      const nested = child.spawn('/mock-cmd/usr/local/bin/node', argv, {
        cwd: ctx.cwd(),
        env: { ...(ctx.options?.env ?? ctx.env) },
      });
      if (proc.stdin && nested.stdin) proc.stdin.pipe(nested.stdin);
      nested.stdout?.on('data', (chunk) => { proc.stdout.write(chunk); });
      nested.stderr?.on('data', (chunk) => { proc.stderr.write(chunk); });
      nested.once('error', (error) => { proc.stderr.write(`${error.message}\n`); });
      proc.once('exit', () => { nested.kill(); });
      ctx.onDispose?.(() => { nested.kill('SIGKILL'); });
      ctx.onSignal?.((signal) => { nested.kill(signal); return true; });
      nested.once('close', (code, signal) => {
        if (proc.stdin && nested.stdin) proc.stdin.unpipe(nested.stdin);
        proc.emit('exit', code ?? (signal ? null : 1), signal);
        proc.emit('close', code ?? (signal ? null : 1), signal);
      });
    },
    i_runSync(argv) {
      if (argv.includes('--test')) {
        let pattern = null;
        const files = [];
        for (let i = 0; i < argv.length; i++) {
          if (argv[i] === '--test-name-pattern') pattern = argv[++i] ?? null;
          else if (argv[i].startsWith('--test-name-pattern=')) pattern = argv[i].slice('--test-name-pattern='.length);
          else if (argv[i] !== '--' && !argv[i].startsWith('-')) files.push(argv[i]);
        }
        if (!files.length) return { status: 1, stdout: '', stderr: 'lite node 替身：--test 需要显式指定测试文件\n' };
        const titles = [];
        for (const file of files) {
          let source;
          try { source = fs.readFileSync(file, 'utf8'); } catch {
            return { status: 1, stdout: '', stderr: `Cannot find module '${file}'\n` };
          }
          for (const m of source.matchAll(/\b(?:test|it)(?:\.(?:skip|todo|only|concurrent))?\(\s*(['"])(.*?)\1/g)) titles.push(m[2]);
        }
        let regex = null;
        if (pattern) {
          try { regex = new RegExp(pattern); } catch {
            return { status: 1, stdout: '', stderr: `lite node 替身：--test-name-pattern 无效：${pattern}\n` };
          }
        }
        const rows = titles
          .filter((title) => !regex || regex.test(title))
          .map((title, index) => `ok ${index + 1} - ${title}`);
        return { status: 0, stdout: rows.length ? `TAP version 13\n${rows.join('\n')}\n` : '', stderr: '' };
      }
      if (argv.includes('-v') || argv.includes('--version')) return { status: 0, stdout: `${process.version}\n`, stderr: '' };
      return { status: 1, stdout: '', stderr: 'lite-cmd-node：node 入口的同步执行未实现（import 是异步的），请改用 spawn\n' };
    },
  });
}

// 私有：装配一个独立项目：内存卷里的看板目录、bug 条目、基线文件与真实 node_modules，
// dev 上有一笔基线提交；.gitignore 刻意只写带斜杠的 node_modules/（真实项目常见写法，
// 不匹配软链接——BUG-20261212-011 的触发条件）。开发并发度显式固定为 1（上报当场合回，
// REQ-20261212-001 起缺省为 3，显式固定后不受缺省值影响）。
// withCase：条目登记一条真实用例并在基线里放入对应测试文件（驱动合回前验证）。
function f_world(t, { withCase = false } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  f_installSyncNodeStub();
  // 用户级命令替身落内存卷 /mock/bin，卷复位即清；Git/子进程/fs 三个 mock 随用例结束还原。
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  const title = 'ATB 给条目工作区建的 node_modules 软链接未被忽略';
  f_write(f_ROOT, 'package.json', `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  f_write(f_ROOT, 'agent-team-board/runtime/dispatch/settings.json', JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
  // 看板目录里真实的依赖目录：认领时 ATB 提供的依赖链接应指向它。
  f_write(f_ROOT, 'node_modules/.keep', '');
  f_write(f_ROOT, `${f_ITEM}/README.md`, f_readme());
  f_write(f_ROOT, `${f_ITEM}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  f_write(f_ROOT, `${f_ITEM}/test-cases.md`, f_testCasesDoc(withCase ? [{ path: 'scripts/tests/deps-sample.test.mjs', method: 'testDepsSample' }] : []));
  if (withCase) {
    f_write(f_ROOT, 'scripts/tests/deps-sample.test.mjs',
      "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\n"
      + "test('依赖样例解析核对', function testDepsSample() { assert.equal(1 + 1, 2); });\n");
  }
  f_write(f_ROOT, `agent-team-board/runtime/status/${f_ID}.json`, JSON.stringify({
    id: f_ID, type: 'bug', title, status: 'planned', parent: null, owner: null,
    createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  const gitFace = i_gitFace(f_ROOT);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  gitFace.i_run(['init', '-b', 'dev']);
  gitFace.i_run(['add', '-A', '--', '.']);
  gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: gitFace };
}

// 私有：dev 上主题带该单号的提交，按时间升序。
function f_commitsOf(git, id) {
  return git.i_log().filter((commit) => commit.subject.includes(id));
}

/**
 * 场景：SC-01 认领创建的依赖链接位于工作区上一级，工作区内不再出现 node_modules。
 * 输入：【文件】项目 .gitignore 只有 node_modules/ 一条依赖忽略规则、看板目录有真实 node_modules；
 *      【命令】atb claim 认领创建工作区。
 * 预期：依赖链接建立在工作区存放根（<看板目录名>-worktrees/node_modules）并指向看板目录那一份；
 *      工作区目录内不再有 node_modules 条目——ATB 自己建的依赖链接由此不再出现在工作区 Git 状态、
 *      不会被「上报前保存现场」的 git add -A 收编，也不进 dev（EXPECT-01 的目标形态，design.md
 *      方案 B；真实 Git 下软链接不被 node_modules/ 忽略的连锁失败见 test-cases.md 复现记录）。
 * 单号：BUG-20261212-011（EXPECT-01）。
 */
test('SC-01 认领创建的依赖链接位于工作区上一级，工作区内不再出现 node_modules', async function testClaimPutsDepsLinkOutsideWorktree(t) {
  const { agent } = f_world(t);
  // 输入：认领创建工作区
  const claim = await agent.run(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID);
  assert.equal(claim.code, 0, `认领应成功：${claim.err || claim.out}`);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const boardDeps = fs.realpathSync(`${f_ROOT}/node_modules`);
  // 预期 1：依赖链接位于工作区上一级（工作区存放根），指向看板目录那一份
  const linkAtRoot = path.join(path.dirname(worktree.path), 'node_modules');
  assert.equal(fs.existsSync(linkAtRoot), true, `依赖链接应建立在工作区上一级：${linkAtRoot}`);
  assert.equal(fs.lstatSync(linkAtRoot).isSymbolicLink(), true, '工作区上一级的 node_modules 应是链接');
  assert.equal(fs.realpathSync(linkAtRoot), boardDeps, '依赖链接应指向看板目录的那一份');
  // 预期 2：工作区目录内不再有 node_modules（不进工作区 Git 状态、不被现场保存收编的前提）
  assert.equal(fs.existsSync(path.join(worktree.path, 'node_modules')), false,
    '工作区内不应再出现 ATB 依赖链接（它会以未跟踪形态进入 Git 并卡住合回）');
});

/**
 * 场景：SC-02 依赖解析不回退（护栏，不登记）。
 * 输入：【命令】atb claim。
 * 预期：从工作区出发沿 Node 的逐级向上解析规则能到达看板目录的依赖目录（链接指向看板目录那
 *      一份）；项目 .gitignore 逐字不变。
 * 单号：BUG-20261212-011（EXPECT-02 / EXPECT-04 护栏：现状已满足，修复不得回退）。
 */
test('SC-02 依赖解析不回退', async function testDependencyResolutionStaysReachable(t) {
  const { agent } = f_world(t);
  const ignoreBefore = fs.readFileSync(`${f_ROOT}/.gitignore`, 'utf8');
  // 输入：认领创建工作区
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  // 预期 1：从工作区沿父目录逐级向上能找到 ATB 提供的依赖目录（Node 模块解析规则），
  //         找到的目录指向看板目录那一份（链接在工作区内或上一级都满足解析可达）
  const boardDeps = fs.realpathSync(`${f_ROOT}/node_modules`);
  const candidates = [path.join(worktree.path, 'node_modules'), path.join(path.dirname(worktree.path), 'node_modules')];
  const reached = candidates.find((p) => fs.existsSync(p));
  assert.ok(reached, `从工作区出发应能按 Node 解析规则到达依赖目录（尝试过：${candidates.join('、')}）`);
  assert.equal(fs.realpathSync(reached), boardDeps, '可达的依赖目录应指向看板目录的那一份');
  // 预期 2：项目 .gitignore 逐字不变（ATB 不得改写项目忽略规则）
  assert.equal(fs.readFileSync(`${f_ROOT}/.gitignore`, 'utf8'), ignoreBefore, '认领不得改写项目 .gitignore');
});

/**
 * 场景：SC-03 上报收口全链路合回成功（护栏，不登记）。
 * 输入：【文件】条目登记一条真实用例并随基线入库；【命令】认领 → 工作区改一处源码 → atb report。
 * 预期：上报成功并当场合回合入 dev（并发度固定为 1）：dev 出现本单业务提交，提交与 dev 树里
 *      都没有 node_modules；条目不进入「待人工确认提交」（工作区状态不是 merge-failed）。
 * 单号：BUG-20261212-011（EXPECT-03 护栏；本用例跑在 lite 内存 Git 上，「不是可安全回带的常规
 *      文件」那一环需要真实 Git 软链接语义、无法在此复现，真实复现记录见条目 test-cases.md；
 *      本用例锁定合回主链路在修复后不回退）。
 */
test('SC-03 上报收口全链路合回成功不卡待人工确认', async function testReportMergeBackSucceedsWithoutDepsLink(t) {
  const { agent, git } = f_world(t, { withCase: true });
  // 输入：认领后只在工作区里改一处源码，然后上报
  const claim = await agent.run(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID);
  assert.equal(claim.code, 0, `认领应成功：${claim.err || claim.out}`);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  const report = await agent.run(['report', f_ID, '--summary', '完成修复', '--by', 'w1']);
  // 预期 1：上报与合回成功——条目不进入「待人工确认提交」
  assert.equal(report.code, 0, `上报与合回应成功：${report.out || report.err}`);
  const wt = await f_worktreeOf(agent, f_ID);
  assert.notEqual(wt?.state, 'merge-failed', `工作区不得停在合回失败，实际状态：${wt?.state}，原因：${wt?.reason || '（无）'}`);
  // 预期 2：本单业务提交进 dev，提交与 dev 树里都没有 node_modules
  const commits = f_commitsOf(git, f_ID);
  assert.ok(commits.some((commit) => commit.subject.startsWith('fix:') && commit.paths.includes('src/fix.js')),
    `dev 上应出现本单业务提交：${JSON.stringify(commits.map((c) => ({ subject: c.subject, paths: c.paths })))}`);
  assert.ok(!commits.some((commit) => commit.paths.includes('node_modules')),
    `本单提交里不得出现 node_modules：${JSON.stringify(commits.map((c) => ({ subject: c.subject, paths: c.paths })))}`);
  assert.equal(git.i_isCommitted('node_modules'), false, 'dev 上不得出现 node_modules 条目');
});

/**
 * 场景：SC-04 全流程不改写项目 .gitignore（护栏，不登记）。
 * 输入：【命令】认领 → 工作区改源码 → 上报合回。
 * 预期：项目 .gitignore 在认领、上报、合回之后逐字不变。
 * 单号：BUG-20261212-011（EXPECT-04 护栏：现状已满足，修复不得改写项目忽略规则）。
 */
test('SC-04 全流程不改写项目 .gitignore', async function testGitignoreUntouchedThroughFullFlow(t) {
  const { agent } = f_world(t);
  const ignoreBefore = fs.readFileSync(`${f_ROOT}/.gitignore`, 'utf8');
  // 输入：认领、改源码、上报
  await agent.call(['claim', f_ID, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_write(worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  const report = await agent.run(['report', f_ID, '--summary', '完成修复', '--by', 'w1']);
  // 预期：上报合回后 .gitignore 仍逐字相同（此断言同时守住 SC-03 的合回路径）
  assert.equal(report.code, 0, `上报与合回应成功：${report.out || report.err}`);
  assert.equal(fs.readFileSync(`${f_ROOT}/.gitignore`, 'utf8'), ignoreBefore, '全流程不得改写项目 .gitignore');
});

// 删除待接受条目时同步清理专属测试文件与登记为独占的夹具（BUG-20261124-002）终端入口用例：经 Agent CLI
// 驱动完整 atb 逻辑，环境数据仅落 lite 内存卷，Git 为内存仓库；故障只在环境边界注入（文件系统的删除与
// 写入、Git checkout / worktree 子命令）。覆盖面：清理范围与删除留痕、认不清归属的产物只提示、删除前检查
//（未提交改动阻止删除）与处理后重试、清理失败回滚（含恢复失败）、非 git 仓库；条目带工作区时两套检查
// 合并后的规则（工作区核对先于测试文件删除前检查、一次只报先命中的一类；都通过时两样都做且结果都说明；
// 执行中失败整体未删除，工作区已清理则不恢复）。工作区经真实命令流程造出：领取分析建工作区、按需写分析
// 测试文件、释放分析运行停放、退回待接受。工作区核对与清理本身由 REQ-20261126-005 提供并用它的用例
// 守护，本文件只验证它们与测试文件清理合并之后的行为。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 世界根：内存卷内的独立项目，每个用例整体重建
const f_ROOT = '/mock/item-delete';
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261001-001';
const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
const f_DOC_README = `agent-team-board/data/requirements/${f_ID}/README.md`;
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
// 样本文件（相对项目根）：专属测试文件（文件名以「-单号小写.test.mjs」结尾）、登记为独占的夹具、
// 文件名带单号但不是专属测试文件的夹具、单号后还接着别的词的测试文件、更长的别的单号、他人单号、
// 共享测试文件、不带单号的文件、测试目录之外的文件
const f_TEST = 'scripts/tests/bin/agent/sample-req-20261001-001.test.mjs';
const f_SECOND = 'scripts/tests/bin/agent/second-req-20261001-001.test.mjs';
const f_THIRD = 'scripts/tests/lib/third-req-20261001-001.test.mjs';
const f_EXCLUSIVE = 'scripts/tests/lib/sample-req-20261001-001.fixture.mjs';
const f_ID_FIXTURE = 'scripts/tests/lib/helper-req-20261001-001.mjs';
const f_EXTRA = 'scripts/tests/bin/agent/sample-req-20261001-001-extra.test.mjs';
const f_SIMILAR = 'scripts/tests/bin/agent/sample-req-20261001-0010.test.mjs';
const f_OTHER = 'scripts/tests/bin/agent/other-req-20261001-002.test.mjs';
const f_SHARED = 'scripts/tests/ui/requirements/shared.test.mjs';
const f_HELPER = 'scripts/tests/lib/helper.mjs';
const f_OUTSIDE = 'docs/sample-req-20261001-001.md';
const f_FILES = [f_TEST, f_SECOND, f_EXCLUSIVE, f_ID_FIXTURE, f_EXTRA, f_SIMILAR, f_OTHER, f_SHARED, f_HELPER, f_OUTSIDE];
// AI 分析写进条目工作区（不是看板目录）的测试文件：文件名是专属测试文件的形态，但只存在于工作区里
const f_WT_TEST = 'scripts/tests/bin/agent/analysis-req-20261001-001.test.mjs';
// 条目的工作区记录（应用数据，运行时目录，不进 git）
const f_WORKTREE_RECORD = `${f_BOARD}/runtime/workspaces/${f_ID}.json`;
const f_content = (file) => `// 样本：${file}\n`;
const f_path = (file) => `${f_ROOT}/${file}`;

// 私有：装配项目——条目（默认待接受）、样本文件与可选的 Git 基线。states 给样本文件制造基线提交之后的
// 未提交改动（untracked 未跟踪 / staged-new 暂存的新文件 / staged-modified 暂存的修改 / unstaged 未暂存的
// 修改 / deleted 工作区已删除）；没有出现在 states 里的文件都是「已入库且无未提交改动」。litenvi 为 true 时
// 项目清单声明 litenvi-node 依赖（启用 litenvi 的 Git 项目，领取分析时会创建条目工作区）。
function f_world(t, { git = true, files = f_FILES, states = {}, testCases = null, status = 'submitted', litenvi = false } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  for (const dir of ['scripts/tests/bin/agent', 'scripts/tests/lib', 'scripts/tests/ui/requirements', 'docs']) {
    fs.mkdirSync(`${f_ROOT}/${dir}`, { recursive: true });
  }
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.writeFileSync(f_STATUS, JSON.stringify({
    id: f_ID, type: 'requirement', status, title: '删除测试文件样本',
    createdAt: '2026-10-01T08:00:00.000Z', updatedAt: '2026-10-01T08:00:00.000Z', history: [],
  }));
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} 删除测试文件样本\n`);
  if (testCases) fs.writeFileSync(`${f_DOC}/test-cases.md`, testCases);
  if (litenvi) fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'demo', type: 'module', devDependencies: { 'litenvi-node': '0.1.0' } }));
  const f_isLate = (file) => states[file] === 'untracked' || states[file] === 'staged-new';
  for (const file of files) if (!f_isLate(file)) fs.writeFileSync(f_path(file), f_content(file));
  let gitFace = null;
  if (git) {
    const face = i_gitFace(f_ROOT);
    face.i_run(['init', '-b', 'dev']);
    fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
    face.i_run(['add', '--', '.gitignore', 'agent-team-board/data', ...(litenvi ? ['package.json'] : []), ...files.filter((file) => !f_isLate(file))]);
    face.i_run(['commit', '-m', 'chore: 测试仓库基线']);
    gitFace = i_gitFace(f_ROOT, face.i_run(['rev-parse', 'HEAD']).stdout.trim());
    for (const [file, state] of Object.entries(states)) {
      if (state === 'untracked' || state === 'staged-new') fs.writeFileSync(f_path(file), f_content(file));
      if (state === 'staged-modified') fs.writeFileSync(f_path(file), `${f_content(file)}// 暂存的修改\n`);
      if (state === 'unstaged') fs.writeFileSync(f_path(file), `${f_content(file)}// 未暂存的修改\n`);
      if (state === 'staged-new' || state === 'staged-modified') gitFace.i_run(['add', '--', file]);
      if (state === 'deleted') fs.rmSync(f_path(file));
    }
  }
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git: gitFace };
}

// 私有：条目用例文档——可用 code-ref-js 引用块登记共享测试文件里的用例，可用 item-exclusive-files 块
//（一行一个仓库相对路径）登记本条目独占的测试产物。
function f_casesDoc({ shared = false, exclusive = [] } = {}) {
  const parts = ['# 测试用例\n', '## 具体用例\n'];
  if (shared) {
    parts.push('### EXPECT 样本\n', '#### SC 样本\n', '样本说明。\n',
      '```code-ref-js\n' + JSON.stringify({ path: f_SHARED, method: 'testSharedCase' }) + '\n```\n');
  }
  if (exclusive.length) parts.push('### 本条目独占的测试产物\n', '```item-exclusive-files\n' + exclusive.join('\n') + '\n```\n');
  return parts.join('\n');
}

// 私有：文件现状快照——是否存在、内容原文、Git 状态行（无未提交改动为空串；行首空格是状态的一部分，保留）。
function f_snapshot(git, file) {
  const exists = fs.existsSync(f_path(file));
  return {
    exists,
    content: exists ? fs.readFileSync(f_path(file), 'utf8') : null,
    status: git.i_run(['status', '--porcelain', '--', file]).stdout.trimEnd(),
  };
}

// 私有：条目的删除留痕提交（主题带单号的提交）。
function f_traceCommits(git) {
  return git.i_log().filter((entry) => entry.subject.includes(f_ID));
}

// 私有：经真实命令给条目造一个停放的分析工作区——启用 litenvi 的 Git 项目领取分析时即创建条目工作区；
// withOutput 为真时在工作区里写一个分析测试文件（释放分析运行后，这份产出作为独有提交停放在书签分支
// 上，还没有合回 dev）；然后释放分析运行（工作区停放），最后人工把条目退回待接受。工作区路径与分支名
// 取自产品接口（atb show --json 的 worktree 字段），不写死目录约定。
async function f_parkWorktree(agent, id, { withOutput = false } = {}) {
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const run = await agent.json(['refine', 'next', '--by', 'r1', '--json']);
  if (withOutput) {
    fs.mkdirSync(path.dirname(path.join(run.worktree.path, f_WT_TEST)), { recursive: true });
    fs.writeFileSync(path.join(run.worktree.path, f_WT_TEST), f_content(f_WT_TEST));
  }
  await agent.call(['refine', 'release', run.runId, '--reason', '样本：分析中止，保留现场']);
  const view = (await agent.json(['show', id])).worktree;
  await agent.call(['status', id, 'submitted']);
  return view;
}

// 私有：工作区现场快照（只读）——目录是否存在、工作分支与书签分支是否存在及指向、工作区记录原文；
// 用于核对一次删除前后工作区有没有被动过。
function f_worktreeSnapshot(git, view) {
  const read = (branch) => git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]);
  const branch = read(view.branch);
  const bookmark = read(view.bookmark);
  return {
    dirExists: fs.existsSync(view.path),
    branchTip: branch.status === 0 ? branch.stdout.trim() : null,
    bookmarkTip: bookmark.status === 0 ? bookmark.stdout.trim() : null,
    record: fs.existsSync(f_WORKTREE_RECORD) ? fs.readFileSync(f_WORKTREE_RECORD, 'utf8') : null,
  };
}

/**
 * 场景：SC-01 删除条目时只同步删除专属测试文件和登记为独占的夹具，已入库的随删除留痕一起提交。
 * 输入：【Git】本单 2 个专属测试文件和 1 个在用例文档里登记为独占的夹具，均已入库且无未提交改动；
 * 【文件】文件名带单号但未登记的夹具、单号后还接着别的词的测试文件、更长的别的单号、他人单号、
 * 不带单号、测试目录之外各一个文件；执行 atb delete。
 * 预期：输出写「同步删除 3 个测试文件」并列出 3 个路径；需人工检查清单列出 2 个文件名带单号但未自动
 * 删除的文件；条目目录、状态文件和 3 个文件从磁盘消失；其余文件逐字不变；只有一条主题不变的删除
 * 留痕提交，同时包含条目目录和 3 个文件的删除。
 * 单号：BUG-20261124-002。
 */
test('SC-01 删除条目时只同步删除专属测试文件和登记为独占的夹具', async function testDeleteRemovesOnlyOwnedTestFiles(t) {
  // 输入：【Git】全部样本文件已入库；【文件】用例文档把 sample-req-20261001-001.fixture.mjs 登记为独占
  const { agent, git } = f_world(t, { testCases: f_casesDoc({ exclusive: [f_EXCLUSIVE] }) });
  const owned = [f_TEST, f_SECOND, f_EXCLUSIVE];
  for (const file of owned) assert.equal(f_snapshot(git, file).status, '', `基线：${file} 应已入库且无未提交改动`);
  assert.equal(f_traceCommits(git).length, 0, '基线：删除前没有本单的删除留痕提交');
  // 输入：终端执行 atb delete
  const result = await agent.run(['delete', f_ID]);
  assert.equal(result.code, 0, `删除应成功：${result.err}`);
  // 预期 1：输出说明同步删除的文件数量并列出 3 个路径
  assert.match(result.out, new RegExp(`已删除 ${f_ID}`), '输出应说明条目已删除');
  assert.match(result.out, /同步删除 3 个测试文件/, '输出应说明同步删除的测试文件数量');
  for (const file of owned) assert.ok(result.out.includes(file), `输出应列出已删除的文件：${file}`);
  // 预期 2：需人工检查清单列出 2 个文件名带单号、但不是专属测试文件也未登记为独占的文件，并提醒有认不出的夹具
  assert.match(result.out, /未自动删除，请人工检查/, '输出应有需人工检查清单');
  assert.ok(result.out.includes(f_ID_FIXTURE), `输出应提示未登记为独占的带单号夹具：${f_ID_FIXTURE}`);
  assert.ok(result.out.includes(f_EXTRA), `输出应提示单号后还接着别的词的测试文件：${f_EXTRA}`);
  assert.match(result.out, /无法识别/, '输出应提醒不带单号也未登记为独占的夹具系统无法识别');
  // 预期 3：别的单号、他人单号、不带单号、测试目录之外的文件不出现在输出里
  for (const file of [f_SIMILAR, f_OTHER, f_SHARED, f_HELPER, f_OUTSIDE]) {
    assert.ok(!result.out.includes(file), `输出不应提到与本单清理无关的文件：${file}`);
  }
  // 预期 4：条目目录、状态文件与 3 个文件从磁盘消失
  assert.equal(fs.existsSync(f_DOC), false, '条目目录应已移除');
  assert.equal(fs.existsSync(f_STATUS), false, '状态文件应已移除');
  for (const file of owned) assert.equal(fs.existsSync(f_path(file)), false, `${file} 应从磁盘删除`);
  // 预期 5：未参与删除的文件逐字不变
  for (const file of [f_ID_FIXTURE, f_EXTRA, f_SIMILAR, f_OTHER, f_SHARED, f_HELPER, f_OUTSIDE]) {
    assert.equal(fs.readFileSync(f_path(file), 'utf8'), f_content(file), `${file} 不得删除或改写`);
  }
  // 预期 6：只有一条主题不变的删除留痕提交，同时包含条目目录和 3 个文件的删除，工作区不留差异
  const traces = f_traceCommits(git);
  assert.equal(traces.length, 1, '删除应只产生一条留痕提交');
  assert.ok(traces[0].subject.startsWith('doc: 删除待接受条目'), `留痕提交主题应保持不变：${traces[0].subject}`);
  assert.ok(traces[0].paths.includes(f_DOC_README), '留痕提交应包含条目目录的删除');
  for (const file of owned) assert.ok(traces[0].paths.includes(file), `留痕提交应包含 ${file} 的删除`);
  assert.ok(!traces[0].paths.includes(f_ID_FIXTURE), '留痕提交不得卷入未登记为独占的夹具');
  assert.ok(!traces[0].paths.includes(f_OTHER), '留痕提交不得卷入他人单号的测试文件');
  for (const file of owned) {
    assert.equal(git.i_isCommitted(file), false, `${file} 删除后不应仍在 HEAD 里`);
    assert.equal(git.i_run(['status', '--porcelain', '--', file]).stdout.trim(), '', `${file} 的删除不应滞留在工作区`);
  }
});

/**
 * 场景：SC-02 共享测试文件和超出测试目录的登记路径不删除，在结果里列为需人工检查。
 * 输入：【Git】本单的专属测试文件、独占夹具、共享测试文件均已入库；【文件】本单 test-cases.md 用引用块
 * 登记了共享文件里的用例，独占清单里除了夹具还误写了测试目录之外的一个文档；执行 atb delete。
 * 预期：输出列出同步删除的 2 个文件；需人工检查清单列出共享文件和测试目录之外的文档；这两个文件逐字
 * 不变、仍在 HEAD、工作区无差异；留痕提交不包含它们。
 * 单号：BUG-20261124-002。
 */
test('SC-02 认不清归属的产物不删除并在结果里列为需人工检查', async function testUnclearOwnershipKeptAndHinted(t) {
  // 输入：【Git】样本文件已入库；【文件】用例文档登记了共享文件里的用例，独占清单里误写了测试目录之外的文档
  const { agent, git } = f_world(t, {
    files: [f_TEST, f_EXCLUSIVE, f_SHARED, f_OUTSIDE, f_OTHER],
    testCases: f_casesDoc({ shared: true, exclusive: [f_EXCLUSIVE, f_OUTSIDE] }),
  });
  assert.equal(git.i_isCommitted(f_SHARED), true, '基线：共享测试文件应在基线提交里');
  assert.equal(git.i_isCommitted(f_OUTSIDE), true, '基线：测试目录之外的文档应在基线提交里');
  // 输入：终端执行 atb delete
  const result = await agent.run(['delete', f_ID]);
  assert.equal(result.code, 0, `删除应成功：${result.err}`);
  // 预期 1：只有专属测试文件和测试目录内的独占夹具被同步删除
  assert.match(result.out, /同步删除 2 个测试文件/, '输出应说明同步删除的测试文件数量');
  assert.ok(result.out.includes(f_TEST), `输出应列出已删除的专属测试文件：${f_TEST}`);
  assert.ok(result.out.includes(f_EXCLUSIVE), `输出应列出已删除的独占夹具：${f_EXCLUSIVE}`);
  // 预期 2：共享文件和测试目录之外的登记路径列入需人工检查清单
  assert.match(result.out, /未自动删除，请人工检查/, '输出应有需人工检查清单');
  assert.ok(result.out.includes(f_SHARED), `输出应提示未删除的共享测试文件：${f_SHARED}`);
  assert.ok(result.out.includes(f_OUTSIDE), `输出应提示超出测试目录的登记路径：${f_OUTSIDE}`);
  // 预期 3：共享文件和测试目录之外的文档逐字不变、仍在 HEAD、工作区无差异
  for (const file of [f_SHARED, f_OUTSIDE]) {
    assert.equal(fs.readFileSync(f_path(file), 'utf8'), f_content(file), `${file} 不得删除或改写`);
    assert.equal(git.i_isCommitted(file), true, `${file} 应仍在 HEAD 里`);
    assert.equal(git.i_run(['status', '--porcelain', '--', file]).stdout.trim(), '', `${file} 不应产生工作区差异`);
  }
  // 预期 4：留痕提交只包含条目目录和 2 个已删除文件
  const traces = f_traceCommits(git);
  assert.equal(traces.length, 1, '删除应只产生一条留痕提交');
  assert.ok(traces[0].paths.includes(f_TEST), '留痕提交应包含专属测试文件的删除');
  assert.ok(traces[0].paths.includes(f_EXCLUSIVE), '留痕提交应包含独占夹具的删除');
  assert.ok(!traces[0].paths.includes(f_SHARED), '留痕提交不得包含共享测试文件');
  assert.ok(!traces[0].paths.includes(f_OUTSIDE), '留痕提交不得包含测试目录之外的文档');
});

/**
 * 场景：SC-03 未跟踪的专属测试文件会阻止删除并列出冲突路径，处理后从同一入口重试成功。
 * 输入：【Git】本单的专属测试文件还没有提交（未跟踪）；执行 atb delete；随后把它提交入库，再次执行。
 * 预期：第一次退出码为 1，拒绝信息列出未跟踪的文件；条目目录、状态文件和全部文件原样保留，没有留痕
 * 提交；提交入库后重试成功，输出列出该文件，留痕提交包含它的删除。
 * 单号：BUG-20261124-002。
 */
test('SC-03 未跟踪的专属测试文件阻止删除，处理后可重试', async function testUntrackedTestFileBlocksDeleteThenRetrySucceeds(t) {
  // 输入：【Git】专属测试文件在基线提交之后才写入（未跟踪）
  const { agent, git } = f_world(t, { files: [f_TEST, f_OTHER], states: { [f_TEST]: 'untracked' } });
  assert.equal(f_snapshot(git, f_TEST).status, `?? ${f_TEST}`, '基线：专属测试文件应是未跟踪状态');
  // 输入：终端执行 atb delete
  const blocked = await agent.run(['delete', f_ID]);
  // 预期 1：删除被阻止（退出码 1），拒绝信息指出未删除并列出冲突路径
  assert.equal(blocked.code, 1, `有未提交改动时删除应被阻止：${blocked.out}`);
  assert.match(blocked.err, new RegExp(`未删除 ${f_ID}`), '拒绝信息应说明条目未被删除');
  assert.ok(blocked.err.includes(f_TEST), `拒绝信息应列出有未提交改动的文件：${f_TEST}`);
  assert.ok(!blocked.out.includes('✓ 已删除'), '删除被阻止时不得输出已删除的结论');
  // 预期 2：条目目录、状态文件和文件都原样保留，Git 状态不变，没有留痕提交
  assert.equal(fs.existsSync(f_DOC), true, '删除被阻止时条目目录应保留');
  assert.equal(fs.existsSync(f_STATUS), true, '删除被阻止时状态文件应保留');
  assert.equal(fs.readFileSync(f_path(f_TEST), 'utf8'), f_content(f_TEST), '未跟踪的测试文件不得删除或改写');
  assert.equal(f_snapshot(git, f_TEST).status, `?? ${f_TEST}`, '未跟踪的测试文件应仍是未跟踪状态');
  assert.equal(fs.readFileSync(f_path(f_OTHER), 'utf8'), f_content(f_OTHER), '他人单号的测试文件不得删除或改写');
  assert.equal(f_traceCommits(git).length, 0, '删除被阻止时不应产生留痕提交');
  // 输入：处理后重试——把未跟踪的测试文件提交入库，再从同一入口删除
  git.i_run(['add', '--', f_TEST]);
  git.i_run(['commit', '-m', 'chore: 入库分析用例']);
  const retried = await agent.run(['delete', f_ID]);
  // 预期 3：重试成功，输出列出该文件，留痕提交包含它的删除
  assert.equal(retried.code, 0, `处理后的重试应成功：${retried.err}`);
  assert.match(retried.out, /同步删除 1 个测试文件/, '重试成功的输出应说明同步删除的测试文件数量');
  assert.ok(retried.out.includes(f_TEST), `重试成功的输出应列出已删除的文件：${f_TEST}`);
  assert.equal(fs.existsSync(f_DOC), false, '重试成功后条目目录应已移除');
  assert.equal(fs.existsSync(f_path(f_TEST)), false, '重试成功后测试文件应从磁盘删除');
  const traces = f_traceCommits(git);
  assert.equal(traces.length, 1, '重试应只产生一条留痕提交');
  assert.ok(traces[0].paths.includes(f_TEST), '留痕提交应包含测试文件的删除');
});

/**
 * 场景：SC-04 已入库的专属测试文件有暂存或未暂存改动时阻止删除，现状不被改变。
 * 输入：【Git】4 个专属测试文件各有一种未提交改动——暂存的修改、未暂存的修改、暂存的新文件、工作区
 * 已删除；执行 atb delete。
 * 预期：退出码为 1，拒绝信息列出全部 4 个冲突路径；条目目录和状态文件保留；4 个文件的内容与 Git
 * 状态和删除前逐项相同；没有留痕提交。
 * 单号：BUG-20261124-002。
 */
test('SC-04 专属测试文件有暂存或未暂存改动时阻止删除且现状不变', async function testDirtyTrackedTestFilesBlockDeleteWithoutChanges(t) {
  // 输入：【Git】4 个专属测试文件在基线提交之后各制造一种未提交改动
  const { agent, git } = f_world(t, {
    files: [f_TEST, f_SECOND, f_EXCLUSIVE, f_THIRD, f_OTHER],
    states: { [f_TEST]: 'staged-modified', [f_SECOND]: 'unstaged', [f_EXCLUSIVE]: 'staged-new', [f_THIRD]: 'deleted' },
  });
  const dirty = [f_TEST, f_SECOND, f_EXCLUSIVE, f_THIRD];
  const before = Object.fromEntries(dirty.map((file) => [file, f_snapshot(git, file)]));
  assert.equal(before[f_TEST].status, `M  ${f_TEST}`, '基线：第一个文件应是暂存的修改');
  assert.equal(before[f_SECOND].status, ` M ${f_SECOND}`, '基线：第二个文件应是未暂存的修改');
  assert.equal(before[f_EXCLUSIVE].status, `A  ${f_EXCLUSIVE}`, '基线：第三个文件应是暂存的新文件');
  assert.equal(before[f_THIRD].status, ` D ${f_THIRD}`, '基线：第四个文件应是工作区已删除');
  // 输入：终端执行 atb delete
  const result = await agent.run(['delete', f_ID]);
  // 预期 1：删除被阻止（退出码 1），拒绝信息列出全部冲突路径
  assert.equal(result.code, 1, `有未提交改动时删除应被阻止：${result.out}`);
  assert.match(result.err, new RegExp(`未删除 ${f_ID}`), '拒绝信息应说明条目未被删除');
  for (const file of dirty) assert.ok(result.err.includes(file), `拒绝信息应列出有未提交改动的文件：${file}`);
  // 预期 2：条目目录和状态文件保留
  assert.equal(fs.existsSync(f_DOC), true, '删除被阻止时条目目录应保留');
  assert.equal(fs.existsSync(f_STATUS), true, '删除被阻止时状态文件应保留');
  // 预期 3：4 个文件是否存在、内容原文、Git 状态都和删除前逐项相同
  for (const file of dirty) assert.deepEqual(f_snapshot(git, file), before[file], `${file} 的现状不应被改变`);
  assert.equal(f_traceCommits(git).length, 0, '删除被阻止时不应产生留痕提交');
});

/**
 * 场景：SC-05 某个测试文件删除失败时保留条目、恢复本次已删除的文件，排除故障后可从同一入口重试。
 * 输入：【Git】本单 2 个专属测试文件均已入库且无未提交改动；【故障】路径排在后面的那个文件删除
 * （rmSync / unlinkSync）返回 EACCES；执行 atb delete；随后移除故障，再次执行。
 * 预期：第一次退出码为 1，拒绝信息指出删除失败的文件和原因；条目目录与状态文件保留；先删掉的文件已
 * 恢复成原内容、Git 无差异；没有留痕提交。移除故障后重试成功，两个文件都被删除。
 * 单号：BUG-20261124-002。
 */
test('SC-05 测试文件删除失败时保留条目并恢复已删除的文件，处理后可重试', async function testFailedRemovalKeepsItemRestoresFilesThenRetrySucceeds(t) {
  // 输入：【Git】2 个专属测试文件已入库；【故障】路径排在后面的 second-req-20261001-001.test.mjs 删除返回 EACCES
  const { agent, git } = f_world(t, { files: [f_TEST, f_SECOND, f_OTHER] });
  assert.ok(f_TEST < f_SECOND, '装配：注入故障的文件应在路径排序上排在后面，前一个文件会先被删除');
  const removeRm = fs.t_inject({ op: 'rmSync', matches: (target) => target.endsWith(f_SECOND), code: 'EACCES' });
  const removeUnlink = fs.t_inject({ op: 'unlinkSync', matches: (target) => target.endsWith(f_SECOND), code: 'EACCES' });
  let failed;
  try {
    // 输入：终端执行 atb delete
    failed = await agent.run(['delete', f_ID]);
  } finally { removeRm(); removeUnlink(); }
  // 预期 1：删除失败时退出码为 1，拒绝信息指出删除失败的文件、带出原因，并说明条目未被删除
  assert.equal(failed.code, 1, `测试文件删除失败时命令应失败退出：${failed.out}`);
  assert.match(failed.err, new RegExp(`未删除 ${f_ID}`), '拒绝信息应说明条目未被删除');
  assert.match(failed.err, new RegExp(`删除失败[^\\n]*${f_SECOND}`), `拒绝信息应指出删除失败的文件：${f_SECOND}`);
  assert.match(failed.err, /EACCES/, '拒绝信息应带出失败原因');
  // 预期 2：条目目录与状态文件保留，没有留痕提交
  assert.equal(fs.existsSync(f_DOC), true, '测试文件删除失败时条目目录应保留');
  assert.equal(fs.existsSync(f_STATUS), true, '测试文件删除失败时状态文件应保留');
  assert.equal(f_traceCommits(git).length, 0, '测试文件删除失败时不应产生留痕提交');
  // 预期 3：先删掉的文件已恢复成原内容且 Git 无差异；删除失败的文件保持原样、仍在 HEAD
  assert.equal(f_snapshot(git, f_TEST).content, f_content(f_TEST), `本次已删除的 ${f_TEST} 应恢复成原内容`);
  assert.equal(f_snapshot(git, f_TEST).status, '', `恢复后的 ${f_TEST} 不应留下 Git 差异`);
  assert.deepEqual(f_snapshot(git, f_SECOND), { exists: true, content: f_content(f_SECOND), status: '' }, '删除失败的文件应保持原样');
  assert.equal(git.i_isCommitted(f_SECOND), true, '删除失败的文件应仍在 HEAD 里');
  // 输入：排除故障后从同一入口重试
  const retried = await agent.run(['delete', f_ID]);
  // 预期 4：重试成功，两个文件都被删除
  assert.equal(retried.code, 0, `排除故障后的重试应成功：${retried.err}`);
  assert.match(retried.out, /同步删除 2 个测试文件/, '重试成功的输出应说明同步删除的测试文件数量');
  assert.equal(fs.existsSync(f_DOC), false, '重试成功后条目目录应已移除');
  assert.equal(fs.existsSync(f_path(f_TEST)), false, '重试成功后前一个测试文件应从磁盘删除');
  assert.equal(fs.existsSync(f_path(f_SECOND)), false, '重试成功后后一个测试文件应从磁盘删除');
});

/**
 * 场景：SC-06 已删除的测试文件恢复也失败时，明确列出未能恢复的路径。
 * 输入：【Git】本单 2 个专属测试文件均已入库且无未提交改动；【故障】路径排在后面的那个文件删除返回
 * EACCES；对先删掉的文件，写回（writeFileSync）和 git checkout 都返回错误；执行 atb delete。
 * 预期：退出码为 1，拒绝信息同时指出删除失败的文件和未能恢复的文件；条目目录与状态文件保留；没有
 * 留痕提交；删除失败的文件保持原样。
 * 单号：BUG-20261124-002。
 */
test('SC-06 已删除的测试文件恢复失败时明确列出未恢复的路径', async function testRestoreFailureListsUnrestoredPaths(t) {
  // 输入：【Git】2 个专属测试文件已入库；【故障】后一个文件删除失败，前一个文件的写回与 git checkout 都失败
  const { agent, git } = f_world(t, { files: [f_TEST, f_SECOND, f_OTHER] });
  const matchesFirst = (target) => target.endsWith(f_TEST);
  const removeRm = fs.t_inject({ op: 'rmSync', matches: (target) => target.endsWith(f_SECOND), code: 'EACCES' });
  const removeUnlink = fs.t_inject({ op: 'unlinkSync', matches: (target) => target.endsWith(f_SECOND), code: 'EACCES' });
  const removeWrite = fs.t_inject({ op: 'writeFileSync', matches: matchesFirst, code: 'EACCES' });
  const removeCheckout = mgr.command('git').t_inject({ subcommand: 'checkout', exit: 1, stderr: 'fatal: unable to write file' });
  let failed;
  try {
    // 输入：终端执行 atb delete
    failed = await agent.run(['delete', f_ID]);
  } finally { removeRm(); removeUnlink(); removeWrite(); removeCheckout(); }
  // 预期 1：退出码为 1，拒绝信息分别指出删除失败的文件和未能恢复的文件
  assert.equal(failed.code, 1, `恢复失败时命令应失败退出：${failed.out}`);
  assert.match(failed.err, new RegExp(`未删除 ${f_ID}`), '拒绝信息应说明条目未被删除');
  assert.match(failed.err, new RegExp(`删除失败[^\\n]*${f_SECOND}`), `拒绝信息应指出删除失败的文件：${f_SECOND}`);
  assert.match(failed.err, new RegExp(`未能恢复[^\\n]*${f_TEST}`), `拒绝信息应指出未能恢复的文件：${f_TEST}`);
  // 预期 2：条目目录与状态文件保留，没有留痕提交
  assert.equal(fs.existsSync(f_DOC), true, '恢复失败时条目目录应保留');
  assert.equal(fs.existsSync(f_STATUS), true, '恢复失败时状态文件应保留');
  assert.equal(f_traceCommits(git).length, 0, '恢复失败时不应产生留痕提交');
  // 预期 3：删除失败的文件保持原样、仍在 HEAD
  assert.deepEqual(f_snapshot(git, f_SECOND), { exists: true, content: f_content(f_SECOND), status: '' }, '删除失败的文件应保持原样');
  assert.equal(git.i_isCommitted(f_SECOND), true, '删除失败的文件应仍在 HEAD 里');
});

/**
 * 场景：SC-07 非 git 仓库删除条目同样清理专属测试文件和登记为独占的夹具，不做删除前检查。
 * 输入：【文件】非 git 项目里的待接受条目、本单的专属测试文件、登记为独占的夹具、他人单号的测试文件；
 * 执行 atb delete。
 * 预期：命令成功退出并照旧提示非 git 仓库；输出写「同步删除 2 个测试文件」并列出两个路径；条目目录和
 * 两个文件从磁盘消失；他人单号的文件逐字不变。
 * 单号：BUG-20261124-002。
 */
test('SC-07 非 git 仓库删除条目同样清理专属测试文件和独占夹具', async function testDeleteWithoutGitStillRemovesOwnedTestFiles(t) {
  // 输入：【文件】非 git 项目，待接受条目、样本文件，用例文档把夹具登记为独占
  const { agent } = f_world(t, {
    git: false, files: [f_TEST, f_EXCLUSIVE, f_OTHER], testCases: f_casesDoc({ exclusive: [f_EXCLUSIVE] }),
  });
  assert.equal(fs.existsSync(f_path(f_TEST)), true, '基线：专属测试文件应存在');
  // 输入：终端执行 atb delete
  const result = await agent.run(['delete', f_ID]);
  assert.equal(result.code, 0, `删除应成功：${result.err}`);
  // 预期 1：提示非 git 仓库，并说明同步删除的文件数量与路径
  assert.match(result.out, /非 git 仓库/, '非 git 仓库应照旧提示无法同步提交');
  assert.match(result.out, /同步删除 2 个测试文件/, '输出应说明同步删除的测试文件数量');
  assert.ok(result.out.includes(f_TEST), `输出应列出已删除的专属测试文件：${f_TEST}`);
  assert.ok(result.out.includes(f_EXCLUSIVE), `输出应列出已删除的独占夹具：${f_EXCLUSIVE}`);
  // 预期 2：条目与两个文件从磁盘消失，他人单号的文件逐字不变
  assert.equal(fs.existsSync(f_DOC), false, '条目目录应已移除');
  assert.equal(fs.existsSync(f_path(f_TEST)), false, '专属测试文件应从磁盘删除');
  assert.equal(fs.existsSync(f_path(f_EXCLUSIVE)), false, '独占夹具应从磁盘删除');
  assert.equal(fs.readFileSync(f_path(f_OTHER), 'utf8'), f_content(f_OTHER), '他人单号的测试文件不得删除');
});

/**
 * 场景：SC-18 工作区有未合回的分析产出时删除被阻止，只报工作区这一类，看板目录里的测试文件原样。
 * 输入：【Git】启用 litenvi 的项目；已接受条目经 AI 分析（工作区里写了一个测试文件，产出停放在书签
 * 分支上、还没有合回 dev）后工作区停放，再被人工退回待接受；看板目录里有 1 个已入库的专属测试文件和
 * 1 个未跟踪的专属测试文件（同时命中「工作区核对不通过」和「测试文件有未提交改动」）；执行 atb delete。
 * 预期：删除被阻止（退出码 1），拒绝信息说明工作区有未合回的独有提交、给出工作区路径和书签分支名，
 * 不列出任何测试文件（一次只报先命中的一类）；条目目录、状态文件、两个测试文件（含未跟踪状态）、工作区
 * 目录（含分析写的测试文件）、两条分支与工作区记录全部原样；没有留痕提交。
 * 单号：BUG-20261124-002。
 */
test('SC-18 工作区有未合回的分析产出时阻止删除，只报工作区这一类且测试文件原样', async function testUniqueCommitWorktreeBlocksDeleteReportingOnlyWorktree(t) {
  // 输入：【Git】条目带停放的分析工作区（书签分支有独有提交）；看板目录里一个专属测试文件已入库、一个未跟踪
  const { agent, git } = f_world(t, {
    status: 'accepted', litenvi: true, files: [f_TEST, f_SECOND], states: { [f_SECOND]: 'untracked' },
  });
  const view = await f_parkWorktree(agent, f_ID, { withOutput: true });
  const parked = f_worktreeSnapshot(git, view);
  const secondBefore = f_snapshot(git, f_SECOND);
  assert.equal(typeof view?.path, 'string', '基线：领取分析后条目应有工作区');
  assert.equal(parked.dirExists, true, '基线：工作区目录应存在');
  assert.notEqual(parked.bookmarkTip, null, '基线：书签分支应存在');
  assert.notEqual(
    git.i_run(['merge-base', '--is-ancestor', view.bookmark, 'dev']).status, 0,
    '基线：书签分支上应有未合回 dev 的分析产出',
  );
  assert.equal(f_snapshot(git, f_TEST).status, '', '基线：已入库的专属测试文件应无未提交改动');
  assert.equal(secondBefore.status, `?? ${f_SECOND}`, '基线：另一个专属测试文件应是未跟踪状态');
  // 输入：终端执行 atb delete
  const blocked = await agent.run(['delete', f_ID]);
  const text = `${blocked.out}${blocked.err}`;
  // 预期 1：删除被工作区核对阻止（退出码 1），说明原因、工作区路径和有独有提交的书签分支
  assert.equal(blocked.code, 1, `工作区有未合回的分析产出时删除应被阻止：${text}`);
  assert.match(text, /独有提交/, `拒绝信息应说明工作区有未合回的独有提交：${text}`);
  assert.ok(text.includes(view.path), `拒绝信息应给出工作区路径：${text}`);
  assert.ok(text.includes(view.bookmark), `拒绝信息应指出有独有提交的书签分支：${text}`);
  assert.equal(blocked.out.includes('✓ 已删除'), false, '删除被阻止时不得输出已删除的结论');
  // 预期 2：一次只报先命中的一类——不列出测试文件，测试文件删除前检查的结果不出现
  for (const file of [f_TEST, f_SECOND]) {
    assert.equal(text.includes(file), false, `先命中工作区核对时不应列出测试文件：${file}`);
  }
  // 预期 3：条目目录与状态文件保留
  assert.equal(fs.existsSync(f_DOC), true, '删除被阻止时条目目录应保留');
  assert.equal(fs.existsSync(f_STATUS), true, '删除被阻止时状态文件应保留');
  // 预期 4：两个测试文件原样——已入库的无 Git 差异，未跟踪的仍是未跟踪
  assert.deepEqual(f_snapshot(git, f_TEST), { exists: true, content: f_content(f_TEST), status: '' }, '已入库的专属测试文件不得删除或改写');
  assert.deepEqual(f_snapshot(git, f_SECOND), secondBefore, '未跟踪的专属测试文件不得删除、改写或改变 Git 状态');
  // 预期 5：工作区现场逐项不变（目录、两条分支的指向、记录），分析写的测试文件原样
  assert.deepEqual(f_worktreeSnapshot(git, view), parked, '删除被阻止时工作区目录、分支与记录不得改动');
  assert.equal(fs.readFileSync(path.join(view.path, f_WT_TEST), 'utf8'), f_content(f_WT_TEST), '工作区里分析写的测试文件不得删除或改写');
  // 预期 6：没有留痕提交
  assert.equal(f_traceCommits(git).length, 0, '删除被阻止时不应产生留痕提交');
});

/**
 * 场景：SC-19 工作区干净且没有未合回的提交时，删除条目一并清理工作区并同步删除测试文件，结果同时说明两样。
 * 输入：【Git】启用 litenvi 的项目；已接受条目经 AI 分析（没有留下分析产出）后工作区停放，再被人工退回
 * 待接受；看板目录里有已入库且无未提交改动的 2 个专属测试文件、1 个登记为独占的夹具，以及 1 个文件名带
 * 单号但未登记为独占的夹具；执行 atb delete。
 * 预期：删除成功；输出说明已清理关联工作区并给出工作区路径，同时说明同步删除 3 个测试文件并列出路径，
 * 需人工检查清单列出未登记的夹具；工作区目录、工作分支、书签分支与工作区记录全部消失；条目目录、状态
 * 文件和 3 个文件从磁盘消失，未登记的夹具逐字不变；只新增一条主题不变的删除留痕提交，包含条目目录和
 * 3 个文件的删除。
 * 单号：BUG-20261124-002。
 */
test('SC-19 工作区干净时删除一并清理工作区并同步删除测试文件，结果同时说明两样', async function testCleanWorktreeCleanedAndTestFilesRemovedTogether(t) {
  // 输入：【Git】条目带干净的工作区（没有未提交改动，也没有未合回的提交）；看板目录里的样本文件已入库
  const owned = [f_TEST, f_SECOND, f_EXCLUSIVE];
  const { agent, git } = f_world(t, {
    status: 'accepted', litenvi: true, files: [...owned, f_ID_FIXTURE], testCases: f_casesDoc({ exclusive: [f_EXCLUSIVE] }),
  });
  const view = await f_parkWorktree(agent, f_ID);
  assert.equal(typeof view?.path, 'string', '基线：领取分析后条目应有工作区');
  assert.equal(fs.existsSync(view.path), true, '基线：工作区目录应存在');
  assert.equal(git.i_run(['merge-base', '--is-ancestor', view.branch, 'dev']).status, 0, '基线：工作分支不应有未合回 dev 的提交');
  assert.equal(git.i_run(['merge-base', '--is-ancestor', view.bookmark, 'dev']).status, 0, '基线：书签分支不应有未合回 dev 的提交');
  for (const file of owned) assert.equal(f_snapshot(git, file).status, '', `基线：${file} 应已入库且无未提交改动`);
  // 输入：终端执行 atb delete
  const result = await agent.run(['delete', f_ID]);
  // 预期 1：删除成功，输出说明条目已删除
  assert.equal(result.code, 0, `删除应成功：${result.err}`);
  assert.match(result.out, new RegExp(`已删除 ${f_ID}`), '输出应说明条目已删除');
  // 预期 2：输出说明已清理关联工作区并给出工作区路径
  assert.match(result.out, /已清理[^\n]*工作区/, `输出应说明已清理关联工作区：${result.out}`);
  assert.ok(result.out.includes(view.path), `输出应给出被清理的工作区路径：${result.out}`);
  // 预期 3：同一次输出说明同步删除 3 个测试文件并列出路径，需人工检查清单列出未登记的夹具
  assert.match(result.out, /同步删除 3 个测试文件/, `输出应同时说明同步删除的测试文件数量：${result.out}`);
  for (const file of owned) assert.ok(result.out.includes(file), `输出应列出已删除的文件：${file}`);
  assert.match(result.out, /未自动删除，请人工检查/, `输出应有需人工检查清单：${result.out}`);
  assert.ok(result.out.includes(f_ID_FIXTURE), `输出应提示未登记为独占的带单号夹具：${f_ID_FIXTURE}`);
  // 预期 4：工作区目录、工作分支、书签分支、工作区记录全部消失
  assert.equal(fs.existsSync(view.path), false, '工作区目录应随条目一并删除');
  assert.equal(fs.existsSync(f_WORKTREE_RECORD), false, '工作区记录应随条目一并删除');
  assert.equal(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${view.branch}`]).status, 1, '工作分支应随条目一并删除');
  assert.equal(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${view.bookmark}`]).status, 1, '书签分支应随条目一并删除');
  // 预期 5：条目目录、状态文件与 3 个文件从磁盘消失，未登记的夹具逐字不变
  assert.equal(fs.existsSync(f_DOC), false, '条目目录应已移除');
  assert.equal(fs.existsSync(f_STATUS), false, '状态文件应已移除');
  for (const file of owned) assert.equal(fs.existsSync(f_path(file)), false, `${file} 应从磁盘删除`);
  assert.equal(fs.readFileSync(f_path(f_ID_FIXTURE), 'utf8'), f_content(f_ID_FIXTURE), '未登记为独占的夹具不得删除或改写');
  // 预期 6：只新增一条主题不变的删除留痕提交，包含条目目录和 3 个文件的删除（工作区清理不产生别的提交）
  const commits = git.i_log();
  assert.equal(commits.length, 1, `本次删除应只产生一条提交：${JSON.stringify(commits.map((entry) => entry.subject))}`);
  assert.ok(commits[0].subject.startsWith('doc: 删除待接受条目'), `留痕提交主题应保持不变：${commits[0].subject}`);
  assert.ok(commits[0].paths.includes(f_DOC_README), '留痕提交应包含条目目录的删除');
  for (const file of owned) assert.ok(commits[0].paths.includes(file), `留痕提交应包含 ${file} 的删除`);
  assert.ok(!commits[0].paths.includes(f_ID_FIXTURE), '留痕提交不得卷入未登记为独占的夹具');
});

/**
 * 场景：SC-20 工作区已清理后测试文件删除失败：恢复已删的测试文件、条目保留、工作区不恢复，重试按没有工作区的条目删除。
 * 输入：【Git】启用 litenvi 的项目；已接受条目经 AI 分析（没有留下分析产出）后工作区停放，再被人工退回
 * 待接受；看板目录里有 2 个已入库且无未提交改动的专属测试文件；【故障】路径排在后面的那个文件删除
 * （rmSync / unlinkSync）返回 EACCES；执行 atb delete；随后移除故障，再次执行。
 * 预期：第一次退出码为 1，拒绝信息说明测试文件删除失败并指出失败的文件与原因；先删掉的文件已恢复成原
 * 内容、Git 无差异，删除失败的文件原样；条目目录与状态文件保留，没有留痕提交；工作区目录、两条分支和
 * 工作区记录保持已清理的状态（不恢复）。移除故障后重试成功：同步删除 2 个测试文件、条目移除，结果里
 * 不再说明清理了工作区（按没有工作区的条目删除）。
 * 单号：BUG-20261124-002。
 */
test('SC-20 工作区已清理后测试文件删除失败则恢复测试文件且工作区不恢复，重试按没有工作区的条目删除', async function testRemovalFailureAfterWorktreeCleanupThenRetryAsItemWithoutWorktree(t) {
  const files = [f_TEST, f_SECOND];
  const { agent, git } = f_world(t, { status: 'accepted', litenvi: true, files });
  const view = await f_parkWorktree(agent, f_ID);
  assert.ok(f_TEST < f_SECOND, '装配：注入故障的文件应在路径排序上排在后面，前一个文件会先被删除');
  assert.equal(typeof view?.path, 'string', '基线：领取分析后条目应有工作区');
  assert.equal(fs.existsSync(view.path), true, '基线：工作区目录应存在');
  assert.equal(git.i_run(['merge-base', '--is-ancestor', view.bookmark, 'dev']).status, 0, '基线：书签分支不应有未合回 dev 的提交');
  assert.equal(f_traceCommits(git).length, 0, '基线：删除前没有本单的删除留痕提交');
  // 输入：【故障】后一个测试文件删除返回 EACCES；终端执行 atb delete
  const removeRm = fs.t_inject({ op: 'rmSync', matches: (target) => target.endsWith(f_SECOND), code: 'EACCES' });
  const removeUnlink = fs.t_inject({ op: 'unlinkSync', matches: (target) => target.endsWith(f_SECOND), code: 'EACCES' });
  let failed;
  try {
    failed = await agent.run(['delete', f_ID]);
  } finally { removeRm(); removeUnlink(); }
  // 预期 1：退出码 1，拒绝信息以「未删除」开头，指出删除失败的文件与原因
  assert.equal(failed.code, 1, `测试文件删除失败时命令应失败退出：${failed.out}`);
  assert.match(failed.err, new RegExp(`未删除 ${f_ID}`), '拒绝信息应说明条目未被删除');
  assert.match(failed.err, new RegExp(`删除失败[^\\n]*${f_SECOND}`), `拒绝信息应指出删除失败的文件：${f_SECOND}`);
  assert.match(failed.err, /EACCES/, '拒绝信息应带出失败原因');
  // 预期 2：先删掉的文件已恢复成原内容且 Git 无差异；删除失败的文件保持原样、仍在 HEAD
  assert.equal(f_snapshot(git, f_TEST).content, f_content(f_TEST), `本次已删除的 ${f_TEST} 应恢复成原内容`);
  assert.equal(f_snapshot(git, f_TEST).status, '', `恢复后的 ${f_TEST} 不应留下 Git 差异`);
  assert.deepEqual(f_snapshot(git, f_SECOND), { exists: true, content: f_content(f_SECOND), status: '' }, '删除失败的文件应保持原样');
  assert.equal(git.i_isCommitted(f_SECOND), true, '删除失败的文件应仍在 HEAD 里');
  // 预期 3：条目目录与状态文件保留，没有留痕提交
  assert.equal(fs.existsSync(f_DOC), true, '测试文件删除失败时条目目录应保留');
  assert.equal(fs.existsSync(f_STATUS), true, '测试文件删除失败时状态文件应保留');
  assert.equal(f_traceCommits(git).length, 0, '测试文件删除失败时不应产生留痕提交');
  // 预期 4：工作区已清理且不恢复——目录、两条分支、工作区记录都不存在
  assert.equal(fs.existsSync(view.path), false, '工作区核对通过并完成清理后，后续步骤失败不得恢复工作区目录');
  assert.equal(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${view.branch}`]).status, 1, '后续步骤失败后工作分支应保持已删除');
  assert.equal(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${view.bookmark}`]).status, 1, '后续步骤失败后书签分支应保持已删除');
  assert.equal(fs.existsSync(f_WORKTREE_RECORD), false, '后续步骤失败后工作区记录应保持已删除');
  // 输入：排除故障后从同一入口重试
  const retried = await agent.run(['delete', f_ID]);
  // 预期 5：重试成功，同步删除 2 个测试文件，条目移除
  assert.equal(retried.code, 0, `排除故障后的重试应成功：${retried.err}`);
  assert.match(retried.out, /同步删除 2 个测试文件/, '重试成功的输出应说明同步删除的测试文件数量');
  assert.equal(fs.existsSync(f_DOC), false, '重试成功后条目目录应已移除');
  for (const file of files) assert.equal(fs.existsSync(f_path(file)), false, `重试成功后 ${file} 应从磁盘删除`);
  // 预期 6：重试按没有工作区的条目删除——结果里不再说明清理了工作区
  assert.doesNotMatch(retried.out, /已清理[^\n]*工作区/, `条目的工作区已在上一次删除中清理，重试不应再说明清理了工作区：${retried.out}`);
  // 预期 7：只有重试产生的一条留痕提交，包含两个文件的删除
  const traces = f_traceCommits(git);
  assert.equal(traces.length, 1, '重试应只产生一条留痕提交');
  for (const file of files) assert.ok(traces[0].paths.includes(file), `留痕提交应包含 ${file} 的删除`);
});

/**
 * 场景：SC-21 工作区清理被 Git 拒绝时整体按未删除处理：测试文件与条目原样，排除故障后重试成功。
 * 输入：【Git】启用 litenvi 的项目；已接受条目经 AI 分析（没有留下分析产出）后工作区停放，再被人工退回
 * 待接受；看板目录里有 2 个已入库且无未提交改动的专属测试文件；【故障】Git 的 worktree 子命令返回错误；
 * 执行 atb delete；随后撤销故障，再次执行。
 * 预期：第一次退出码为 1，带回 Git 的错误信息和工作区路径；两个测试文件逐项原样；条目目录与状态文件
 * 保留，没有留痕提交；工作区目录、两条分支的指向与记录不变。撤销故障后重试成功：输出同时说明已清理关联
 * 工作区和同步删除 2 个测试文件；条目、两个测试文件、工作区目录、两条分支与记录全部消失。
 * 单号：BUG-20261124-002。
 */
test('SC-21 工作区清理被 Git 拒绝时整体未删除且测试文件原样，排除故障后重试成功', async function testWorktreeGitFailureKeepsTestFilesThenRetrySucceeds(t) {
  const files = [f_TEST, f_SECOND];
  const { agent, git } = f_world(t, { status: 'accepted', litenvi: true, files });
  const view = await f_parkWorktree(agent, f_ID);
  const parked = f_worktreeSnapshot(git, view);
  const before = Object.fromEntries(files.map((file) => [file, f_snapshot(git, file)]));
  assert.equal(typeof view?.path, 'string', '基线：领取分析后条目应有工作区');
  assert.equal(parked.dirExists, true, '基线：工作区目录应存在');
  assert.equal(git.i_run(['merge-base', '--is-ancestor', view.bookmark, 'dev']).status, 0, '基线：书签分支不应有未合回 dev 的提交');
  for (const file of files) assert.equal(before[file].status, '', `基线：${file} 应已入库且无未提交改动`);
  // 输入：【故障】Git 的 worktree 子命令全部失败；终端执行 atb delete
  const undoFault = mgr.command('git').t_inject({ subcommand: 'worktree', exit: 128, stderr: 'fatal: 样本：worktree remove 被拒绝\n' });
  let blocked;
  try {
    blocked = await agent.run(['delete', f_ID]);
  } finally { undoFault(); }
  const text = `${blocked.out}${blocked.err}`;
  // 预期 1：退出码 1，带回 Git 的错误信息和工作区路径
  assert.equal(blocked.code, 1, `工作区清理被 Git 拒绝时删除应按未删除处理：${text}`);
  assert.ok(text.includes('worktree remove 被拒绝'), `反馈应带回 Git 的错误信息：${text}`);
  assert.ok(text.includes(view.path), `反馈应给出工作区路径：${text}`);
  // 预期 2：两个测试文件逐项原样（是否存在、内容原文、Git 状态）
  for (const file of files) assert.deepEqual(f_snapshot(git, file), before[file], `工作区清理失败时 ${file} 不得删除或改写`);
  // 预期 3：条目目录与状态文件保留，没有留痕提交
  assert.equal(fs.existsSync(f_DOC), true, '工作区清理失败时条目目录应保留');
  assert.equal(fs.existsSync(f_STATUS), true, '工作区清理失败时状态文件应保留');
  assert.equal(f_traceCommits(git).length, 0, '工作区清理失败时不应产生留痕提交');
  // 预期 4：工作区目录、两条分支的指向与记录不变
  assert.deepEqual(f_worktreeSnapshot(git, view), parked, '工作区清理失败时工作区目录、分支与记录不得改动');
  // 输入：撤销故障后从同一入口重试
  const retried = await agent.run(['delete', f_ID]);
  // 预期 5：重试成功，输出同时说明已清理关联工作区和同步删除 2 个测试文件
  assert.equal(retried.code, 0, `排除故障后的重试应成功：${retried.err}`);
  assert.match(retried.out, /已清理[^\n]*工作区/, `重试成功的输出应说明已清理关联工作区：${retried.out}`);
  assert.match(retried.out, /同步删除 2 个测试文件/, `重试成功的输出应说明同步删除的测试文件数量：${retried.out}`);
  // 预期 6：条目、两个测试文件、工作区目录、两条分支与记录全部消失
  assert.equal(fs.existsSync(f_DOC), false, '重试成功后条目目录应已移除');
  for (const file of files) assert.equal(fs.existsSync(f_path(file)), false, `重试成功后 ${file} 应从磁盘删除`);
  assert.equal(fs.existsSync(view.path), false, '重试成功后工作区目录应已删除');
  assert.equal(fs.existsSync(f_WORKTREE_RECORD), false, '重试成功后工作区记录应已删除');
  assert.equal(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${view.branch}`]).status, 1, '重试成功后工作分支应已删除');
  assert.equal(git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${view.bookmark}`]).status, 1, '重试成功后书签分支应已删除');
});

/**
 * 场景：护栏（不登记为条目用例）工作区核对通过、测试文件有未提交改动时，只报测试文件这一类，工作区原样。
 * 输入：【Git】启用 litenvi 的项目；已接受条目经 AI 分析（没有留下分析产出）后工作区停放，再被人工退回
 * 待接受；看板目录里有 1 个未跟踪的专属测试文件；执行 atb delete。
 * 预期：删除被测试文件删除前检查阻止（退出码 1），拒绝信息说明条目未删除并列出该测试文件；条目目录、
 * 状态文件、测试文件（仍是未跟踪）、工作区目录、两条分支与工作区记录全部原样；没有留痕提交。
 * 单号：BUG-20261124-002。
 */
test('护栏 工作区核对通过而测试文件有未提交改动时只报测试文件且工作区原样', async function testDirtyTestFileBlocksDeleteLeavingWorktreeUntouched(t) {
  // 输入：【Git】条目带干净的工作区；看板目录里一个专属测试文件未提交（未跟踪）
  const { agent, git } = f_world(t, { status: 'accepted', litenvi: true, files: [f_TEST], states: { [f_TEST]: 'untracked' } });
  const view = await f_parkWorktree(agent, f_ID);
  const parked = f_worktreeSnapshot(git, view);
  const before = f_snapshot(git, f_TEST);
  assert.equal(typeof view?.path, 'string', '基线：领取分析后条目应有工作区');
  assert.equal(parked.dirExists, true, '基线：工作区目录应存在');
  assert.equal(git.i_run(['merge-base', '--is-ancestor', view.bookmark, 'dev']).status, 0, '基线：书签分支不应有未合回 dev 的提交');
  assert.equal(before.status, `?? ${f_TEST}`, '基线：专属测试文件应是未跟踪状态');
  // 输入：终端执行 atb delete
  const blocked = await agent.run(['delete', f_ID]);
  const text = `${blocked.out}${blocked.err}`;
  // 预期 1：删除被测试文件删除前检查阻止，说明条目未删除并列出冲突路径
  assert.equal(blocked.code, 1, `测试文件有未提交改动时删除应被阻止：${text}`);
  assert.match(text, new RegExp(`未删除 ${f_ID}`), '拒绝信息应说明条目未被删除');
  assert.ok(text.includes(f_TEST), `拒绝信息应列出有未提交改动的文件：${f_TEST}`);
  // 预期 2：条目目录保留，测试文件原样（仍是未跟踪）
  assert.equal(fs.existsSync(f_DOC), true, '删除被阻止时条目目录应保留');
  assert.deepEqual(f_snapshot(git, f_TEST), before, '未跟踪的测试文件不得删除、改写或改变 Git 状态');
  // 预期 3：工作区目录、两条分支的指向与记录不变（核对通过但还没有到清理这一步）
  assert.deepEqual(f_worktreeSnapshot(git, view), parked, '测试文件检查不通过时工作区不得被清理或改动');
  // 预期 4：没有留痕提交
  assert.equal(f_traceCommits(git).length, 0, '删除被阻止时不应产生留痕提交');
});

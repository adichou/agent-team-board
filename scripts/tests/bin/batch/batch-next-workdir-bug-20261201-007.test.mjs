// BUG-20261201-007 批量执行者在主仓读到空模板而误判「设计为空 / 无用例」：领取回执与受阻回执的命令行黑盒用例。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree），
// 项目数据只落 lite 内存卷。工作区路径一律取自产品接口（atb show --json 的 worktree 字段），不写死目录约定。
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
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-batch-workdir-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID_A = 'REQ-20261201-071';
// 私有：工作区里的真实设计稿——明显不是登记模板的内容。
const f_REAL_DESIGN = '# 设计 — 有真实内容\n\n## 根因分析\n\n执行者没有进入条目工作区，读到了看板目录里的登记模板。\n\n## 方案\n\n领取回执直接给出工作区里的条目文档路径。\n';
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：条目在仓库里的相对目录（看板数据区）。
const f_itemRel = (id) => `agent-team-board/data/requirements/${id}`;
// 私有：条目状态文件（运行数据始终在看板目录，不进工作区）。
const f_statusFile = (id) => `${f_BOARD}/runtime/status/${id}.json`;
// 私有：批量运行的运行账本。
const f_runFile = (runId) => `${f_BOARD}/runtime/dispatch/runs/${runId}/run.json`;

function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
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

// 私有：装配一个独立项目：内存卷里的看板目录、一条已计划条目（看板目录里只有登记模板）、dev 上的一笔基线提交。
function f_world(t) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  f_write(f_ROOT, 'node_modules/.keep', '');
  const title = '批量领取应指向工作区文档';
  f_write(f_ROOT, `${f_itemRel(f_ID_A)}/README.md`, `# ${f_ID_A} ${title}\n`);
  // 看板目录里的设计稿与用例文档是登记模板：只有标题和模板说明。
  f_write(f_ROOT, `${f_itemRel(f_ID_A)}/design.md`, '# 设计 — 示例\n\n> 由 Agent 在 /dev 开发前补充，人可随时批注。\n');
  f_write(f_ROOT, `${f_itemRel(f_ID_A)}/test-cases.md`, '# 测试用例 — 示例\n\n## 用例统计\n\n暂无。\n');
  fs.writeFileSync(f_statusFile(f_ID_A), JSON.stringify({
    id: f_ID_A, type: 'requirement', title, status: 'planned', parent: null, owner: null,
    createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  // 人工终端：退回已计划属人工专属操作，经它直接执行命令。
  const human = i_createHumanTerminal({ projectRoot: f_ROOT });
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), human, git };
}

// 私有：让条目带上「已有工作区且工作区里有真实文档」的现场——先认领创建工作区，在工作区里改写设计稿
// 并补一份依赖说明，再由人工退回已计划（工作区保留）。返回工作区路径。
async function f_parkWithRealDocs(agent, human) {
  await agent.call(['claim', f_ID_A, '--by', 'w1']);
  const worktree = await f_worktreeOf(agent, f_ID_A);
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径');
  fs.writeFileSync(path.join(worktree.path, f_itemRel(f_ID_A), 'design.md'), f_REAL_DESIGN);
  fs.writeFileSync(path.join(worktree.path, f_itemRel(f_ID_A), 'licenses.md'), '# 依赖与许可证\n\n本单没有新增开源依赖。\n');
  await human.call(['status', f_ID_A, 'planned']);
  return worktree.path;
}

/**
 * 场景：SC-01 条目已有工作区时，batch next 直接给出工作区里的条目目录与文档清单。
 * 输入：【文件】条目曾认领过，工作区里的 design.md 是真实设计稿、另有 licenses.md；看板目录里只有登记模板；人工已把条目退回已计划。
 *       【命令】atb batch create、batch next --json、batch next（文本输出）。
 * 预期：返回的 itemDir 是工作区里的条目目录（不是看板目录）；docs 列出工作区里的 design.md 与 licenses.md；
 *       文本输出的「条目目录」一行指向工作区里的条目目录。看板目录里的模板文档不被改写。
 * 单号：BUG-20261201-007。
 */
test('SC-01 条目已有工作区时 batch next 给出工作区里的条目目录与文档', async function testBatchNextPointsToWorktreeDocs(t) {
  const { agent, human } = f_world(t);
  const worktreePath = await f_parkWithRealDocs(agent, human);
  const boardDesignBefore = fs.readFileSync(`${f_ROOT}/${f_itemRel(f_ID_A)}/design.md`, 'utf8');
  await agent.call(['batch', 'create', '--json']);
  const next = await agent.json(['batch', 'next', '--by', 'b1', '--json']);
  // 预期 1：itemDir 是工作区里的条目目录，目录里的设计稿就是工作区里的真实内容
  assert.equal(next.itemId, f_ID_A, '应领取到本条目');
  assert.equal(path.resolve(next.itemDir), path.resolve(worktreePath, f_itemRel(f_ID_A)), 'batch next 的 itemDir 应是工作区里的条目目录，而不是看板目录里的模板');
  assert.equal(fs.readFileSync(path.join(next.itemDir, 'design.md'), 'utf8'), f_REAL_DESIGN, 'itemDir 下的 design.md 应是工作区里的真实设计稿');
  // 预期 2：docs 清单来自工作区——包含只有工作区才有的 licenses.md
  assert.equal(next.worktree?.path, worktreePath, '返回的工作区路径应与条目详情一致');
  assert.deepEqual(next.docs, ['README.md', 'design.md', 'test-cases.md', 'licenses.md'], 'docs 应列出工作区里的条目文档，包括看板目录没有的 licenses.md');
  // 预期 3：文本输出的「条目目录」一行指向工作区
  const text = await agent.run(['run', 'release', next.runId, '--reason', '文本输出核对后释放']);
  assert.equal(text.code, 0, `释放预留应成功：${text.err || text.out}`);
  const again = await agent.run(['batch', 'next', '--by', 'b1']);
  assert.equal(again.code, 0, `再次领取应成功：${again.err || again.out}`);
  assert.match(again.out, new RegExp(`条目目录：${path.resolve(worktreePath, f_itemRel(f_ID_A))}`), '文本输出的「条目目录」应指向工作区里的条目目录');
  assert.doesNotMatch(again.out, new RegExp(`条目目录：${f_BOARD}/`), '文本输出不应再把看板目录里的模板目录标成「条目目录」');
  // 预期 4：领取不改动看板目录里的模板文档
  assert.equal(fs.readFileSync(`${f_ROOT}/${f_itemRel(f_ID_A)}/design.md`, 'utf8'), boardDesignBefore, '看板目录里的 design.md 不应被领取改写');
});

/**
 * 场景：SC-02 受阻原因说「设计为空 / 无用例」而工作区文档非空时，回执被拦下且运行不记受阻。
 * 输入：【文件】同 SC-01 的现场（工作区里有真实设计稿，看板目录里是模板）；batch next 领取并认领。
 *       【命令】atb run receipt --result blocked --reason "设计为空、没有用例"。
 * 预期：命令以非零退出码结束并提示到工作区读取；运行账本的 phase 仍是认领后的实施阶段（不是 blocked）；
 *       没有生成回执文件；工作区里的文档原样保留。
 * 单号：BUG-20261201-007。
 */
test('SC-02 受阻原因与工作区文档矛盾时拦下回执', async function testBlockedReceiptContradictingWorktreeDocsIsRejected(t) {
  const { agent, human } = f_world(t);
  const worktreePath = await f_parkWithRealDocs(agent, human);
  await agent.call(['batch', 'create', '--json']);
  const next = await agent.json(['batch', 'next', '--by', 'b1', '--json']);
  assert.equal(next.itemId, f_ID_A, '应领取到本条目');
  await agent.call(['claim', f_ID_A, '--by', 'b1']);
  const phaseBefore = f_readJson(f_runFile(next.runId)).phase;
  // 输入：执行者没进工作区，按看板目录里的模板交了「设计为空、没有用例」的受阻回执
  const receipt = await agent.run(['run', 'receipt', next.runId, '--result', 'blocked', '--reason', '设计为空、没有用例', '--safe-to-continue']);
  // 预期 1：命令失败并说明工作区里有文档
  assert.notEqual(receipt.code, 0, `与工作区文档矛盾的受阻回执应被拦下：${receipt.out}`);
  assert.match(`${receipt.err}${receipt.out}`, /工作区/, '拦截提示应提示到条目工作区读取文档');
  // 预期 2：运行没有记为受阻，回执文件没有生成，可以重新交回执
  assert.equal(f_readJson(f_runFile(next.runId)).phase, phaseBefore, '被拦下的回执不应改变运行阶段');
  assert.equal(fs.existsSync(`${f_BOARD}/runtime/dispatch/runs/${next.runId}/receipt.json`), false, '被拦下的回执不应落盘');
  // 预期 3：工作区里的文档原样保留，没有被停放或改动
  assert.equal(fs.readFileSync(path.join(worktreePath, f_itemRel(f_ID_A), 'design.md'), 'utf8'), f_REAL_DESIGN, '工作区里的设计稿应原样保留');
});

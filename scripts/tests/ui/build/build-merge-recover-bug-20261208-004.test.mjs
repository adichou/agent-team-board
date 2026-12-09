// 隔离合并误标恢复与无主依赖全量按序纳入的用例（BUG-20261208-004）：历史误标提交重试重新入队
// 重放（SC-05），改名/删除型冲突经全量按序纳入后正常合入（SC-06），无主代码提交全部按 dev 原始
// 顺序纳入、不只按冲突文件路径找（SC-07），已删除条目的条目文档不带入 main、混合提交的文档冲突
// 不阻断代码重放（SC-08）。
// 环境边界：litenvi-node lite 链（内存 fs + 内存 Git），经真实页面与生产前后端驱动完整合并
// 流程；Git 历史在 setup 内真实构造（main 缺提交内容时 cherry-pick 必冲突，改名提交用 git rm +
// 新增同提交构造）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
// 预期红灯：修复完成前 SC-05 ~ SC-08 全部红灯——当前实现按「已合并」标记跳过误标条目、只纳入
// 与冲突文件路径相关的候选、并把已删除条目的文档一并带进 main。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout.trim();
}

// 读 main 分支上某文件内容（不存在返回 null，用于断言文件是否被带入 main 树）。
function f_mainShow(path) {
  const result = liteChildProcess.spawnSync('git', ['show', `refs/heads/main:${path}`], { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  return result.status === 0 ? result.stdout : null;
}

function f_commit(file, content, message) {
  liteFs.mkdirSync(path.dirname(`${i_PROJECT_ROOT}/${file}`), { recursive: true }); // lite-fs 不自动建父目录
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/${file}`, content);
  f_git(['add', '--', file]);
  f_git(['commit', '-m', message]);
}

// 基线仓库：main 一个基线提交（含 lib.js），dev 为工作分支（合并前置要求当前分支在 dev）。
function f_initRepo() {
  f_git(['init', '-b', 'main']);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '基线\n');
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/lib.js`, '基线\n');
  f_git(['add', '--', 'baseline.txt', 'lib.js']);
  f_git(['commit', '-m', 'chore: 基线']);
  f_git(['switch', '-c', 'dev']);
}

// 改名提交：同一提交内删除旧路径（git rm）并新增新路径——对应真实缺陷里 f9a86ba4 的改名形态。
function f_commitRename(oldPath, newPath, newContent, message) {
  f_git(['rm', '--', oldPath]);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/${newPath}`, newContent);
  f_git(['add', '--', newPath]);
  f_git(['commit', '-m', message]);
}

function f_versionWith(items) {
  liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify({ ...i_VERSION, merge: {}, items }));
}

// 误标现场种子：条目已写 mergedAt 但提交不在 main，版本停在现场失败态（复刻 2026-12-08 现场口径）。
function f_seedMismerged(items) {
  f_versionWith(items);
  const seeded = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
  liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify({ ...seeded, status: 'failed', merge: { error: `${items[0].itemId}：历史误标现场（种子数据）` } }));
}

function f_readVersion(f) {
  return JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
}

async function f_mergeViaPage(f, versionId = i_VERSION.id) {
  await f.page.locator(`[data-ver-id="${versionId}"]`).click();
  await f.page.locator('[data-step="merge"]').click();
  await f.page.locator(`[data-ver-merge="${versionId}"]`).click();
  await f.page.locator('#bldMergeGo').click();
}

// 等合并走到终态（merged / failed 任一）再由用例断言核对——不预设成败，失败快结算；
// 期望值核对一律用 node:assert（ERR_ASSERTION），不用 playwright expect（其失败不计有效红灯）。
async function f_waitMergeSettled(f) {
  await expect.poll(() => f_readVersion(f).status, { timeout: 15_000, message: '等待合并结算到终态' }).toMatch(/^(merged|failed)$/);
}

/** 场景：SC-05（EXPECT-05）误标数据可恢复——条目 A 已标为已合并，但其提交（新增 recovered.txt）
 * 既不是 main 祖先也无重放记录；重试合并应把它重新入队重放，不因「已合并」标记被跳过，
 * main 上能查到补入的内容且无误标提示。
 * 单号：BUG-20261208-004。 */
test('SC-05 误标提交重试重新入队重放', async function test_SC05_误标提交重试重新入队重放(t) {
  // 输入：已完成条目 A；Git：dev 上新增 recovered.txt（main 缺该文件、重放无冲突）；种子误标现场
  const a = i_item(1, { status: 'done' });
  let misHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit('recovered.txt', '恢复内容\n', 'feat: 条目A修复提交');
    misHash = f_git(['rev-parse', 'HEAD']);
    f_seedMismerged([{ itemId: a.id, commits: [misHash], mergedAt: '2026-12-08T10:10:00.000Z' }]);
  } });
  // 输入：发布页点「重试挑选合并」
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：误标提交被重新入队重放，main 上查得到补入内容（未修复时被「已合并」跳过、main 无变化）
  assert.equal(f_mainShow('recovered.txt'), '恢复内容\n', '误标提交应重新入队重放进 main（未修复时被跳过）');
  // 预期 2：重放成功后条目保持已合并、版本已合并
  assert.equal(f_readVersion(f).status, 'merged', '重放成功后版本应转为已合并');
  // 预期 3：重放成功不再出现误标提示（EXPECT-04：重放成功则不再出现）
  const saved = f_readVersion(f);
  assert.ok(!String(saved.merge?.error || ''), `重放成功后不得残留误标提示（实际：${String(saved.merge?.error || '').slice(0, 200)}）`);
  assert.ok(saved.items.find((it) => it.itemId === a.id).mergedAt, '重放成功后条目应保持已合并');
  // 预期 4：重放证据落账（重放提交可追溯）
  assert.ok((saved.merge?.replays || []).some((r) => r.original === misHash && r.itemId === a.id), '重放证据应记录该提交');
});

/** 场景：SC-06（EXPECT-06）改名/删除型冲突经全量按序纳入后正常合入——依赖提交 D 把旧路径文件
 * 改名迁移到新路径，创建旧路径的无单号祖先 E1 与 D 都按 dev 原始顺序纳入，先于依赖它们的所选
 * 提交重放，最终合并成功、纳入清单含完整祖先链。
 * 单号：BUG-20261208-004。 */
test('SC-06 改名链全量按序纳入', async function test_SC06_改名链全量按序纳入(t) {
  // 输入：已完成条目 A；Git：E1 创建 src/old.txt → D 把 src/old.txt 改名迁移为 src/new.txt（同提交
  // 删旧增新）→ A 的提交 P 依赖 D 内容改 src/new.txt；main 缺整条链
  const a = i_item(1, { status: 'done' });
  let e1Hash, depHash, selectedHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit('src/old.txt', 'E1-内容\n', 'feat: 无单号旧路径创建 E1');
    e1Hash = f_git(['rev-parse', 'HEAD']);
    f_commitRename('src/old.txt', 'src/new.txt', 'D-迁移\n', 'feat: 无单号改名迁移 D');
    depHash = f_git(['rev-parse', 'HEAD']);
    f_commit('src/new.txt', 'P-功能\nD-迁移\n', 'feat: 条目A提交 P');
    selectedHash = f_git(['rev-parse', 'HEAD']);
    f_versionWith([{ itemId: a.id, commits: [selectedHash] }]);
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：改名/删除型冲突经纳入后正常合入，版本已合并
  assert.equal(f_readVersion(f).status, 'merged', '改名链按序纳入后版本应合并成功');
  // 预期 2：纳入清单为全量按序——E1 与 D 都在留账里、按 dev 原始顺序（未修复时只按冲突文件路径
  // 找到 D，E1 漏纳）
  const deps = (f_readVersion(f).merge?.depsIncluded || []).map((d) => d.hash);
  assert.deepEqual(deps, [e1Hash, depHash], `无主祖先应全量按序纳入（实际：${deps.map((h) => h.slice(0, 8)).join('、') || '空'}）`);
  // 预期 3：重放顺序祖先在前：E1 → D → P（重放证据可追溯）
  const originals = (f_readVersion(f).merge?.replays || []).map((r) => r.original);
  assert.deepEqual(originals, [e1Hash, depHash, selectedHash], '重放应按祖先顺序：E1 → D → P');
  // 预期 4：main 树为按序叠加结果——旧路径不残留、新路径为 P 的最终内容
  assert.equal(f_mainShow('src/old.txt'), null, '改名前的旧路径不得残留在 main');
  assert.equal(f_mainShow('src/new.txt'), 'P-功能\nD-迁移\n', 'main 应含改名迁移与所选提交的叠加内容');
});

/** 场景：SC-07（EXPECT-07）无主代码提交全量按序纳入——所选提交冲突前混有已删除条目代码提交
 * E1 与路径无关的无单号提交 E2；两者都按 dev 原始顺序纳入重放（不只按冲突文件路径找），
 * main 含两者的变更。
 * 单号：BUG-20261208-004。 */
test('SC-07 无主代码提交全量按序纳入', async function test_SC07_无主代码提交全量按序纳入(t) {
  // 输入：已完成条目 A（看板无 REQ-20260901-001，其提交视为已删除条目）；Git：E1（已删除条目，
  // 改 lib.js）→ E2（无单号，新增路径无关的 other.js）→ A 的提交 P 依赖 E1 内容改 lib.js
  const a = i_item(1, { status: 'done' });
  let e1Hash, e2Hash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit('lib.js', 'E1-行\n基线\n', 'refactor: 重构基础 REQ-20260901-001');
    e1Hash = f_git(['rev-parse', 'HEAD']);
    f_commit('other.js', 'E2-无关变更\n', 'feat: 无单号无关提交 E2');
    e2Hash = f_git(['rev-parse', 'HEAD']);
    f_commit('lib.js', 'P-功能\nE1-行\n基线\n', 'feat: 条目A提交 P');
    const selectedHash = f_git(['rev-parse', 'HEAD']);
    f_versionWith([{ itemId: a.id, commits: [selectedHash] }]);
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：版本已合并（P 依赖链补齐后干净重放）
  assert.equal(f_readVersion(f).status, 'merged', '无主依赖补齐后版本应合并成功');
  // 预期 2：纳入清单为全量——E1 与 E2 都在留账里、按 dev 原始顺序（未修复时 E2 与冲突文件路径
  // 无关、被漏纳）
  const deps = (f_readVersion(f).merge?.depsIncluded || []).map((d) => d.hash);
  assert.deepEqual(deps, [e1Hash, e2Hash], `无主代码提交应全量按序纳入（实际：${deps.map((h) => h.slice(0, 8)).join('、') || '空'}）`);
  // 预期 3：main 含全量按序纳入的结果——lib.js 为叠加内容、E2 的路径无关变更同样落进 main
  assert.equal(f_mainShow('lib.js'), 'P-功能\nE1-行\n基线\n', 'main 应含被依赖祖先与所选提交的叠加内容');
  assert.equal(f_mainShow('other.js'), 'E2-无关变更\n', '路径无关的无主提交也应按全量纳入落进 main');
});

/** 场景：SC-08（EXPECT-07）已删除条目文档不带入、混合提交文档冲突不阻断——纯条目文档提交
 * E_doc 与「文档 + 代码」混合提交 M 都属于已删除条目；示例文档放在该条目的条目目录内
 *（agent-team-board/data/requirements/<条目ID>/，条目文档按路径判定、不看扩展名——
 * BUG-20261209-005 落定、BUG-20261209-008 保留的口径，条目目录外的 .md 不属于条目文档）。
 * M 的重放冲突只落在其条目文档上时应跳过文档继续重放代码部分：合并成功、main 无该条目文档、
 * 代码变更完整落进 main。
 * 单号：BUG-20261208-004。 */
test('SC-08 已删除条目文档不带入且混合提交不阻断', async function test_SC08_已删除条目文档不带入且混合提交不阻断(t) {
  // 输入：已完成条目 A（看板无 REQ-20260901-001）；Git：E_doc 创建该已删除条目条目目录内的
  // 文档 note.md → M 混合提交（改 lib.js + 改同一文档）→ A 的提交 P 依赖 M 改 lib.js
  const docPath = 'agent-team-board/data/requirements/REQ-20260901-001/note.md';
  const a = i_item(1, { status: 'done' });
  let docHash, mixedHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit(docPath, '文档 v1\n', 'docs: 条目文档补充 REQ-20260901-001');
    docHash = f_git(['rev-parse', 'HEAD']);
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/lib.js`, '混合-行\n基线\n');
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/${docPath}`, '文档 v2\n');
    f_git(['add', '--', 'lib.js', docPath]);
    f_git(['commit', '-m', 'refactor: 混合提交 REQ-20260901-001']);
    mixedHash = f_git(['rev-parse', 'HEAD']);
    f_commit('lib.js', 'P-功能\n混合-行\n基线\n', 'feat: 条目A提交 P');
    const selectedHash = f_git(['rev-parse', 'HEAD']);
    f_versionWith([{ itemId: a.id, commits: [selectedHash] }]);
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：混合提交的文档冲突不阻断，版本已合并（E_doc 只改条目目录内文档、判为纯条目文档
  // 提交不纳入；M 的重放冲突只落在条目目录内的文档上——main 缺该文件必冲突，跳过文档后代码
  // 部分照常重放）
  assert.equal(f_readVersion(f).status, 'merged', '文档冲突不阻断代码重放，版本应合并成功');
  // 预期 2：已删除条目的条目文档（条目目录内文件）不带入 main（未修复时该文档被一并带进 main）
  assert.equal(f_mainShow(docPath), null, '已删除条目的条目文档不得带入 main');
  // 预期 3：纯条目文档提交 E_doc 不进纳入清单
  const deps = (f_readVersion(f).merge?.depsIncluded || []).map((d) => d.hash);
  assert.ok(!deps.includes(docHash), '纯条目文档提交不得进入纳入清单');
  assert.ok(deps.includes(mixedHash), '混合提交（含代码部分）应进入纳入清单');
  // 预期 4：代码部分完整落进 main——lib.js 为按序叠加结果
  assert.equal(f_mainShow('lib.js'), 'P-功能\n混合-行\n基线\n', 'main 应含混合提交与所选提交的代码叠加内容');
});

// 版本计划合并入 main 的依赖自动纳入用例（REQ-20261208-003）：所选提交重放冲突时，改过
// 冲突文件且无条目归属（已删除条目 / 无单号提交）的未选祖先自动纳入并先于依赖它的提交
// 重放（SPEC-01），留账 merge.depsIncluded 与重放证据（SPEC-02），合并页 bld-iso-auto 区块
// 展示（SPEC-03），无主祖先随全量按序纳入进入 main（SPEC-04，口径经 BUG-20261208-004
// EXPECT-07 修订：原「不被依赖的未选祖先不纳入」废止，2026-12-08 用户确认全量按序纳入），
// 重试幂等（SPEC-05），有条目归属未入选前置点名诊断（SPEC-06），执行隔离与工作区不受
// 影响（SPEC-07）。
// 环境边界：litenvi-node lite 链（内存 fs + 内存 Git），经真实页面与生产前后端驱动完整
// 合并流程；Git 历史在 setup 内真实构造（祖先提交缺依赖内容时 cherry-pick 必冲突）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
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

// 读 main 分支上某文件内容（不存在返回 null，用于断言未纳入的祖先不进 main 树）。
function f_mainShow(path) {
  const result = liteChildProcess.spawnSync('git', ['show', `refs/heads/main:${path}`], { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  return result.status === 0 ? result.stdout : null;
}

function f_commit(file, content, message) {
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/${file}`, content);
  f_git(['add', '--', file]);
  f_git(['commit', '-m', message]);
}

// 基线仓库：main 一个基线提交，dev 为工作分支（合并前置要求当前分支在 dev）。
function f_initRepo() {
  f_git(['init', '-b', 'main']);
  f_commit('baseline.txt', '基线\n', 'chore: 基线');
  f_git(['switch', '-c', 'dev']);
}

// 依赖夹具：dev 上先提交被依赖祖先（lib.js 加一行），再提交所选条目提交 A（在其上加一行）。
// A 的补丁以上一提交内容为上文，main 缺祖先内容时 cherry-pick 必冲突——真实依赖关系。
function f_commitDepThenSelected({ depMessage, depLine = 'X-功能\n', extraCommits = [] } = {}) {
  f_commit('lib.js', `${depLine}基线\n`, depMessage);
  const depHash = f_git(['rev-parse', 'HEAD']);
  for (const [file, content, message] of extraCommits) f_commit(file, content, message);
  f_commit('lib.js', `A-功能\n${depLine}基线\n`, 'feat: 所选条目提交 A');
  return { depHash, selectedHash: f_git(['rev-parse', 'HEAD']) };
}

function f_versionWith(items) {
  liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify({ ...i_VERSION, merge: {}, items }));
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

/** 场景：SPEC-01 试重放判定并自动纳入——所选提交 A 的无单号祖先 X 改过同文件，main 缺
 * X 内容时 A 必冲突；合并应自动纳入 X、先重放 X 再干净重放 A，版本转已合并。
 * 单号 REQ-20261208-003。 */
test('SC-DEPS-01 试重放判定并自动纳入被依赖提交', async function test_SC_DEPS_01_试重放判定并自动纳入被依赖提交(t) {
  // 输入：已完成条目 A；Git：main 基线 → dev 无单号祖先 X（lib.js 加行）→ 条目提交 A（依赖 X 行）；
  // 版本仅关联 A 的提交
  const a = i_item(1, { status: 'done' });
  let depHash, selectedHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    ({ depHash, selectedHash } = f_commitDepThenSelected({ depMessage: 'feat: 无单号前置提交 X' }));
    f_versionWith([{ itemId: a.id, commits: [selectedHash] }]);
  } });
  const mainCountBefore = Number(f_git(['rev-list', '--count', 'refs/heads/main']));
  // 输入：页面确认合并
  await f_mergeViaPage(f);
  // 预期 1：合并完成，版本转已合并（未实现依赖纳入时 A 冲突、版本停在 failed）
  await f_waitMergeSettled(f);
  assert.equal(f_readVersion(f).status, 'merged', '版本应合并成功（未实现依赖纳入时将冲突失败）');
  // 预期 2：main 树含祖先与所选提交的叠加内容（先 X 后 A 干净重放的结果）
  assert.equal(f_mainShow('lib.js'), 'A-功能\nX-功能\n基线\n', 'main 应含被依赖祖先与所选提交的叠加内容');
  // 预期 3：重放顺序祖先在前；main 提交增量恰为 X + A 两条重放
  const saved = f_readVersion(f);
  const originals = (saved.merge?.replays || []).map((r) => r.original);
  assert.ok(originals.includes(depHash), '重放证据应含被依赖祖先提交');
  assert.ok(originals.includes(selectedHash), '重放证据应含所选提交');
  assert.equal(originals.indexOf(depHash), 0, '被依赖祖先应最先重放（祖先序）');
  assert.equal(Number(f_git(['rev-list', '--count', 'refs/heads/main'])), mainCountBefore + 2, 'main 增量应恰为两条重放提交');
  // 预期 4：被依赖祖先经 cherry-pick -x 重放（提交体含溯源行）
  const bodies = f_git(['log', '--format=%B', 'refs/heads/main']);
  assert.ok(bodies.includes('(cherry picked from commit'), '重放提交应带 -x 溯源信息');
  // 预期 5：依赖纳入留账含该祖先、标 no-ticket 归属并记录依赖它的所选提交
  const dep = (saved.merge?.depsIncluded || []).find((d) => d.hash === depHash);
  assert.ok(dep, 'merge.depsIncluded 应记录被纳入祖先');
  assert.equal(dep.origin, 'no-ticket', '无单号提交归属应标 no-ticket');
  assert.equal(dep.dependedBy, selectedHash, '留账应记录依赖它的所选提交');
});

/** 场景：SPEC-02 依赖纳入留账——已删除条目祖先（主题带看板已不存在的 REQ 编号）被自动
 * 纳入后，版本计划逐字段留账、重放证据 itemId 记 dep，刷新后仍可查。
 * 单号 REQ-20261208-003。 */
test('SC-DEPS-02 依赖纳入留账与重放证据', async function test_SC_DEPS_02_依赖纳入留账与重放证据(t) {
  // 输入：已完成条目 A；Git：已删除条目祖先 X（主题含 REQ-20260901-001，看板无此条目）→ A；
  // 版本仅关联 A
  const a = i_item(1, { status: 'done' });
  let depHash, selectedHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    ({ depHash, selectedHash } = f_commitDepThenSelected({ depMessage: 'refactor: 重构 lib 基础 REQ-20260901-001' }));
    f_versionWith([{ itemId: a.id, commits: [selectedHash] }]);
  } });
  await f_mergeViaPage(f);
  // 预期 1：合并成功且 depsIncluded 逐字段留账（hash / 主题 / origin / ticket / dependedBy / includedAt）
  await f_waitMergeSettled(f);
  assert.equal(f_readVersion(f).status, 'merged', '版本应合并成功（未实现依赖纳入时将冲突失败）');
  const saved = f_readVersion(f);
  const dep = (saved.merge?.depsIncluded || []).find((d) => d.hash === depHash);
  assert.ok(dep, 'merge.depsIncluded 应记录被纳入祖先');
  assert.equal(dep.origin, 'deleted-item', '已删除条目归属应标 deleted-item');
  assert.equal(dep.ticket, 'REQ-20260901-001', '留账应附解析出的条目编号');
  assert.ok(String(dep.subject || '').includes('重构 lib 基础'), '留账应含提交主题');
  assert.equal(dep.dependedBy, selectedHash, '留账应记录依赖它的所选提交');
  assert.ok(dep.includedAt, '留账应含纳入时间');
  // 预期 2：重放证据追加 dep 行（itemId 记 dep），所选提交行保持原口径
  const rows = saved.merge?.replays || [];
  assert.ok(rows.some((r) => r.original === depHash && r.itemId === 'dep' && r.replayed), '被纳入祖先应有 itemId=dep 的重放证据行');
  assert.ok(rows.some((r) => r.original === selectedHash && r.itemId === a.id), '所选提交重放行保持条目号口径');
  // 输入：刷新页面
  await f.page.reload();
  // 预期 3：持久化——刷新后留账仍在且页面呈现已合并
  assert.ok((f_readVersion(f).merge?.depsIncluded || []).some((d) => d.hash === depHash), '刷新后依赖纳入留账仍在');
  await expect(f.page.locator(`[data-ver-id="${i_VERSION.id}"]`), '刷新后版本页签应呈现已合并：f.page.locator(`[data-ver-id="${i_VERSION.id}"]`)').toContainText('代码已并入');
});

/** 场景：SPEC-03 合并页展示依赖纳入明细——无单号与已删除条目两个祖先都被纳入时，
 * 合并步渲染 bld-iso-auto 折叠区块，逐条含短 hash、主题、归属徽标与被依赖说明。
 * 单号 REQ-20261208-003。 */
test('SC-DEPS-03 合并页依赖纳入区块展示', async function test_SC_DEPS_03_合并页依赖纳入区块展示(t) {
  // 输入：已完成条目 A；Git：已删除条目祖先 X1 与无单号祖先 X2（都改 lib.js）→ A（依赖两者）；
  // 版本仅关联 A
  const a = i_item(1, { status: 'done' });
  let x1, x2;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit('lib.js', 'X1-功能\n基线\n', 'refactor: 前置一 REQ-20260901-001');
    x1 = f_git(['rev-parse', 'HEAD']);
    f_commit('lib.js', 'X2-功能\nX1-功能\n基线\n', 'feat: 无单号前置二');
    x2 = f_git(['rev-parse', 'HEAD']);
    f_commit('lib.js', 'A-功能\nX2-功能\nX1-功能\n基线\n', 'feat: 所选条目提交 A');
    const selectedHash = f_git(['rev-parse', 'HEAD']);
    f_versionWith([{ itemId: a.id, commits: [selectedHash] }]);
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  assert.equal(f_readVersion(f).status, 'merged', '版本应合并成功（未实现依赖纳入时将冲突失败）');
  // 预期 1：合并步渲染依赖纳入折叠区块，summary 汇总数量
  const auto = f.page.locator('.bld-iso-auto');
  await expect(auto, '合并步应渲染依赖纳入区块：f.page.locator(\'.bld-iso-auto\')').toContainText('自动纳入 2 个被依赖提交');
  // 输入：展开区块
  await auto.locator('summary').click();
  // 预期 2：逐条列出 8 位短 hash、主题、两种归属徽标与被依赖说明（短 hash + 条目号）
  await expect(auto.locator('li'), '依赖纳入区块应有两行：auto.locator(\'li\')').toHaveCount(2);
  const blockText = await auto.innerText();
  for (const hash of [x1, x2]) assert.ok(blockText.includes(hash.slice(0, 8)), `区块应含 8 位短 hash ${hash.slice(0, 8)}`);
  assert.ok(blockText.includes('前置一'), '区块应含祖先提交主题');
  assert.ok(blockText.includes('已删除条目 REQ-20260901-001'), '已删除条目祖先应有归属徽标');
  assert.ok(blockText.includes('无单号提交'), '无单号祖先应有无单号徽标');
  assert.ok(blockText.includes('被'), '区块应标明被哪个所选提交依赖');
  assert.ok(blockText.includes(a.id), '被依赖说明应含所选提交的条目号');
});

/** 场景：SPEC-04 无主祖先随全量按序纳入——与冲突文件路径无关的无单号祖先 Y（改 other.js）
 * 同样按 dev 原始顺序纳入重放、留账并出现在区块，main 含其变更、提交增量恰为 X + Y + A。
 * 修订依据：BUG-20261208-004 EXPECT-07（2026-12-08 用户确认全量按序纳入方案，原「不被依赖
 * 的未选祖先不纳入」口径废止）。
 * 单号 REQ-20261208-003。 */
test('SC-DEPS-04 无主祖先随全量纳入按序进入 main', async function test_SC_DEPS_04_无主祖先随全量纳入按序进入main(t) {
  // 输入：已完成条目 A；Git：X（lib.js 前置，被依赖）→ Y（other.js，路径无关无单号祖先）→ A；版本仅关联 A
  const a = i_item(1, { status: 'done' });
  let depHash, selectedHash, yHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    ({ depHash, selectedHash } = f_commitDepThenSelected({
      depMessage: 'feat: 无单号前置提交 X',
      extraCommits: [['other.js', 'Y-无关变更\n', 'feat: 无单号无关祖先 Y']],
    }));
    yHash = f_git(['rev-parse', 'refs/heads/dev~1']);
    f_versionWith([{ itemId: a.id, commits: [selectedHash] }]);
  } });
  const mainCountBefore = Number(f_git(['rev-list', '--count', 'refs/heads/main']));
  await f_mergeViaPage(f);
  // 预期 1：合并成功（全量纳入后依赖链完整）
  await f_waitMergeSettled(f);
  assert.equal(f_readVersion(f).status, 'merged', '版本应合并成功（未实现依赖纳入时将冲突失败）');
  // 预期 2：Y 按全量纳入落进 main；提交增量恰为 X + Y + A 三条重放
  assert.equal(f_mainShow('other.js'), 'Y-无关变更\n', '无单号祖先 Y 应按全量纳入落进 main 树');
  assert.equal(Number(f_git(['rev-list', '--count', 'refs/heads/main'])), mainCountBefore + 3, 'main 增量应恰为 X + Y + A 三条重放');
  // 预期 3：留账与区块按 dev 原始序含 X 与 Y
  const saved = f_readVersion(f);
  assert.deepEqual((saved.merge?.depsIncluded || []).map((d) => d.hash), [depHash, yHash], 'depsIncluded 应按 dev 原始序含 X 与 Y');
  const auto = f.page.locator('.bld-iso-auto');
  // 输入：展开区块——bld-iso-auto 折叠 details 默认收起，innerText 只含 summary 一行，
  // 须先点 summary 展开再断言行内容（对齐 SC-DEPS-03 的交互步骤）
  await auto.locator('summary').click();
  await expect(auto.locator('li'), '依赖纳入区块应有两行：auto.locator(\'li\')').toHaveCount(2);
  const blockText = await auto.innerText();
  assert.ok(blockText.includes(yHash.slice(0, 8)), '区块应含无单号祖先 Y');
});

/** 场景：SPEC-05 重试幂等——合并成功（含自动纳入）后重开合并：已重放提交（含被依赖祖先）
 * 不重复执行，main 无重复提交，留账与重放证据去重不膨胀。
 * 单号 REQ-20261208-003。 */
test('SC-DEPS-05 重试幂等不重复执行', async function test_SC_DEPS_05_重试幂等不重复执行(t) {
  // 输入：已完成条目 A；Git：无单号祖先 X → A；版本仅关联 A；先完成一次合并
  const a = i_item(1, { status: 'done' });
  let depHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    ({ depHash } = f_commitDepThenSelected({ depMessage: 'feat: 无单号前置提交 X' }));
    const selectedHash = f_git(['rev-parse', 'refs/heads/dev']);
    f_versionWith([{ itemId: a.id, commits: [selectedHash] }]);
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  assert.equal(f_readVersion(f).status, 'merged', '首次合并应成功（未实现依赖纳入时将冲突失败）');
  const afterFirst = f_readVersion(f);
  const mainCountFirst = Number(f_git(['rev-list', '--count', 'refs/heads/main']));
  // 输入：对已合并版本重开合并（补入口径，幂等）——以 merge.startedAt 变化确认第二轮合并确已开始
  const startedBefore = f_readVersion(f).merge?.startedAt;
  await f_mergeViaPage(f);
  await expect.poll(() => f_readVersion(f).merge?.startedAt, { timeout: 15_000, message: '等待重开合并开始' }).not.toBe(startedBefore);
  await f_waitMergeSettled(f);
  // 预期 1：版本保持已合并
  assert.equal(f_readVersion(f).status, 'merged', '重开合并后应保持已合并');
  // 预期 2：main 提交数不变（无重复重放）
  assert.equal(Number(f_git(['rev-list', '--count', 'refs/heads/main'])), mainCountFirst, '重开合并不得在 main 产生新提交');
  // 预期 3：重放证据与依赖纳入留账按 hash 去重、数量不变
  const afterRetry = f_readVersion(f);
  assert.equal((afterRetry.merge?.replays || []).length, (afterFirst.merge?.replays || []).length, '重放证据不得重复累积');
  assert.equal((afterRetry.merge?.depsIncluded || []).filter((d) => d.hash === depHash).length, 1, '依赖纳入留账按 hash 去重');
});

/** 场景：SPEC-06 无法自动纳入时点名诊断——被依赖前置带看板仍存在的条目编号（有条目归属
 * 未入选）时不自动纳入：合并失败且报错点名缺失前置（短 hash + 主题）与依赖它的所选提交
 * （短 hash + 条目号），不再只报「隔离合并冲突」。
 * 单号 REQ-20261208-003。 */
test('SC-DEPS-06 有条目归属前置点名诊断', async function test_SC_DEPS_06_有条目归属前置点名诊断(t) {
  // 输入：看板两个已完成条目（001 在板未入选、002 入版本）；Git：前置 W（主题含 REQ-20261001-001）
  // → A；版本仅关联 002 的提交
  const holder = i_item(1, { status: 'done' });
  const a = i_item(2, { status: 'done' });
  let wHash, selectedHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [holder, a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit('lib.js', 'W-功能\n基线\n', `feat: 前置导航交互 ${holder.id}`);
    wHash = f_git(['rev-parse', 'HEAD']);
    f_commit('lib.js', 'A-功能\nW-功能\n基线\n', 'feat: 所选条目提交 A');
    selectedHash = f_git(['rev-parse', 'HEAD']);
    f_versionWith([{ itemId: a.id, commits: [selectedHash] }]);
  } });
  const mainCountBefore = Number(f_git(['rev-list', '--count', 'refs/heads/main']));
  await f_mergeViaPage(f);
  // 预期 1：合并失败、版本可重试（failed）
  await f_waitMergeSettled(f);
  assert.equal(f_readVersion(f).status, 'failed', '有条目归属前置未纳入时版本应停在失败待重试');
  // 预期 2：报错点名缺失前置与依赖它的所选提交（8 位短 hash + 主题 + 条目号）
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(error.includes(wHash.slice(0, 8)), `报错应含缺失前置短 hash ${wHash.slice(0, 8)}（实际：${error.slice(0, 200)}）`);
  assert.ok(error.includes('前置导航交互'), '报错应含缺失前置主题');
  assert.ok(error.includes(selectedHash.slice(0, 8)), '报错应含依赖它的所选提交短 hash');
  assert.ok(error.includes(a.id), '报错应含依赖它的所选提交条目号');
  // 预期 3：有条目归属祖先不自动纳入：无留账、不进 main、无依赖纳入区块
  const saved = f_readVersion(f);
  assert.equal((saved.merge?.depsIncluded || []).length, 0, '有条目归属前置不得自动纳入');
  assert.equal(Number(f_git(['rev-list', '--count', 'refs/heads/main'])), mainCountBefore, '失败合并不得改动 main');
  await expect(f.page.locator('.bld-iso-auto'), '无依赖纳入时不得渲染区块：f.page.locator(\'.bld-iso-auto\')').toHaveCount(0);
});

/** 场景：SPEC-07 执行隔离与工作区不受影响——依赖纳入合并全程在临时隔离工作树执行：
 * 合并含自动纳入完成后当前分支仍在 dev，工作区未提交改动原样保留。
 * 单号 REQ-20261208-003。 */
test('SC-DEPS-07 执行隔离与工作区不受影响', async function test_SC_DEPS_07_执行隔离与工作区不受影响(t) {
  // 输入：已完成条目 A；Git：无单号祖先 X → A；版本仅关联 A；工作区另有一处未提交改动
  const a = i_item(1, { status: 'done' });
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    const { selectedHash } = f_commitDepThenSelected({ depMessage: 'feat: 无单号前置提交 X' });
    f_versionWith([{ itemId: a.id, commits: [selectedHash] }]);
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/scratch.txt`, '未提交改动\n');
  } });
  await f_mergeViaPage(f);
  // 预期 1：合并成功
  await f_waitMergeSettled(f);
  assert.equal(f_readVersion(f).status, 'merged', '版本应合并成功（未实现依赖纳入时将冲突失败）');
  // 预期 2：当前分支保持 dev，未切到 main
  assert.equal(f_git(['branch', '--show-current']), 'dev', '合并后工作目录应仍在 dev');
  // 预期 3：工作区未提交改动原样保留
  assert.equal(liteFs.readFileSync(`${i_PROJECT_ROOT}/scratch.txt`, 'utf8'), '未提交改动\n', '工作区未提交改动不得被合并影响');
  // 预期 4：main 前进且含被依赖祖先内容（合并经隔离工作树作用于 main 引用）
  assert.equal(f_mainShow('lib.js'), 'A-功能\nX-功能\n基线\n', 'main 应含被依赖祖先与所选提交的叠加内容');
});

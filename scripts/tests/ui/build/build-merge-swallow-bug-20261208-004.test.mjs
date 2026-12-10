// 隔离合并失败被吞掉的用例（BUG-20261208-004）：依赖提交重放失败时被依赖的所选提交必须记为
// 失败（SC-01），合并循环中止后未处理的所选提交逐个补失败行（SC-02），报错条目号显示真实编号
// 不出现 undefined（SC-03），历史误标提交重新入队自动重放、重放失败时点名误标历史与被依赖条目
//（SC-04）。
// 环境边界：litenvi-node lite 链（内存 fs + 内存 Git），经真实页面与生产前后端驱动完整合并
// 流程；Git 历史在 setup 内真实构造（main 与 dev 在共同改动文件上分叉时 cherry-pick 必冲突）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
// 预期红灯：修复完成前 SC-01 ~ SC-04 全部红灯——当前实现把无失败行的条目误标为已合并、报错
// 条目号显示 undefined、误标条目重试不入队。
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

// 读 main 分支上某文件内容（不存在返回 null，用于断言提交未进 main 树）。
function f_mainShow(path) {
  const result = liteChildProcess.spawnSync('git', ['show', `refs/heads/main:${path}`], { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  return result.status === 0 ? result.stdout : null;
}

function f_commit(file, content, message) {
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/${file}`, content);
  f_git(['add', '--', file]);
  f_git(['commit', '-m', message]);
}

// 基线仓库：main 一个基线提交（含 lib.js，供 main 侧分叉），dev 为工作分支（合并前置要求当前分支在 dev）。
function f_initRepo() {
  f_git(['init', '-b', 'main']);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '基线\n');
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/lib.js`, '基线\n');
  f_git(['add', '--', 'baseline.txt', 'lib.js']);
  f_git(['commit', '-m', 'chore: 基线']);
  f_git(['switch', '-c', 'dev']);
}

// main 侧独立改动：切回 main 修改 lib.js 后切回 dev——dev 上依赖 lib.js 旧内容的提交重放必冲突。
function f_commitMainDiverge() {
  f_git(['switch', 'main']);
  f_commit('lib.js', 'M-改动\n基线\n', 'feat: main 侧独立推进');
  f_git(['switch', 'dev']);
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

/** 场景：SC-01（EXPECT-01）依赖提交重放失败时，被依赖的所选提交必须记为失败——条目 A 两个
 * 提交，前一个已干净重放，后一个因依赖提交 D 冲突失败；该条目必须有指明依赖失败的失败行、
 * 不得标为已合并，版本显示合并失败及原因。
 * 单号：BUG-20261208-004。 */
test('SC-01 依赖提交失败记入条目失败行', async function test_SC01_依赖提交失败记入条目失败行(t) {
  // 输入：已完成条目 A（提交 P1 + P2）；Git：main 基线（lib.js）→ dev：P1 加新文件（可干净重放）
  // → 无单号依赖提交 D（改 lib.js）→ P2（依赖 D 内容改 lib.js）；main 侧独立改 lib.js 造成分叉
  const a = i_item(1, { status: 'done' });
  let depHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit('solo.txt', 'P1\n', 'feat: 条目A前置提交 P1');
    const p1 = f_git(['rev-parse', 'HEAD']);
    f_commit('lib.js', 'D-行\n基线\n', 'feat: 无单号依赖提交 D');
    depHash = f_git(['rev-parse', 'HEAD']);
    f_commit('lib.js', 'P2-行\nD-行\n基线\n', 'feat: 条目A修复提交 P2');
    const p2 = f_git(['rev-parse', 'HEAD']);
    f_commitMainDiverge();
    f_versionWith([{ itemId: a.id, commits: [p1, p2] }]);
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：版本停在合并失败（未修复时 P2 无结果行、条目被误标已合并、版本误判全部成功）
  assert.equal(f_readVersion(f).status, 'failed', '依赖提交失败时版本应停在失败待重试（未修复时将误判已合并）');
  // 预期 2：条目 A 不标为已合并（未修复时 mergedAt 被写入）
  const saved = f_readVersion(f);
  const rowA = saved.items.find((it) => it.itemId === a.id);
  assert.equal(rowA.mergedAt, null, '含依赖失败提交的条目不得标为已合并');
  // 预期 3：条目 A 有失败行，错误指明依赖提交失败（含依赖提交 8 位短 hash）
  const errorA = String(rowA.mergeError || '');
  assert.ok(errorA.includes(depHash.slice(0, 8)), `失败行应指明依赖提交 ${depHash.slice(0, 8)} 失败（实际：${errorA.slice(0, 200)}）`);
  assert.ok(errorA.includes('依赖'), '失败行应写明是依赖提交失败');
  // 预期 4：版本合并失败原因可见（merge.error 含条目号与依赖说明），供发布页警示条展示
  const versionError = String(saved.merge?.error || '');
  assert.ok(versionError.includes(a.id), `版本失败原因应含条目号（实际：${versionError.slice(0, 200)}）`);
  // 预期 5：main 事实独立核对——P1 已重放进 main；依赖 D 与 P2 都未进 main（lib.js 保持 main 侧内容）
  assert.equal(f_mainShow('solo.txt'), 'P1\n', '中止前已成功的 P1 应已重放进 main');
  assert.equal(f_mainShow('lib.js'), 'M-改动\n基线\n', '依赖 D 与 P2 不得进入 main');
});

/** 场景：SC-02（EXPECT-02）合并循环中止后，队列里尚未处理的所选提交逐个补失败行——条目 B 的
 * 部分提交排在中止点之后，必须有「前序提交失败，未执行」的失败行、不得标为已合并。
 * 单号：BUG-20261208-004。 */
test('SC-02 中止后未处理提交补失败行', async function test_SC02_中止后未处理提交补失败行(t) {
  // 输入：条目 A（提交 P1 + P2，P2 依赖失败）与条目 B（提交 P0 + P3 + P4，P0 在中止点前、
  // P3/P4 在中止点后）；Git 与 SC-01 同构，B 的提交都改独立新文件
  const a = i_item(1, { status: 'done' });
  const b = i_item(2, { status: 'done' });
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a, b] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit('b0.txt', 'P0\n', 'feat: 条目B前置提交 P0');
    const p0 = f_git(['rev-parse', 'HEAD']);
    f_commit('solo.txt', 'P1\n', 'feat: 条目A前置提交 P1');
    const p1 = f_git(['rev-parse', 'HEAD']);
    f_commit('lib.js', 'D-行\n基线\n', 'feat: 无单号依赖提交 D');
    f_commit('lib.js', 'P2-行\nD-行\n基线\n', 'feat: 条目A修复提交 P2');
    const p2 = f_git(['rev-parse', 'HEAD']);
    f_commit('b3.txt', 'P3\n', 'feat: 条目B提交 P3');
    const p3 = f_git(['rev-parse', 'HEAD']);
    f_commit('b4.txt', 'P4\n', 'feat: 条目B提交 P4');
    const p4 = f_git(['rev-parse', 'HEAD']);
    f_commitMainDiverge();
    f_versionWith([
      { itemId: b.id, commits: [p0, p3, p4] },
      { itemId: a.id, commits: [p1, p2] },
    ]);
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：版本停在合并失败（未修复时 B 只有 P0 成功行，被误标已合并、版本误判全部成功）
  assert.equal(f_readVersion(f).status, 'failed', '循环中止后版本应停在失败待重试');
  // 预期 2：条目 B 不标为已合并（未修复时只有 P0 的成功行，mergedAt 被误写）
  const saved = f_readVersion(f);
  const rowB = saved.items.find((it) => it.itemId === b.id);
  assert.equal(rowB.mergedAt, null, '有未执行提交的条目不得标为已合并');
  // 预期 3：条目 B 有失败行，原因写明前序提交失败、未执行
  const errorB = String(rowB.mergeError || '');
  assert.ok(errorB.includes('前序提交失败') && errorB.includes('未执行'), `B 的失败行应写明「前序提交失败，未执行」（实际：${errorB.slice(0, 200)}）`);
  // 预期 4：main 事实独立核对——中止点前的 P0 已重放；中止点后的 P3/P4 未执行、未进 main
  assert.equal(f_mainShow('b0.txt'), 'P0\n', '中止点前的 P0 应已重放进 main');
  assert.equal(f_mainShow('b3.txt'), null, '中止点后的 P3 不得进入 main');
  assert.equal(f_mainShow('b4.txt'), null, '中止点后的 P4 不得进入 main');
});

/** 场景：SC-03（EXPECT-03）报错条目号显示真实编号——冲突候选归属看板现存条目 W（未入选）时，
 * 点名报错必须显示 W 的真实条目号，不出现「undefined」。
 * 单号：BUG-20261208-004。 */
test('SC-03 报错条目号显示真实编号', async function test_SC03_报错条目号显示真实编号(t) {
  // 输入：看板两个已完成条目（W 在板未入选、A 入版本）；Git：W 改 lib.js → A 依赖 W 内容改
  // lib.js；main 侧独立改 lib.js 造成分叉
  const holder = i_item(1, { status: 'done' });
  const a = i_item(2, { status: 'done' });
  let wHash, selectedHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [holder, a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit('lib.js', 'W-行\n基线\n', `feat: 前置导航交互 ${holder.id}`);
    wHash = f_git(['rev-parse', 'HEAD']);
    f_commit('lib.js', 'P-行\nW-行\n基线\n', 'feat: 条目A修复提交');
    selectedHash = f_git(['rev-parse', 'HEAD']);
    f_commitMainDiverge();
    f_versionWith([{ itemId: a.id, commits: [selectedHash] }]);
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：版本停在失败待重试（有条目归属前置不自动纳入）
  await f_waitMergeSettled(f);
  assert.equal(f_readVersion(f).status, 'failed', '有条目归属前置未入选时版本应停在失败待重试');
  // 预期 2：报错在「其条目 <编号>」槽位显示真实条目号，不出现「undefined」（未修复时模板取
  // 不到 ticket 显示 undefined；条目号出现在主题引文里不算命中）
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(error.includes(`其条目 ${holder.id} 仍在看板`), `报错「其条目」槽位应显示真实条目号 ${holder.id}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('undefined'), `报错不得出现 undefined（实际：${error.slice(0, 240)}）`);
  // 预期 3：报错同时点名缺失前置短 hash 与依赖它的所选提交
  assert.ok(error.includes(wHash.slice(0, 8)), `报错应含缺失前置短 hash ${wHash.slice(0, 8)}`);
  assert.ok(error.includes(selectedHash.slice(0, 8)), '报错应含被依赖的所选提交短 hash');
});

/** 场景：SC-04（EXPECT-04）历史误标提交重新入队自动重放、重放失败时点名误标历史——条目 A
 * 已被标为已合并但其提交不在 main 上；重试合并应重新入队该提交并自动重放，重放失败时报错
 * 写明此前被误标、本次重放失败原因及被依赖的条目，不再说「未入选本版本」。
 * 单号：BUG-20261208-004。 */
test('SC-04 误标提交重放失败点名误标与依赖条目', async function test_SC04_误标提交重放失败点名误标与依赖条目(t) {
  // 输入：看板 W 在板未入选、A 入版本且被种子数据误标为已合并（mergedAt 已写、提交不在 main）；
  // Git：W 改 lib.js → A 的提交 Pa 依赖 W 内容；main 侧独立改 lib.js——重试时 Pa 重放必失败
  const holder = i_item(1, { status: 'done' });
  const a = i_item(2, { status: 'done' });
  let misHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [holder, a] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit('lib.js', 'W-行\n基线\n', `feat: 前置导航交互 ${holder.id}`);
    f_commit('lib.js', 'P-行\nW-行\n基线\n', 'feat: 条目A修复提交');
    misHash = f_git(['rev-parse', 'HEAD']);
    f_commitMainDiverge();
    // 种子：复刻 2026-12-08 的误标现场——条目已写 mergedAt，但提交从未进入 main；版本停在现场失败态
    f_versionWith([{ itemId: a.id, commits: [misHash], mergedAt: '2026-12-08T10:10:00.000Z' }]);
    const seeded = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
    liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify({ ...seeded, status: 'failed', merge: { error: `${a.id}：历史误标现场（种子数据）` } }));
  } });
  // 输入：发布页点「重试挑选合并」
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：误标条目被重新入队重放并失败，版本停在失败（未修复时误标条目被跳过、误判已合并）
  assert.equal(f_readVersion(f).status, 'failed', '误标提交重放失败时版本应停在失败（未修复时重试直接误判已合并）');
  // 预期 2：报错写明该提交此前被误标、本次重放失败，并点名被依赖的条目与缺失前置
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(error.includes('误标'), `报错应写明提交此前被误标（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes(misHash.slice(0, 8)), `报错应含误标提交短 hash ${misHash.slice(0, 8)}`);
  assert.ok(error.includes(a.id), `报错应写明被依赖（所属）条目 ${a.id}`);
  assert.ok(error.includes(holder.id), `报错应含本次重放失败指向的前置条目 ${holder.id}`);
  // 预期 3：误标条目的 mergedAt 复位，不再以「已合并」挡住后续重试
  const rowA = f_readVersion(f).items.find((it) => it.itemId === a.id);
  assert.equal(rowA.mergedAt, null, '重放失败后误标条目的 mergedAt 应复位');
});

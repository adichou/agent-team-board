// 依赖纳入误判条目文档与点名无关前置的用例（BUG-20261209-005）：依赖查找判「纯条目文档提交」
// 时只认 .md 扩展名，已删除条目文档提交里混着 coverage.json 等非 .md 文件就被当成无主代码提交
// 纳入重放，在已删除条目的文档上冲突（SC-01，EXPECT-01）；混合提交（条目目录内 + 目录外都有）
// 应只按代码部分纳入、条目文档部分冲突不阻断（SC-02，EXPECT-02）；「缺少前置提交」点名取第一个
// 归属现存条目的祖先、不看它改没改冲突文件，报错把人引向无关条目（SC-03，EXPECT-03）；以 2.0.0
// 预演的实际提交形态（fac327b2 / b87af93d / da34e5f4 同构）整体验证不再停在这两处（SC-04，
// EXPECT-04）。
// 环境边界：litenvi-node lite 链（内存 fs + 内存 Git），经真实页面与生产前后端驱动完整合并流程；
// Git 历史在 setup 内真实构造（main 侧内容分叉让所选提交真实冲突），不 Mock 业务函数、不预置
// 业务结果。用例注释格式：用例上方「场景」多行注释；语句中「输入」标记输入；断言按「预期 1/2/…」
// 逐条注释。
// 预期红灯：修复完成前 SC-01、SC-03、SC-04 红灯——当前实现把带非 .md 文件的已删除条目文档提交
// 纳入重放（SC-01 的留账与 main 树断言、SC-03/SC-04 的点名断言）；SC-02 在当前实现下合并会
// 「成功」但已删除条目的非 .md 条目文档被带进 main，其 main 树与留账断言同为红灯。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 已删除条目的条目目录（该编号不在看板上，主题带它即判为已删除条目提交）。
const DELETED_ITEM_ID = 'REQ-20260901-001';

function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout.trim();
}

// 读 main 分支上某文件内容（不存在返回 null，用于独立核对 main 树事实）。
function f_mainShow(file) {
  const result = liteChildProcess.spawnSync('git', ['show', `refs/heads/main:${file}`], { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  return result.status === 0 ? result.stdout : null;
}

// files 为 [相对路径, 内容] 数组：逐个写入（lite-fs 不自动建父目录，先 mkdir），一次性 add 后提交。
function f_commit(files, message) {
  for (const [file, content] of files) {
    liteFs.mkdirSync(path.dirname(`${i_PROJECT_ROOT}/${file}`), { recursive: true });
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/${file}`, content);
  }
  f_git(['add', '--', ...files.map(([file]) => file)]);
  f_git(['commit', '-m', message]);
}

// 基线仓库：main 一个基线提交（含 lib.js，可选附加 main 既有文件），dev 为工作分支（合并前置
// 要求当前分支在 dev）。
function f_initRepo(baselineFiles = []) {
  f_git(['init', '-b', 'main']);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '基线\n');
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/lib.js`, '基线\n');
  f_git(['add', '--', 'baseline.txt', 'lib.js']);
  f_git(['commit', '-m', 'chore: 基线']);
  if (baselineFiles.length) f_commit(baselineFiles, 'chore: main 既有遗留文件');
  f_git(['switch', '-c', 'dev']);
}

// 把提交号写回版本记录（版本计划条目关联是合并的真实输入）。
function f_patchVersion(patch) {
  const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
  liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify({ ...version, ...patch }));
}

// 在 main 侧独立推进 lib.js（制造与 dev 所选提交的真实内容分叉，冲突由内容差异真实产生）。
function f_advanceMainLib() {
  f_git(['switch', 'main']);
  f_commit([['lib.js', 'M-改\n基线\n']], 'chore: main 侧独立推进');
  f_git(['switch', 'dev']);
}

function f_readVersion(f) {
  return JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
}

// 从发布页真实入口执行挑选合并（选版本卡 → 合并步 → 合并按钮 → 确认）。
async function f_mergeViaPage(f) {
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="merge"]').click();
  await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click();
  await f.page.locator('#bldMergeGo').click();
}

// 等合并走到终态（merged / failed 任一）再由用例断言核对——不预设成败，失败快结算；
// 期望值核对一律用 node:assert（ERR_ASSERTION），不用 playwright expect（其失败不计有效红灯）。
async function f_waitMergeSettled(f) {
  await expect.poll(() => f_readVersion(f).status, { timeout: 15_000, message: '等待合并结算到终态' }).toMatch(/^(merged|failed)$/);
}

/** 场景：SC-01（EXPECT-01）条目目录下的任何文件都算条目文档——已删除条目的纯条目文档提交
 * 改了 1 个 .md 加 1 个 coverage.json（全部在 agent-team-board/data/requirements/<条目ID>/ 内），
 * 不得因多了非 .md 文件被当成无主代码提交纳入依赖重放：不进纳入留账、不产生重放、已删除条目
 * 的文档不落进 main；所选提交与 main 的真实冲突按既有真实冲突口径报错。
 * 单号：BUG-20261209-005。 */
test('SC-01 条目目录内非md文件也算条目文档', async function test_SC01_条目目录内非md文件也算条目文档(t) {
  // 输入：看板仅入选条目 R（REQ-20260901-001 不在板，其提交视为已删除条目）；Git：main 基线 →
  // dev 提交 D（已删除条目目录内 README.md + coverage.json 各一个提交）→ X（R 的提交，改 lib.js）
  // → main 侧独立推进 lib.js 制造真实冲突；版本关联 R 的 X
  const r = i_item(1, { status: 'done' });
  let dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [r] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit([
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/README.md`, '归档说明\n'],
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/coverage.json`, '{"cases":11}\n'],
    ], `doc: 归档条目文档与过程证据 ${DELETED_ITEM_ID}`);
    dHash = f_git(['rev-parse', 'HEAD']);
    f_commit([['lib.js', 'X-功能\n基线\n']], `feat: 依赖看板筛选 ${r.id}`);
    xHash = f_git(['rev-parse', 'HEAD']);
    f_advanceMainLib(); // main 侧独立改 lib.js：X 重放必真实冲突
    f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }] });
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（基线）：版本停在失败待重试——X 与 main 真实冲突，修复前后都不得误判已合并
  assert.equal(f_readVersion(f).status, 'failed', '所选提交与 main 真实冲突时版本应停在失败待重试');
  const rowR = f_readVersion(f).items.find((it) => it.itemId === r.id);
  assert.equal(rowR.mergedAt, null, '含未合入提交的条目不得标为已合并');
  // 预期 2（本单核心，未修复时红灯）：纯条目文档提交 D 不纳入依赖重放——纳入留账为空、重放
  // 证据不含 D（未修复时 coverage.json 被当成代码，D 被纳入并重放）
  const saved = f_readVersion(f);
  const deps = saved.merge?.depsIncluded || [];
  assert.deepEqual(deps, [], `纯条目文档提交不得进入纳入留账（实际：${JSON.stringify(deps).slice(0, 200)}）`);
  assert.ok(!(saved.merge?.replays || []).some((row) => row.original === dHash), '纯条目文档提交不得产生重放证据');
  // 预期 3（未修复时红灯）：已删除条目的条目文档不落进 main——两个文件都不得出现
  assert.equal(f_mainShow(`agent-team-board/data/requirements/${DELETED_ITEM_ID}/README.md`), null, '已删除条目的 .md 条目文档不得带进 main');
  assert.equal(f_mainShow(`agent-team-board/data/requirements/${DELETED_ITEM_ID}/coverage.json`), null, '已删除条目的非 .md 条目文档不得带进 main');
  // 预期 4：报错按真实冲突口径指明失败来源——X 的短 hash、冲突文件 lib.js 与「隔离合并冲突」
  const error = String(saved.merge?.error || '');
  assert.ok(error.includes(xHash.slice(0, 8)), `报错应指明真实冲突提交（X ${xHash.slice(0, 8)}）（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('隔离合并冲突'), `无候选时应按真实冲突口径报错（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('lib.js'), `报错应列出冲突文件 lib.js（实际：${error.slice(0, 240)}）`);
  // 预期 5：main 树基线核对——lib.js 保持 main 侧独立推进的内容
  assert.equal(f_mainShow('lib.js'), 'M-改\n基线\n', 'main 应保持 main 侧独立推进的内容，失败合并不得改动 main');
});

/** 场景：SC-02（EXPECT-02）混有代码的文档提交只看代码部分——已删除条目的混合提交 M（条目目录内
 * coverage.json + 目录外 lib.js）按代码提交处理、照常纳入；其重放冲突只落在条目文档部分
 * （coverage.json，main 上有遗留旧版）时跳过文档只重放代码，合并走完：代码落进 main、条目文档
 * 保持 main 原值（沿用 BUG-20261208-004 EXPECT-07 口径扩展到非 .md 条目文档）。
 * 单号：BUG-20261209-005。 */
test('SC-02 混合提交只看代码且条目文档冲突不阻断', async function test_SC02_混合提交只看代码且条目文档冲突不阻断(t) {
  // 输入：看板仅入选条目 R；Git：main 基线（含该条目目录下 coverage.json v1 遗留）→ dev 提交
  // E（纯条目文档，coverage.json v1→v2）→ M（混合：coverage.json v2→v3 + lib.js 追加 M-行）→
  // P（R 的提交，lib.js 追加 P-功能）；版本关联 R 的 P
  const r = i_item(1, { status: 'done' });
  let eHash, mHash, pHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [r] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo([[`agent-team-board/data/requirements/${DELETED_ITEM_ID}/coverage.json`, 'v1\n']]);
    f_commit([[`agent-team-board/data/requirements/${DELETED_ITEM_ID}/coverage.json`, 'v2\n']], `docs: 更新过程证据 ${DELETED_ITEM_ID}`);
    eHash = f_git(['rev-parse', 'HEAD']);
    f_commit([
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/coverage.json`, 'v3\n'],
      ['lib.js', 'M-行\n基线\n'],
    ], `feat: 混合提交（条目文档与代码） ${DELETED_ITEM_ID}`);
    mHash = f_git(['rev-parse', 'HEAD']);
    f_commit([['lib.js', 'P-功能\nM-行\n基线\n']], `feat: 条目修复提交 ${r.id}`);
    pHash = f_git(['rev-parse', 'HEAD']);
    f_patchVersion({ items: [{ itemId: r.id, commits: [pHash] }] });
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：合并走完——M 的条目文档冲突不阻断代码重放，版本已合并（修复前后都不得停在失败）
  assert.equal(f_readVersion(f).status, 'merged', `混合提交的条目文档冲突不得阻断代码重放（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  // 预期 2（本单核心，未修复时红灯）：纯条目文档提交 E 不纳入——纳入留账恰含混合提交 M 一条
  // （未修复时 E 里的 coverage.json 被当成代码，E 一并纳入）
  const saved = f_readVersion(f);
  const deps = (saved.merge?.depsIncluded || []).map((d) => d.hash);
  assert.deepEqual(deps, [mHash], `纳入留账应恰含混合提交 M（实际：${deps.map((h) => h.slice(0, 8)).join('、') || '空'}）`);
  // 预期 3（未修复时红灯）：重放证据含 M（dep 行）与 P，不含 E
  const replayOriginals = (saved.merge?.replays || []).map((row) => row.original);
  assert.deepEqual(replayOriginals, [mHash, pHash], `重放证据应恰含 M 与 P（实际：${replayOriginals.map((h) => h.slice(0, 8)).join('、')}）`);
  // 预期 4：条目文档不落地——coverage.json 保持 main 上的 v1（未修复时 E/M 依次把它推到 v3）
  assert.equal(f_mainShow(`agent-team-board/data/requirements/${DELETED_ITEM_ID}/coverage.json`), 'v1\n', '条目文档部分不得落进 main，应保持 main 原值');
  // 预期 5：代码部分完整落进 main——lib.js 为 M 与 P 的叠加内容
  assert.equal(f_mainShow('lib.js'), 'P-功能\nM-行\n基线\n', 'main 应含混合提交与所选提交的代码叠加内容');
  // 预期 6：条目 R 记录合并完成、版本报错为空
  const rowR = saved.items.find((it) => it.itemId === r.id);
  assert.ok(rowR.mergedAt, '合并走完后条目应记录合并完成');
  assert.equal(saved.merge?.error ?? null, null, '合并成功时版本报错应为空');
});

/** 场景：SC-03（EXPECT-03）报错点名的前置必须是真正相关的那一个——无主候选用尽时，「缺少前置
 * 提交」只能点名改过本次冲突文件的现存条目祖先；祖先里归属现存条目但只改了自己条目文档的
 * 提交 B 与冲突文件零交集，不得被点名，也不出现「把该提交加入版本计划」引导；无主候选里只有
 * 纯条目文档提交 D（.md + coverage.json）不纳入，最终按真实冲突口径报错。
 * 单号：BUG-20261209-005。 */
test('SC-03 点名前置必须改过冲突文件', async function test_SC03_点名前置必须改过冲突文件(t) {
  // 输入：看板条目 W（在板未入选，提交 B 只改它自己的条目文档）与 R（入选本版本）；Git：
  // main 基线 → dev 提交 B（W 的条目文档 README.md）→ D（已删除条目目录内 README.md +
  // coverage.json）→ X（R 的提交，改 lib.js）→ main 侧独立推进 lib.js；版本关联 R 的 X
  const holder = i_item(2, { status: 'done' });
  const r = i_item(1, { status: 'done' });
  let bHash, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [holder, r] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit([[`agent-team-board/data/requirements/${holder.id}/README.md`, 'B-文档\n']], `doc: 批注指引 ${holder.id}`);
    bHash = f_git(['rev-parse', 'HEAD']);
    f_commit([
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/README.md`, '归档说明\n'],
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/coverage.json`, '{"cases":11}\n'],
    ], `doc: 归档条目文档与过程证据 ${DELETED_ITEM_ID}`);
    dHash = f_git(['rev-parse', 'HEAD']);
    f_commit([['lib.js', 'X-功能\n基线\n']], `feat: 依赖看板筛选 ${r.id}`);
    xHash = f_git(['rev-parse', 'HEAD']);
    f_advanceMainLib();
    f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }] });
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（基线）：版本停在失败待重试——X 与 main 真实冲突，修复前后都不得误判已合并
  assert.equal(f_readVersion(f).status, 'failed', '所选提交与 main 真实冲突时版本应停在失败待重试');
  // 预期 2（本单核心，未修复时红灯）：报错不得点名与冲突无关的 B / W——不出现「缺少前置提交」、
  // B 的短 hash、W 的条目号与「请把该提交加入版本计划」引导（未修复时 B 是第一个归属现存条目
  // 的祖先，被当成 blocker 点名）
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(!error.includes('缺少前置提交'), `与冲突无关的前置不得触发「缺少前置提交」（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(bHash.slice(0, 8)), `报错不得点名与冲突无关的提交 ${bHash.slice(0, 8)}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(holder.id), `报错不得出现与冲突无关的条目 ${holder.id}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('请把该提交加入版本计划'), `报错不得引导把与冲突无关的条目加入计划（实际：${error.slice(0, 240)}）`);
  // 预期 3：报错按真实冲突口径指明失败来源——X 的短 hash、冲突文件 lib.js 与「隔离合并冲突」
  assert.ok(error.includes(xHash.slice(0, 8)), `报错应指明真实冲突提交（X ${xHash.slice(0, 8)}）（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('隔离合并冲突'), `无相关候选时应按真实冲突口径报错（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('lib.js'), `报错应列出冲突文件 lib.js（实际：${error.slice(0, 240)}）`);
  // 预期 4（未修复时红灯）：纯条目文档提交 D 不纳入重放——留账为空、重放证据不含 D
  const saved = f_readVersion(f);
  assert.deepEqual(saved.merge?.depsIncluded || [], [], `纯条目文档提交不得进入纳入留账（实际：${JSON.stringify(saved.merge?.depsIncluded || []).slice(0, 200)}）`);
  assert.ok(!(saved.merge?.replays || []).some((row) => row.original === dHash), '纯条目文档提交不得产生重放证据');
  // 预期 5（未修复时红灯）：已删除条目与在板未入选条目的条目文档都不落进 main
  assert.equal(f_mainShow(`agent-team-board/data/requirements/${DELETED_ITEM_ID}/coverage.json`), null, '已删除条目的条目文档不得带进 main');
  assert.equal(f_mainShow(`agent-team-board/data/requirements/${holder.id}/README.md`), null, '在板未入选条目的条目文档不得带进 main');
  // 预期 6：main 树基线核对——lib.js 保持 main 侧独立推进的内容
  assert.equal(f_mainShow('lib.js'), 'M-改\n基线\n', 'main 应保持 main 侧独立推进的内容，失败合并不得改动 main');
});

/** 场景：SC-04（EXPECT-04）以 2.0.0 预演的实际提交形态整体验证——祖先序列为「现存条目 3 个 .md
 * 文档提交 B（b87af93d 同构，是 D 的祖先）→ 已删除条目 4 个 .md + 1 个 coverage.json 文档提交
 * D（fac327b2 同构）→ 入选提交 X（da34e5f4 同构）」，X 与 main 真实冲突后：不再出现针对 D 的
 * 纳入与重放、不再出现针对 B 的「缺少前置提交」，报错落在 X 的真实冲突上（EXPECT-03 口径）。
 * 单号：BUG-20261209-005。 */
test('SC-04 实际2.0.0形态不再停在文档纳入与无关点名', async function test_SC04_实际形态不再停在文档纳入与无关点名(t) {
  // 输入：看板条目 W（在板未入选）与 R（入选本版本）；Git：main 基线 → dev 提交 B（W 的条目
  // 目录 3 个 .md）→ D（已删除条目目录 4 个 .md + 1 个 coverage.json）→ X（R 的提交，改
  // lib.js）→ main 侧独立推进 lib.js；版本关联 R 的 X
  const holder = i_item(2, { status: 'done' });
  const r = i_item(1, { status: 'done' });
  let bHash, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [holder, r] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo();
    f_commit([
      [`agent-team-board/data/requirements/${holder.id}/README.md`, 'W-说明\n'],
      [`agent-team-board/data/requirements/${holder.id}/design.md`, 'W-设计\n'],
      [`agent-team-board/data/requirements/${holder.id}/test-cases.md`, 'W-用例\n'],
    ], `doc: 支持决策批注录制 ${holder.id}`);
    bHash = f_git(['rev-parse', 'HEAD']);
    f_commit([
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/README.md`, '归档-README\n'],
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/design.md`, '归档-设计\n'],
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/test-cases.md`, '归档-用例\n'],
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/test-report.md`, '归档-报告\n'],
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/coverage.json`, '{"cases":11}\n'],
    ], `doc: 归档条目文档与过程证据 ${DELETED_ITEM_ID}`);
    dHash = f_git(['rev-parse', 'HEAD']);
    f_commit([['lib.js', 'X-功能\n基线\n']], `feat: 执行留痕改套件内断言 ${r.id}`);
    xHash = f_git(['rev-parse', 'HEAD']);
    f_advanceMainLib();
    f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }] });
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（基线）：合并停在实际冲突处——X 与 main 真实冲突，版本停在失败待重试且报错符合
  // EXPECT-03 口径：含 X 的短 hash、冲突文件与「隔离合并冲突」，不点名任何未入选条目
  assert.equal(f_readVersion(f).status, 'failed', '合并应停在被选提交的真实冲突处（失败待重试）');
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(error.includes(xHash.slice(0, 8)), `报错应指明真实冲突提交（X ${xHash.slice(0, 8)}）（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('隔离合并冲突'), `报错应符合真实冲突口径（实际：${error.slice(0, 240)}）`);
  // 预期 2（本单核心，未修复时红灯）：不再出现针对 B 的「缺少前置提交」——不出现 B 短 hash、
  // W 的条目号与「请把该提交加入版本计划」引导（未修复时 B 被当成 blocker 点名）
  assert.ok(!error.includes('缺少前置提交'), `不再出现针对无关前置 B 的「缺少前置提交」（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(bHash.slice(0, 8)), `报错不得点名 B ${bHash.slice(0, 8)}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes(holder.id), `报错不得出现 W 的条目号 ${holder.id}（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('请把该提交加入版本计划'), `报错不得出现加入计划引导（实际：${error.slice(0, 240)}）`);
  // 预期 3（本单核心，未修复时红灯）：不再出现针对 D 的纳入与重放——留账为空、重放证据不含 D
  const saved = f_readVersion(f);
  assert.deepEqual(saved.merge?.depsIncluded || [], [], `已删除条目文档提交 D 不得进入纳入留账（实际：${JSON.stringify(saved.merge?.depsIncluded || []).slice(0, 200)}）`);
  assert.ok(!(saved.merge?.replays || []).some((row) => row.original === dHash), '已删除条目文档提交 D 不得产生重放证据');
  // 预期 4（未修复时红灯）：两个条目的条目文档都不落进 main——已删除条目 5 个文件与 W 的文档均缺席
  for (const name of ['README.md', 'design.md', 'test-cases.md', 'test-report.md', 'coverage.json']) {
    assert.equal(f_mainShow(`agent-team-board/data/requirements/${DELETED_ITEM_ID}/${name}`), null, `已删除条目文档 ${name} 不得带进 main`);
  }
  assert.equal(f_mainShow(`agent-team-board/data/requirements/${holder.id}/README.md`), null, '在板未入选条目的条目文档不得带进 main');
  // 预期 5：main 树基线核对——lib.js 保持 main 侧独立推进的内容
  assert.equal(f_mainShow('lib.js'), 'M-改\n基线\n', 'main 应保持 main 侧独立推进的内容，失败合并不得改动 main');
});

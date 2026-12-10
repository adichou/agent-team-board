// 文档合并托管的用例（BUG-20261209-007）：本版本文档合并已完成（版本计划落 docsMerge 账）时，
// 归文档合并管理的文件（发布文档提交与技能文档提交带入 main 的文件）不再参与挑选合并的三方
// 比对——纯文档提交直接短路（不重放、不在 main 产生新提交，SC-01，EXPECT-01）；混合提交的
// 文档部分跳过、代码部分照常重放（SC-02，EXPECT-01）；只有代码部分冲突才算冲突、托管文件不
// 列进冲突清单（SC-03，EXPECT-01 护栏）；文档合并未做时行为不变（SC-04，EXPECT-02 护栏）；
// 「同一行被改写」的形态（逐行相等探测判定不了）不再误报冲突，条目徽标「文档随文档合并」带
// 依据且中英文同步、「重放证据」计数不含文档托管行（SC-05，EXPECT-03）。
// 环境边界：litenvi-node lite 链（内存 fs + 内存 Git），经真实页面与生产前后端驱动完整合并
// 流程；Git 历史在 setup 内真实构造——main 侧的文档最终版为真实提交（等同「文档合并带入」后
// 的 main 树状态），dev 上历史文档提交与 main 同一行分叉制造真实三方冲突，docsMerge 落账真实
// 写入版本计划文件（服务端据此组装托管集合），不 Mock 业务函数、不预置业务结果。用例注释
// 格式：用例上方「场景」多行注释；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
// 预期红灯：修复完成前 SC-01、SC-02、SC-03、SC-05 红灯——当前实现没有文档托管概念，纯文档
// 提交要么干净重放把文档改动带进 main（SC-01）、要么与 main 同行分叉报「隔离合并冲突（
// AGENTS.md）」（SC-02 / SC-05 停 failed），代码真实冲突的报错清单还包含已托管的文档文件
//（SC-03）；SC-04 为护栏（现有行为已正确），不作为红灯登记。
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

// 读 main 分支上某文件内容（不存在返回 null，用于独立核对 main 树事实）。
function f_mainShow(file) {
  const result = liteChildProcess.spawnSync('git', ['show', `refs/heads/main:${file}`], { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  return result.status === 0 ? result.stdout : null;
}

// files 为 [相对路径, 内容] 数组：逐个写入（父目录缺失时先建目录），一次性 add 后提交。
function f_commit(files, message) {
  for (const [file, content] of files) {
    const parts = `${i_PROJECT_ROOT}/${file}`.split('/');
    const dirPath = parts.slice(0, -1).join('/');
    if (dirPath && !liteFs.existsSync(dirPath)) liteFs.mkdirSync(dirPath, { recursive: true });
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/${file}`, content);
  }
  f_git(['add', '--', ...files.map(([file]) => file)]);
  f_git(['commit', '-m', message]);
}

// 基线仓库：main 一个基线提交（lib.js 必有，可带附加既有文件），dev 为工作分支（合并前置要求
// 当前分支在 dev）。
function f_initRepo(baselineFiles = []) {
  f_git(['init', '-b', 'main']);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '基线\n');
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/lib.js`, '基线\n');
  f_git(['add', '--', 'baseline.txt', 'lib.js']);
  f_git(['commit', '-m', 'chore: 基线']);
  if (baselineFiles.length) f_commit(baselineFiles, 'chore: main 既有遗留文件');
  f_git(['switch', '-c', 'dev']);
}

// 把提交号与重放证据写回当前版本记录（版本计划条目关联、docsMerge 落账与 merge.replays 是
// 合并的真实输入；docsMerge 的语义与服务端 i_recordDocsMerge 落账结构一致）。
function f_patchVersion(patch) {
  const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
  liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify({ ...version, ...patch }));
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

/** 场景：SC-01（EXPECT-01）纯文档提交不再重放且合入证据记「文档部分以文档合并为准」——版本
 * 已完成文档合并（docsMerge 落账）时，全部变更文件都归文档合并管理的提交 D1 即使可以干净
 * 重放也不参与比对：不在 main 产生新提交、main 上文档保持文档合并版本，合入证据记
 * via='docs-merge' 与依据提交，条目记 mergedVia='docs-merge'。单号：BUG-20261209-007。 */
test('SC-01 纯文档提交不再重放且合入证据记文档合并为准', async function test_SC01_纯文档提交不再重放且合入证据记文档合并为准(t) {
  // 输入：看板条目 P 与 R 均入选本版本；Git：main 基线（AGENTS.md = L0/L1/L2、lib.js）→
  // dev 提交 D1（P 的提交，AGENTS.md 尾行 L2 改为 L2-D1——main 未改该行，cherry-pick 本可
  // 干净成功）→ dev 提交 DOC（docs: 发布文档，AGENTS.md 的 L1 改为 L1-DOC）→ main 侧真实
  // 提交文档最终版（AGENTS.md = L0/L1-DOC/L2，等同文档合并带入后的 main 树）→ dev 提交 X
  //（R 的提交，改 lib.js）；版本落 docsMerge 账（commitHash=DOC、replayedHash=main 侧提交）
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let d1Hash, docHash, docMain, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo([['AGENTS.md', 'L0\nL1\nL2\n']]);
      f_commit([['AGENTS.md', 'L0\nL1\nL2-D1\n']], `feat: 协作规则同步条目提交 ${p.id}`);
      d1Hash = f_git(['rev-parse', 'HEAD']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2-D1\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docMain = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      f_commit([['lib.js', '基线\nX-功能\n']], `feat: 条目R功能提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: p.id, commits: [d1Hash] }, { itemId: r.id, commits: [xHash] }],
        docsMerge: { commitHash: docHash, replayedHash: docMain, replays: [{ itemId: 'docs', original: docHash, replayed: docMain }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（本单核心，未修复时红灯）：合并走完——D1 被文档合并托管短路，不再按冲突或重放处理
  assert.equal(f_readVersion(f).status, 'merged', `合并应走完（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  const saved = f_readVersion(f);
  // 预期 2：main 上 AGENTS.md 保持文档合并版本、不含 D1 的文档行（修复前 D1 干净重放会带入 L2-D1）
  assert.equal(f_mainShow('AGENTS.md'), 'L0\nL1-DOC\nL2\n', 'main 的 AGENTS.md 应保持文档合并版本（文档部分以文档合并为准）');
  assert.equal(f_mainShow('lib.js'), '基线\nX-功能\n', '代码文件照常重放：X 的 lib.js 改动应落盘');
  // 预期 3：合入证据记 via='docs-merge'、依据 = main 侧文档提交；无 D1 的真重放行（不在 main 产生新提交）
  const d1Row = (saved.merge?.replays || []).find((row) => row.original === d1Hash);
  assert.ok(d1Row, '合入证据应含 D1 的行');
  assert.equal(d1Row.via, 'docs-merge', 'D1 的合入证据应记 via=docs-merge（文档部分以文档合并为准）');
  assert.equal(d1Row.replayed, docMain, 'D1 的合入证据依据应是 main 侧文档提交');
  assert.ok((saved.merge?.replays || []).some((row) => row.original === xHash && row.itemId === r.id), '重放证据应含所选提交 X 的正常行');
  // 预期 4：条目 P 记 mergedVia='docs-merge' 与判定依据短号；条目 R 普通合入
  const rowP = saved.items.find((it) => it.itemId === p.id);
  assert.ok(rowP.mergedAt, '纯文档提交托管后条目 P 应记录合并完成');
  assert.equal(rowP.mergedVia, 'docs-merge', '条目 P 应记 mergedVia=docs-merge');
  assert.equal(rowP.mergeBasis, docMain.slice(0, 12), `条目 P 的判定依据应为 main 侧文档提交短号 ${docMain.slice(0, 12)}`);
  const rowR = saved.items.find((it) => it.itemId === r.id);
  assert.ok(rowR.mergedAt, '条目 R 应正常记录合并完成');
  assert.equal(rowR.mergedVia, undefined, '条目 R 是普通代码合入，不得带 docs-merge 标记');
});

/** 场景：SC-02（EXPECT-01）混合提交文档跳过、代码照常重放——复刻 af9e3d59 同构形态：混合
 * 提交 M 改 AGENTS.md 同一行（与 main 文档最终版三方不同必冲突）+ other.js 追加功能，重放
 * 冲突时 AGENTS.md 部分按文档合并托管跳过、other.js 代码部分三方核对后照常重放成功，重放
 * 证据行附 docsManaged 留痕，合并走完。单号：BUG-20261209-007。 */
test('SC-02 混合提交文档跳过代码照常重放', async function test_SC02_混合提交文档跳过代码照常重放(t) {
  // 输入：看板条目 P 与 R 均入选；Git：main 基线（AGENTS.md = L0/L1/L2、other.js = O-1）→
  // dev 提交 M（P 的混合提交：AGENTS.md 的 L1 改为 L1-M + other.js 追加 M-功能）→ dev 提交
  // DOC（AGENTS.md 的 L1-M 改写为 L1-DOC）→ main 侧真实提交文档最终版（L0/L1-DOC/L2，与
  // L1-M 同一行不同文字——三方不同）→ dev 提交 X（R 的提交，改 lib.js）；版本落 docsMerge 账
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let mHash, docHash, docMain, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo([['AGENTS.md', 'L0\nL1\nL2\n'], ['other.js', 'O-1\n']]);
      f_commit([
        ['AGENTS.md', 'L0\nL1-M\nL2\n'],
        ['other.js', 'O-1\nM-功能\n'],
      ], `feat: 边界守卫与技能文档同步 ${p.id}`);
      mHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docMain = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      f_commit([['lib.js', '基线\nX-功能\n']], `feat: 条目R功能提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: p.id, commits: [mHash] }, { itemId: r.id, commits: [xHash] }],
        docsMerge: { commitHash: docHash, replayedHash: docMain, replays: [{ itemId: 'docs', original: docHash, replayed: docMain }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（本单核心，未修复时红灯）：合并走完——M 冲突后文档部分托管跳过、代码部分重放成功
  assert.equal(f_readVersion(f).status, 'merged', `混合提交应文档跳过、代码重放成功（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  const saved = f_readVersion(f);
  // 预期 2：main 树独立核对——AGENTS.md 保持文档合并版本（无 L1-M），other.js 落 M 的代码改动
  assert.equal(f_mainShow('AGENTS.md'), 'L0\nL1-DOC\nL2\n', '托管文档应保留 main 版本：AGENTS.md 保持文档合并版（无 L1-M）');
  assert.equal(f_mainShow('other.js'), 'O-1\nM-功能\n', '代码部分照常重放：other.js 应含 M 的功能改动');
  // 预期 3：M 的重放证据行存在（有重放提交）且附 docsManaged 留痕；X 正常重放
  const mRow = (saved.merge?.replays || []).find((row) => row.original === mHash);
  assert.ok(mRow, '重放证据应含混合提交 M 的行');
  assert.ok(!mRow.via, 'M 有真实重放提交，不得标 via（与纯托管短路区分）');
  assert.equal(mRow.docsManaged, true, 'M 的重放证据行应附 docsManaged 留痕（文档部分以文档合并为准）');
  assert.ok(mRow.replayed && mRow.replayed !== mHash, 'M 的重放提交应真实存在（replayed 与原始 hash 不同）');
  assert.ok((saved.merge?.replays || []).some((row) => row.original === xHash && row.itemId === r.id), '重放证据应含所选提交 X 的正常行');
  // 预期 4：条目 P 混合合入（记 mergedAt，无 docs-merge 全托管标记）；条目 R 正常
  const rowP = saved.items.find((it) => it.itemId === p.id);
  assert.ok(rowP.mergedAt, '混合提交代码重放成功后条目 P 应记录合并完成');
  assert.equal(rowP.mergedVia, undefined, '混合提交条目是普通合入，不得带 docs-merge 全托管标记');
  const rowR = saved.items.find((it) => it.itemId === r.id);
  assert.ok(rowR.mergedAt, '条目 R 应正常记录合并完成');
});

/** 场景：SC-03（EXPECT-01 护栏）只有代码部分冲突才算冲突——SC-02 布局上让 main 侧独立推进
 * other.js（O-M）与 M 的 O-1 真实分叉：M 的文档部分仍托管跳过，但代码部分三方核对不上照常
 * 报「隔离合并冲突」，且冲突文件清单只列代码文件、不列已托管的 AGENTS.md。单号：BUG-20261209-007。 */
test('SC-03 代码部分真实冲突照常报错不列托管文件', async function test_SC03_代码部分真实冲突照常报错不列托管文件(t) {
  // 输入：与 SC-02 相同的 P / M / DOC 布局；差异：main 侧另起一笔把 other.js 独立推进为 O-M
  //（与 M 的 O-1 真实分叉）；版本落 docsMerge 账
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let mHash, docHash, docMain, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo([['AGENTS.md', 'L0\nL1\nL2\n'], ['other.js', 'O-1\n']]);
      f_commit([
        ['AGENTS.md', 'L0\nL1-M\nL2\n'],
        ['other.js', 'O-1\nM-功能\n'],
      ], `feat: 边界守卫与技能文档同步 ${p.id}`);
      mHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docMain = f_git(['rev-parse', 'HEAD']);
      f_commit([['other.js', 'O-M\n']], 'chore: main 侧独立推进 other');
      f_git(['switch', 'dev']);
      f_commit([['lib.js', '基线\nX-功能\n']], `feat: 条目R功能提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: p.id, commits: [mHash] }, { itemId: r.id, commits: [xHash] }],
        docsMerge: { commitHash: docHash, replayedHash: docMain, replays: [{ itemId: 'docs', original: docHash, replayed: docMain }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（基线）：版本停在失败待重试——代码部分真实冲突，只有代码部分冲突才算冲突
  assert.equal(f_readVersion(f).status, 'failed', '混合提交的代码部分与 main 真实分叉时应停在失败待重试');
  // 预期 2（本单核心，未修复时红灯）：报错按真实冲突口径，已托管的 AGENTS.md 不列进冲突文件
  //（托管文件不是冲突；两处改动同时冲突时内存 Git 冲突报告只带首个冲突文件，故不强制断言
  // other.js 出现，以「不含 AGENTS.md」为准——真实 Git 下过滤后清单为 other.js，同样满足）
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(error.includes('隔离合并冲突'), `代码真实冲突应按既有口径报错（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('AGENTS.md'), `已托管的 AGENTS.md 不是冲突，不得列进冲突文件（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('缺少前置提交'), `不得误报「缺少前置提交」（实际：${error.slice(0, 240)}）`);
  // 预期 3：main 树核对——两处改动都不落盘，文档保持文档合并版本、other.js 保持 main 侧内容
  assert.equal(f_mainShow('AGENTS.md'), 'L0\nL1-DOC\nL2\n', '失败合并不得改动 main：AGENTS.md 保持文档合并版本');
  assert.equal(f_mainShow('other.js'), 'O-M\n', '代码真实冲突不得落盘：other.js 保持 main 侧内容');
  // 预期 4：条目 P 记失败原因、不标已合并
  const rowP = f_readVersion(f).items.find((it) => it.itemId === p.id);
  assert.equal(rowP.mergedAt, null, '含真实冲突提交的条目不得标为已合并');
});

/** 场景：SC-04（EXPECT-02 护栏）文档合并还没做时行为不变——版本计划没有 docsMerge 落账时，
 * 与 SC-05 同形态的文档提交照常参与三方比对、按现行口径报「隔离合并冲突」（不出现任何
 * docs-merge 托管留痕）。现有行为已正确，作为护栏不登记红灯。单号：BUG-20261209-007。 */
test('SC-04 文档合并未做时照常重放报冲突', async function test_SC04_文档合并未做时照常重放报冲突(t) {
  // 输入：与 SC-05 同布局（D1 改 AGENTS.md 的 L1、main 侧为 L1-DOC 最终版——三方不同必冲突），
  // 但版本计划不含 docsMerge 字段（文档合并尚未执行）；版本 items = P(D1) + R(X)
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let d1Hash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo([['AGENTS.md', 'L0\nL1\nL2\n']]);
      f_commit([['AGENTS.md', 'L0\nL1-D1\nL2\n']], `feat: 协作规则同步条目提交 ${p.id}`);
      d1Hash = f_git(['rev-parse', 'HEAD']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      f_git(['switch', 'main']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      f_git(['switch', 'dev']);
      f_commit([['lib.js', '基线\nX-功能\n']], `feat: 条目R功能提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      // 无 docsMerge 字段：文档合并未做，D1 照常参与三方比对
      f_patchVersion({ items: [{ itemId: p.id, commits: [d1Hash] }, { itemId: r.id, commits: [xHash] }] });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（护栏）：版本停在失败待重试，报错按现行冲突口径（含 AGENTS.md）
  assert.equal(f_readVersion(f).status, 'failed', '文档合并未做时同形态提交应照常报冲突');
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(error.includes('隔离合并冲突'), `应按现行口径报「隔离合并冲突」（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('AGENTS.md'), `现行口径应列出冲突文件 AGENTS.md（实际：${error.slice(0, 240)}）`);
  // 预期 2（护栏）：不出现任何 docs-merge 托管留痕
  const saved = f_readVersion(f);
  assert.ok(!(saved.merge?.replays || []).some((row) => row.via === 'docs-merge'), '文档合并未做时不得出现 docs-merge 合入证据');
  const rowP = saved.items.find((it) => it.itemId === p.id);
  assert.equal(rowP.mergedAt, null, 'D1 未合入，条目 P 不得标为已合并');
  assert.equal(rowP.mergedVia, undefined, '文档合并未做时不得出现 docs-merge 条目标记');
  assert.equal(f_mainShow('AGENTS.md'), 'L0\nL1-DOC\nL2\n', '失败合并不改动 main：AGENTS.md 保持 main 侧内容');
});

/** 场景：SC-05（EXPECT-03）「同行被改写」不报冲突、徽标中英文同步——复刻 af37cb36 / c3924afe
 * 现场形态：D1 对 AGENTS.md 的改动已落进 main 但同一行被文档合并的更新版改写（三方不同，
 * cherry-pick 必冲突、逐行相等探测判定不了），修复后按「文档部分以文档合并为准」托管短路；
 * 条目行徽标「文档随文档合并」带依据短号、切英文同步，「重放证据」计数不含文档托管行。
 * 单号：BUG-20261209-007。 */
test('SC-05 同行被改写不报冲突且徽标中英文同步', async function test_SC05_同行被改写不报冲突且徽标中英文同步(t) {
  // 输入：看板条目 P 与 R 均入选；Git：main 基线（AGENTS.md = L0/L1/L2）→ dev 提交 D1（P 的
  // 纯文档提交，AGENTS.md 的 L1 改为 L1-D1）→ dev 提交 DOC → main 侧真实提交文档最终版
  //（AGENTS.md = L0/L1-DOC/L2——同一行被改写成另一文字）→ dev 提交 X（R 的提交，改 lib.js）；
  // 版本落 docsMerge 账
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let d1Hash, docHash, docMain, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo([['AGENTS.md', 'L0\nL1\nL2\n']]);
      f_commit([['AGENTS.md', 'L0\nL1-D1\nL2\n']], `feat: 协作规则同步条目提交 ${p.id}`);
      d1Hash = f_git(['rev-parse', 'HEAD']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docMain = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      f_commit([['lib.js', '基线\nX-功能\n']], `feat: 条目R功能提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: p.id, commits: [d1Hash] }, { itemId: r.id, commits: [xHash] }],
        docsMerge: { commitHash: docHash, replayedHash: docMain, replays: [{ itemId: 'docs', original: docHash, replayed: docMain }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（本单核心，未修复时红灯）：D1 同行被改写的形态不再报冲突，合并走完
  assert.equal(f_readVersion(f).status, 'merged', `同行被改写的纯文档提交应托管短路、合并走完（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  const saved = f_readVersion(f);
  // 预期 2：合入证据与条目标记——D1 行 via='docs-merge'、依据 = main 侧文档提交；条目 P 记
  // mergedVia='docs-merge' 与依据短号
  const d1Row = (saved.merge?.replays || []).find((row) => row.original === d1Hash);
  assert.ok(d1Row, '合入证据应含 D1 的行');
  assert.equal(d1Row.via, 'docs-merge', 'D1 的合入证据应记 via=docs-merge');
  assert.equal(d1Row.replayed, docMain, 'D1 的合入证据依据应是 main 侧文档提交');
  const rowP = saved.items.find((it) => it.itemId === p.id);
  assert.equal(rowP.mergedVia, 'docs-merge', '条目 P 应记 mergedVia=docs-merge');
  assert.equal(rowP.mergeBasis, docMain.slice(0, 12), `条目 P 的判定依据应为 main 侧文档提交短号 ${docMain.slice(0, 12)}`);
  // 预期 3：main 上 AGENTS.md 保持文档合并版本（L1-D1 不落盘）
  assert.equal(f_mainShow('AGENTS.md'), 'L0\nL1-DOC\nL2\n', 'main 的 AGENTS.md 应保持文档合并版本（L1-D1 不落盘）');
  // 预期 4（界面）：合并步「重放证据 1 条」不含文档托管行（仅所选提交 X 的行）
  const mergePane = f.page.locator('.bld-merge-pane');
  await expect(mergePane, '合并完成说明应显示重放证据 1 条（文档托管行不计入）').toContainText('重放证据 1 条');
  // 预期 5（界面，中英文同步）：条目行徽标「文档随文档合并」+ title 含说明与依据短号；切英文同步
  await f.page.locator('[data-step="plan"]').click();
  const pBadge = f.page.locator(`[data-row-item="${p.id}"] .st`);
  await expect(pBadge, '条目 P 行应显示文档托管徽标').toHaveText('文档随文档合并');
  const zhTitle = await pBadge.getAttribute('title');
  assert.ok(String(zhTitle || '').includes('文档部分以文档合并为准'), `徽标 title 应说明文档部分以文档合并为准（实际：${zhTitle}）`);
  assert.ok(String(zhTitle || '').includes(docMain.slice(0, 12)), `徽标 title 应带依据提交短号 ${docMain.slice(0, 12)}（实际：${zhTitle}）`);
  await f.page.locator('#btnLang').click();
  await expect(pBadge, '切英文后徽标应为 Docs via docs merge').toHaveText('Docs via docs merge');
});

// 真实数据结构缩小场景的合并护栏用例（BUG-20261209-009）：BUG-20261209-006（EXPECT-05）与
// BUG-20261209-007（EXPECT-04）被豁免的「用 2.0.0 真实数据预演」验收，按真实数据的结构缩小后
// 在内存 Git 里固化为自动化用例——已发布条目的漏选提交被自动纳入（SC-01，EXPECT-01）、文档合并
// 托管的文档不参与比对且混合提交文档跳过代码照常重放（SC-02，EXPECT-02）、两个场景的数据同时
// 存在时一次挑选合并把两者都处理完、互不干扰、结果与各自单独跑一致（SC-03，EXPECT-03）。断言
// 对象是合并结果（版本计划落盘数据）与纳入/合入记录，不是内部实现。
// 环境边界：litenvi-node lite 链（内存 fs + 内存 Git），经真实页面与生产前后端驱动完整合并
// 流程；Git 历史在 setup 内真实构造（旧版本计划真实落盘，A1 的重放副本经 cherry-pick -x 真实
// 进入 main，main 侧文档最终版为真实提交——等同「文档合并带入」后的 main 树状态，docsMerge
// 落账真实写入版本计划文件），不 Mock 业务函数、不预置业务结果。用例注释格式：用例上方
// 「场景」多行注释；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
// 预期红灯：无——三条用例固定的是 2.0.0 合并修复（BUG-20261209-006 / 007）之后已有的正确
// 行为，属护栏用例，在当前 dev 上应为绿（README EXPECT-05）；写出即红说明行为已经回退，
// 按仓库规则走交回分析，不修改用例。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 更早的版本计划号：已发布条目 P 在该计划纳入过（2.0.0 之前已合并版本的同构，README V1）。
const f_OLD_PLAN_ID = 'BLD-20260901-001';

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

// 把提交号与重放证据写回当前版本记录（版本计划条目关联、docsMerge 落账与 merge 输入是合并的
// 真实输入；docsMerge 的语义与服务端落账结构一致）。
function f_patchVersion(patch) {
  const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
  liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify({ ...version, ...patch }));
}

// 把旧版本计划（V1）的记录打补丁（写 lite 卷内该计划的 version.json）。
function f_patchOtherVersion(patch) {
  const file = i_versionFile(f_OLD_PLAN_ID);
  const version = JSON.parse(liteFs.readFileSync(file, 'utf8'));
  liteFs.writeFileSync(file, JSON.stringify({ ...version, ...patch }));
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

/** 场景：SC-01（EXPECT-01）已发布条目的漏选提交被自动纳入（真实数据结构缩小版）——2.0.0 现场
 * 的结构：P 在已合并的旧版本 V1 只纳入过 A1（其重放副本在 main），dev 上还挂着 P 的漏选提交
 * A2（主题挂 P 单号、改文件 F、不在 main）；当前版本 V2 选了 X，X 与 A2 改同一文件 F，X 单独
 * 重放必冲突。跑挑选合并：A2 自动纳入并先于 X 重放，纳入记录归属「已发布条目」并带条目号 P
 * 与原版本编号 V1；X 重放成功，合并全程不报「缺少前置提交」。单号：BUG-20261209-009。 */
test('SC-01 已发布条目漏选提交缩小场景自动纳入并记原版本', async function test_SC01_已发布条目漏选提交缩小场景自动纳入并记原版本(t) {
  // 输入：看板条目 P（已纳入旧版本 V1，状态 merged）与 R（入选本版本）；Git：main 基线
  //（lib.js + other.js）→ dev 提交 A1（P 的已发布提交，lib.js 追加 A-行）→ main 上
  // cherry-pick -x A1（V1 时期的重放副本）→ main 独立推进 other.js → dev 提交 A2（P 的漏选
  // 提交，lib.js 追加 A2-行，不在 main）→ X（R 的提交，把 A2-行 改成 A2-改，与 A2 同文件故
  // 单独重放冲突）；V1 关联 P 的 A1 并种 A1 → 副本重放记录，V2 关联 R 的 X
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let a1Hash, a1Replay, a2Hash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [
      { ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }] },
      { ...i_VERSION, id: f_OLD_PLAN_ID, name: 'v0.9', status: 'merged', merge: {}, items: [{ itemId: p.id, commits: [] }] },
    ],
    setup() {
      f_initRepo([['other.js', 'O-1\n']]);
      f_commit([['lib.js', '基线\nA-行\n']], `feat: 优化决策界面布局 ${p.id}`);
      a1Hash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_git(['cherry-pick', '-x', a1Hash]); // V1 时期的重放：副本进 main，原始 A1 不在 main 历史
      a1Replay = f_git(['rev-parse', 'HEAD']);
      f_commit([['other.js', 'O-M\n']], 'chore: main 侧独立推进 other');
      f_git(['switch', 'dev']);
      f_commit([['lib.js', '基线\nA-行\nA2-行\n']], `feat: 测试采集域命令入口与配套 ${p.id}`);
      a2Hash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nA-行\nA2-改\n']], `feat: 条目R修复提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }], merge: {} });
      f_patchOtherVersion({ items: [{ itemId: p.id, commits: [a1Hash] }], merge: { replays: [{ itemId: p.id, original: a1Hash, replayed: a1Replay }] } });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：合并走完——A2 自动纳入后 X 的依赖链完整，全程不报「缺少前置提交」
  assert.equal(f_readVersion(f).status, 'merged', `A2 应自动纳入使合并走完（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  const saved = f_readVersion(f);
  assert.equal(saved.merge?.error ?? null, null, '合并成功时版本报错应为空');
  // 预期 2：纳入记录恰含 A2（无其他被依赖提交），归属「已发布条目」并带条目号 P、原版本编号 V1
  const deps = saved.merge?.depsIncluded || [];
  assert.deepEqual(deps.map((d) => d.hash), [a2Hash], `纳入记录应恰含 A2（实际：${deps.map((d) => String(d.hash || '').slice(0, 8)).join('、') || '空'}）`);
  const depA2 = deps.find((d) => d.hash === a2Hash);
  assert.ok(depA2, '纳入记录应含 A2');
  assert.equal(depA2.origin, 'released-item', 'A2 的纳入归属应标「已发布条目」（released-item）');
  assert.equal(depA2.ticket, p.id, `纳入记录应附条目号 ${p.id}`);
  assert.equal(depA2.releasedIn, f_OLD_PLAN_ID, `纳入记录应附原版本编号 ${f_OLD_PLAN_ID}`);
  assert.equal(depA2.dependedBy, xHash, 'A2 应被所选提交 X 依赖');
  // 预期 3：A2 先于 X 重放——重放证据含 A2（dep 行）与 X（R 的行），A1 已在 main 幂等不重放
  const replayRows = saved.merge?.replays || [];
  assert.ok(replayRows.some((row) => row.original === a2Hash && row.itemId === 'dep'), '重放证据应含自动纳入的 A2（dep 行）');
  assert.ok(replayRows.some((row) => row.original === xHash && row.itemId === r.id), '重放证据应含所选提交 X（R 的行）');
  assert.ok(!replayRows.some((row) => row.original === a1Hash), '已在 main 的 A1 幂等不重放，不得出现在重放证据里');
  // 预期 4：main 树独立核对——F（lib.js）落 A2 与 X 的叠加变更，main 侧独立改动保留
  assert.equal(f_mainShow('lib.js'), '基线\nA-行\nA2-改\n', 'main 应在 A-行 之上依次落 A2 与 X 的变更');
  assert.equal(f_mainShow('other.js'), 'O-M\n', 'main 侧独立推进的 other.js 保留');
  // 预期 5：条目 R 记录合并完成
  const rowR = saved.items.find((it) => it.itemId === r.id);
  assert.ok(rowR.mergedAt, 'X 重放成功后条目 R 应记录合并完成');
});

/** 场景：SC-02（EXPECT-02）文档合并托管的文档不参与比对（真实数据结构缩小版）——2.0.0 现场
 * 的结构：dev 上文档提交 D 改文档 G，版本计划已完成文档合并（docsMerge 落账），main 上有 D 的
 * 重放副本（文档最终版）；dev 上混合提交 A 修改 G（同行被文档合并改写为另一文字，与 main 三方
 * 不同）同时修改代码文件 C；V2 选了 A。A 重放成功：G 保持文档合并带入的版本、C 是 A 的版本，
 * 合入证据里有一条标明「文档部分以文档合并为准」（docsManaged），不报冲突。单号：BUG-20261209-009。 */
test('SC-02 文档托管的混合提交缩小场景文档跳过代码重放', async function test_SC02_文档托管的混合提交缩小场景文档跳过代码重放(t) {
  // 输入：看板条目 P 入选本版本；Git：main 基线（AGENTS.md = L0/L1/L2、lib.js、code.js = C-1）→
  // dev 提交 A（P 的混合提交：AGENTS.md 的 L1 改为 L1-M——与 main 文档最终版三方不同 + code.js
  // 追加 A-功能）→ dev 提交 D（docs: 发布文档，AGENTS.md 的 L1-M 改写为 L1-DOC）→ main 侧真实
  // 提交文档最终版（L0/L1-DOC/L2，等同文档合并带入后的 main 树，即 D 的重放副本）；版本落
  // docsMerge 账（commitHash=D、replayedHash=main 侧提交），V2 关联 P 的 A
  const p = i_item(1, { status: 'done' });
  let aHash, docHash, docMain;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }] }],
    setup() {
      f_initRepo([['AGENTS.md', 'L0\nL1\nL2\n'], ['code.js', 'C-1\n']]);
      f_commit([
        ['AGENTS.md', 'L0\nL1-M\nL2\n'],
        ['code.js', 'C-1\nA-功能\n'],
      ], `feat: 边界守卫与技能文档同步 ${p.id}`);
      aHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docMain = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      f_patchVersion({
        items: [{ itemId: p.id, commits: [aHash] }],
        docsMerge: { commitHash: docHash, replayedHash: docMain, replays: [{ itemId: 'docs', original: docHash, replayed: docMain }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：不报冲突、合并走完——A 的文档部分被托管跳过、代码部分照常重放
  assert.equal(f_readVersion(f).status, 'merged', `混合提交 A 应文档跳过、代码重放成功（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  const saved = f_readVersion(f);
  assert.equal(saved.merge?.error ?? null, null, '合并成功时版本报错应为空');
  // 预期 2：main 树独立核对——G（AGENTS.md）保持文档合并带入的版本（无 L1-M），C（code.js）是 A 的版本
  assert.equal(f_mainShow('AGENTS.md'), 'L0\nL1-DOC\nL2\n', 'main 的 AGENTS.md 应保持文档合并带入的版本（文档部分以文档合并为准）');
  assert.equal(f_mainShow('code.js'), 'C-1\nA-功能\n', '代码文件照常重放：code.js 应是 A 的版本');
  // 预期 3：合入证据含 A 的行，标明「文档部分以文档合并为准」（docsManaged 留痕）且有真实重放提交
  const aRow = (saved.merge?.replays || []).find((row) => row.original === aHash);
  assert.ok(aRow, '合入证据应含 A 的行');
  assert.equal(aRow.docsManaged, true, 'A 的合入证据应标 docsManaged（文档部分以文档合并为准）');
  assert.ok(!aRow.via, 'A 有真实重放提交（代码部分重放），不得标 via 的全托管短路');
  assert.ok(aRow.replayed && aRow.replayed !== aHash, 'A 的重放提交应真实存在（replayed 与原始 hash 不同）');
  // 预期 4：条目 P 记录合并完成；混合提交是普通合入，不得带 docs-merge 全托管标记
  const rowP = saved.items.find((it) => it.itemId === p.id);
  assert.ok(rowP.mergedAt, 'A 重放成功后条目 P 应记录合并完成');
  assert.equal(rowP.mergedVia, undefined, '混合提交条目是普通合入，不得带 docs-merge 全托管标记');
});

/** 场景：SC-03（EXPECT-03）两个场景叠加时结果不变（真实数据结构缩小版）——SC-01 与 SC-02 的
 * 数据同时存在（已发布条目 P1 的漏选提交 A2 + 文档合并托管的混合提交 A），V2 同时选了 X 与 A：
 * 一次挑选合并把两者都处理完，互不干扰，纳入记录、合入证据与 main 树结果与各自单独跑（SC-01 /
 * SC-02）一致。单号：BUG-20261209-009。 */
test('SC-03 两场景叠加一次合并互不干扰', async function test_SC03_两场景叠加一次合并互不干扰(t) {
  // 输入：看板条目 P1（纳入旧版本 V1，状态 merged）、P2 与 R（均入选本版本）；Git：main 基线
  //（AGENTS.md = L0/L1/L2、lib.js、other.js = O-1、code.js = C-1）→ dev 提交 A1（P1 的已发布
  // 提交，lib.js 追加 A-行）→ main cherry-pick -x A1（V1 重放副本）→ main 独立推进 other.js →
  // main 提交文档最终版（AGENTS.md = L0/L1-DOC/L2）→ dev 提交 A2（P1 的漏选提交，lib.js 追加
  // A2-行）→ dev 提交 A（P2 的混合提交：AGENTS.md 的 L1 改为 L1-M + code.js 追加 A-功能）→
  // dev 提交 D（AGENTS.md 的 L1-M 改写为 L1-DOC）→ dev 提交 X（R 的提交，把 A2-行 改成 A2-改）；
  // V1 关联 P1 的 A1 并种重放记录，V2 关联 R 的 X 与 P2 的 A，并落 docsMerge 账
  const p1 = i_item(1, { status: 'done' });
  const p2 = i_item(2, { status: 'done' });
  const r = i_item(3, { status: 'done' });
  let a1Hash, a1Replay, a2Hash, aHash, docHash, docMain, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p1, p2, r] }),
    versions: [
      { ...i_VERSION, merge: {}, items: [{ itemId: r.id, commits: [] }, { itemId: p2.id, commits: [] }] },
      { ...i_VERSION, id: f_OLD_PLAN_ID, name: 'v0.9', status: 'merged', merge: {}, items: [{ itemId: p1.id, commits: [] }] },
    ],
    setup() {
      f_initRepo([['AGENTS.md', 'L0\nL1\nL2\n'], ['other.js', 'O-1\n'], ['code.js', 'C-1\n']]);
      f_commit([['lib.js', '基线\nA-行\n']], `feat: 优化决策界面布局 ${p1.id}`);
      a1Hash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_git(['cherry-pick', '-x', a1Hash]); // V1 时期的重放：副本进 main，原始 A1 不在 main 历史
      a1Replay = f_git(['rev-parse', 'HEAD']);
      f_commit([['other.js', 'O-M\n']], 'chore: main 侧独立推进 other');
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docMain = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      f_commit([['lib.js', '基线\nA-行\nA2-行\n']], `feat: 测试采集域命令入口与配套 ${p1.id}`);
      a2Hash = f_git(['rev-parse', 'HEAD']);
      f_commit([
        ['AGENTS.md', 'L0\nL1-M\nL2\n'],
        ['code.js', 'C-1\nA-功能\n'],
      ], `feat: 边界守卫与技能文档同步 ${p2.id}`);
      aHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nA-行\nA2-改\n']], `feat: 条目R修复提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: r.id, commits: [xHash] }, { itemId: p2.id, commits: [aHash] }],
        docsMerge: { commitHash: docHash, replayedHash: docMain, replays: [{ itemId: 'docs', original: docHash, replayed: docMain }] },
      });
      f_patchOtherVersion({ items: [{ itemId: p1.id, commits: [a1Hash] }], merge: { replays: [{ itemId: p1.id, original: a1Hash, replayed: a1Replay }] } });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1：一次合并走完，全程不报「缺少前置提交」、不报文档冲突（与各自单独跑的终态一致）
  assert.equal(f_readVersion(f).status, 'merged', `两场景叠加应一次合并走完（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  const saved = f_readVersion(f);
  assert.equal(saved.merge?.error ?? null, null, '合并成功时版本报错应为空');
  // 预期 2：纳入记录与 SC-01 单独跑一致——恰含 A2，归属「已发布条目」带 P1 与 V1，被 X 依赖；
  // 文档托管的混合提交 A 不产生纳入记录
  const deps = saved.merge?.depsIncluded || [];
  assert.deepEqual(deps.map((d) => d.hash), [a2Hash], `纳入记录应恰含 A2（实际：${deps.map((d) => String(d.hash || '').slice(0, 8)).join('、') || '空'}）`);
  const depA2 = deps.find((d) => d.hash === a2Hash);
  assert.equal(depA2?.origin, 'released-item', 'A2 的纳入归属应标「已发布条目」（released-item）');
  assert.equal(depA2?.ticket, p1.id, `纳入记录应附条目号 ${p1.id}`);
  assert.equal(depA2?.releasedIn, f_OLD_PLAN_ID, `纳入记录应附原版本编号 ${f_OLD_PLAN_ID}`);
  assert.equal(depA2?.dependedBy, xHash, 'A2 应被所选提交 X 依赖');
  // 预期 3：重放证据三行齐备且互不干扰——A2（dep 行）、X（R 的行）、A（P2 的行，docsManaged
  // 留痕且有真实重放提交）；A1 已在 main 幂等不重放
  const replayRows = saved.merge?.replays || [];
  assert.ok(replayRows.some((row) => row.original === a2Hash && row.itemId === 'dep'), '重放证据应含自动纳入的 A2（dep 行）');
  assert.ok(replayRows.some((row) => row.original === xHash && row.itemId === r.id), '重放证据应含所选提交 X（R 的行）');
  const aRow = replayRows.find((row) => row.original === aHash);
  assert.ok(aRow, '重放证据应含所选提交 A（P2 的行）');
  assert.equal(aRow.docsManaged, true, 'A 的合入证据应标 docsManaged（文档部分以文档合并为准）');
  assert.ok(aRow.replayed && aRow.replayed !== aHash, 'A 的重放提交应真实存在');
  assert.ok(!replayRows.some((row) => row.original === a1Hash), '已在 main 的 A1 幂等不重放，不得出现在重放证据里');
  // 预期 4：main 树独立核对——四个文件同时落盘且互不覆盖（lib.js = SC-01 结果，AGENTS.md 与
  // code.js = SC-02 结果，other.js 保持 main 侧内容）
  assert.equal(f_mainShow('lib.js'), '基线\nA-行\nA2-改\n', 'lib.js 应与 SC-01 单独跑一致（A2 与 X 的叠加变更）');
  assert.equal(f_mainShow('AGENTS.md'), 'L0\nL1-DOC\nL2\n', 'AGENTS.md 应与 SC-02 单独跑一致（保持文档合并版本）');
  assert.equal(f_mainShow('code.js'), 'C-1\nA-功能\n', 'code.js 应与 SC-02 单独跑一致（A 的版本）');
  assert.equal(f_mainShow('other.js'), 'O-M\n', 'main 侧独立推进的 other.js 保留');
  // 预期 5：条目 R 与 P2 都记录合并完成（P2 混合合入不带 docs-merge 全托管标记）
  const rowR = saved.items.find((it) => it.itemId === r.id);
  const rowP2 = saved.items.find((it) => it.itemId === p2.id);
  assert.ok(rowR.mergedAt, 'X 重放成功后条目 R 应记录合并完成');
  assert.ok(rowP2.mergedAt, 'A 重放成功后条目 P2 应记录合并完成');
  assert.equal(rowP2.mergedVia, undefined, '混合提交条目是普通合入，不得带 docs-merge 全托管标记');
});

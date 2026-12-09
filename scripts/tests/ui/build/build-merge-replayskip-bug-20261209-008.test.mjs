// 定向重放跳过范围的用例（BUG-20261209-008）：定向重放（f_replaySkippingDocs）原判定「扩展名
// 是 .md 就跳过」，把技能文档等不是条目文档的 Markdown 也丢下——main 上缺文件，后续提交改这些
// 文件报冲突（预演 2.0.0 停在 f7611d0c）。修复后定向重放只跳过两类文件：条目目录内的文件（不论
// 扩展名）与文档合并托管的文件；其他 .md 按普通文件重放进 main（SC-01 主现场、SC-02 跳过范围
// 边界，EXPECT-01）。根目录发布文档不引入新特殊处理（EXPECT-02）：已托管的照旧跳过（由 SC-01 /
// SC-02 的 AGENTS.md 断言覆盖），未被托管的参与三方核对——核对得上就重放进 main（SC-03）、核对
// 不上报真实冲突（SC-04 护栏）。无主提交的定向重放进入条件同步收紧（EXPECT-03）：冲突文件里有
// 非条目 .md 时不再进入定向重放静默跳过，按真实冲突报错（SC-05）。EXPECT-04 的自动化等价场景
//（真实结构缩小版：文档合并带入 G、A 新建 F 改 G、B 改 F，断言 A 重放后 main 有 F、B 正常重放）
// 为 SC-06。
// 环境边界：litenvi-node lite 链（内存 fs + 内存 Git），经真实页面与生产前后端驱动完整合并流程；
// Git 历史在 setup 内真实构造（main 侧内容分叉让所选提交真实冲突），不 Mock 业务函数、不预置
// 业务结果。用例注释格式：用例上方「场景」多行注释；语句中「输入」标记输入；断言按「预期 1/2/…」
// 逐条注释。
// 预期红灯：修复完成前 SC-01、SC-02、SC-03、SC-05、SC-06 红灯——当前实现把定向重放提交里的非
// 条目 .md 一律跳过（SC-01 / SC-06 的 F 缺失致后续提交冲突停 failed、SC-02 的 SKILL.md 缺失、
// SC-03 的 AGENTS.md 改动丢失致 X 冲突停 failed、SC-05 的 SKILL.md 改动静默丢失合并走完）；
// SC-04 为护栏（现有行为已正确），不作为红灯登记。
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

// 把提交号与重放证据写回当前版本记录（版本计划条目关联、docsMerge 落账与 merge.replays 是
// 合并的真实输入；docsMerge 的语义与服务端 i_recordDocsMerge 落账结构一致）。
function f_patchVersion(patch) {
  const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
  liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify({ ...version, ...patch }));
}

// 在 main 侧独立推进文件（制造与 dev 所选提交的真实内容分叉，冲突由内容差异真实产生）。
function f_advanceMain(files) {
  f_git(['switch', 'main']);
  f_commit(files, 'chore: main 侧独立推进');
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

/** 场景：SC-01（EXPECT-01）定向重放不再丢技能文档且后续提交正常重放——复刻 2.0.0 预演
 * af9e3d59 → f7611d0c 主现场：混合提交 M（改托管文档 AGENTS.md 制造三方冲突 + 新建非条目
 * .md 的 skills/litenvi-refine/SKILL.md）冲突走定向重放时，SKILL.md 不是条目文档也不是托管
 * 文件，应按普通文件重放进 main；后续提交 B 修改该文件能正常重放（未修复时 M 重放把 SKILL.md
 * 丢下，B 报「隔离合并冲突（冲突文件：skills/litenvi-refine/SKILL.md）」版本失败）。单号：
 * BUG-20261209-008。 */
test('SC-01 定向重放不再丢技能文档且后续提交正常重放', async function test_SC01_定向重放不再丢技能文档且后续提交正常重放(t) {
  // 输入：看板条目 P 与 R 均入选本版本；Git：main 基线（AGENTS.md = L0/L1/L2、lib.js = 基线）→
  // dev 提交 M（AGENTS.md 的 L1 改为 L1-M + 新建 skills/litenvi-refine/SKILL.md = S-1）→ dev
  // 提交 DOC（AGENTS.md 改 L1-DOC）→ main 侧真实提交文档最终版（L0/L1-DOC/L2，等同文档合并
  // 带入后的 main 树）→ dev 提交 B（SKILL.md 追加 S-2 行）→ dev 提交 X（R 的提交，改 lib.js）；
  // 版本落 docsMerge 账（托管集合 = AGENTS.md），items = P(M, B) + R(X)
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let mHash, bHash, docHash, docMain, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo([['AGENTS.md', 'L0\nL1\nL2\n']]);
      f_commit([
        ['AGENTS.md', 'L0\nL1-M\nL2\n'],
        ['skills/litenvi-refine/SKILL.md', 'S-1\n'],
      ], `feat: 技能文档与协作规则同步 ${p.id}`);
      mHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docMain = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      f_commit([['skills/litenvi-refine/SKILL.md', 'S-1\nS-2\n']], `docs: 技能文档补充说明 ${p.id}`);
      bHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nX-功能\n']], `feat: 条目R功能提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: p.id, commits: [mHash, bHash] }, { itemId: r.id, commits: [xHash] }],
        docsMerge: { commitHash: docHash, replayedHash: docMain, replays: [{ itemId: 'docs', original: docHash, replayed: docMain }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（本单核心，未修复时红灯）：合并走完——M 定向重放保留 SKILL.md，B 能正常重放
  //（未修复时 B 报「隔离合并冲突（冲突文件：skills/litenvi-refine/SKILL.md）」停 failed）
  assert.equal(f_readVersion(f).status, 'merged', `合并应走完不再停在后续提交（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  const saved = f_readVersion(f);
  // 预期 2：main 上有 skills/litenvi-refine/SKILL.md，内容为 M 建 + B 改的叠加（非条目 .md 照常进 main）
  assert.equal(f_mainShow('skills/litenvi-refine/SKILL.md'), 'S-1\nS-2\n', 'main 应有新建的非条目技能文档（M 建 + B 改的叠加内容）');
  // 预期 3：托管文件保持文档合并版本（AGENTS.md 不被 M 的 L1-M 改写）
  assert.equal(f_mainShow('AGENTS.md'), 'L0\nL1-DOC\nL2\n', '托管的 AGENTS.md 应保持文档合并版本');
  // 预期 4：M 的重放证据行有真实重放提交且附 docsManaged 留痕（混合提交，非纯托管短路）
  const mRow = (saved.merge?.replays || []).find((row) => row.original === mHash);
  assert.ok(mRow, '重放证据应含混合提交 M 的行');
  assert.ok(!mRow.via, 'M 有真实重放提交，不得标 via（与纯托管短路区分）');
  assert.equal(mRow.docsManaged, true, 'M 的重放证据行应附 docsManaged 留痕（托管部分以文档合并为准）');
  assert.ok(mRow.replayed && mRow.replayed !== mHash, 'M 的重放提交应真实存在');
  // 预期 5：B 与 X 均有重放证据（后续提交不再被缺文件挡住）
  assert.ok((saved.merge?.replays || []).some((row) => row.original === bHash), '后续提交 B 应有重放证据');
  assert.ok((saved.merge?.replays || []).some((row) => row.original === xHash && row.itemId === r.id), '所选提交 X 应有重放证据');
  // 预期 6：main 上 lib.js 落 X 的改动
  assert.equal(f_mainShow('lib.js'), '基线\nX-功能\n', '代码文件照常重放：lib.js 应落 X 的改动');
});

/** 场景：SC-02（EXPECT-01）跳过范围恰为条目文档与托管文件——同一混合提交 M 同时含托管文件
 * （AGENTS.md）、条目目录内非 .md 文件（已删除条目的 coverage.json）、非条目 .md（skills/x/
 * SKILL.md）时，前两类仍跳过（不进 main），非条目 .md 按普通文件重放进 main（未修复时三类全
 * 跳过，M 记「已包含 via=docs-merge」，main 上没有 skills/x/SKILL.md）。单号：BUG-20261209-008。 */
test('SC-02 跳过范围恰为条目文档与托管文件', async function test_SC02_跳过范围恰为条目文档与托管文件(t) {
  // 输入：看板条目 P 与 R 均入选；Git：main 基线（AGENTS.md = L0/L1/L2、lib.js = 基线）→ dev
  // 提交 M（AGENTS.md 的 L1 改为 L1-M + 新建 agent-team-board/data/requirements/<已删除条目>/
  // coverage.json + 新建 skills/x/SKILL.md = S-1）→ dev 提交 DOC → main 侧真实提交文档最终版
  // → dev 提交 X（R 的提交，改 lib.js）；版本落 docsMerge 账（托管集合 = AGENTS.md）
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let mHash, docHash, docMain, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo([['AGENTS.md', 'L0\nL1\nL2\n']]);
      f_commit([
        ['AGENTS.md', 'L0\nL1-M\nL2\n'],
        [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/coverage.json`, '{"cases":11}\n'],
        ['skills/x/SKILL.md', 'S-1\n'],
      ], `feat: 过程证据与技能文档同步 ${p.id}`);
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
  // 预期 1：合并走完（M 定向重放保留代码与非条目 .md 部分）
  assert.equal(f_readVersion(f).status, 'merged', `合并应走完（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  const saved = f_readVersion(f);
  // 预期 2（本单核心，未修复时红灯）：main 上有 skills/x/SKILL.md——非条目 .md 按普通文件重放
  assert.equal(f_mainShow('skills/x/SKILL.md'), 'S-1\n', 'main 应有非条目 .md 文件（不得被「.md 一律跳过」丢下）');
  // 预期 3：条目目录内文件不论扩展名仍不落地（coverage.json 不得进 main）
  assert.equal(f_mainShow(`agent-team-board/data/requirements/${DELETED_ITEM_ID}/coverage.json`), null, '条目目录内文件仍应跳过，不得落进 main');
  // 预期 4：托管文件保持文档合并版本
  assert.equal(f_mainShow('AGENTS.md'), 'L0\nL1-DOC\nL2\n', '托管的 AGENTS.md 应保持文档合并版本');
  // 预期 5（未修复时红灯）：M 是混合提交定向重放成功（有真实重放提交 + docsManaged 留痕），
  // 不是「全部跳过」的空留痕（未修复时 M 记 via=docs-merge、无重放提交）
  const mRow = (saved.merge?.replays || []).find((row) => row.original === mHash);
  assert.ok(mRow, '重放证据应含混合提交 M 的行');
  assert.ok(!mRow.via, 'M 有真实重放提交，不得标 via=docs-merge（与纯托管短路区分）');
  assert.equal(mRow.docsManaged, true, 'M 的重放证据行应附 docsManaged 留痕');
  assert.ok(mRow.replayed && mRow.replayed !== mHash, 'M 的重放提交应真实存在');
  // 预期 6：main 上 lib.js 落 X 的改动
  assert.equal(f_mainShow('lib.js'), '基线\nX-功能\n', '代码文件照常重放：lib.js 应落 X 的改动');
});

/** 场景：SC-03（EXPECT-02）未被托管的根目录发布文档参与核对进 main——文档合并未做（无
 * docsMerge 账）时 AGENTS.md 未托管，无主混合提交 D（条目文档 doc.md 制造冲突 + AGENTS.md
 * 改动 + code.js）定向重放时 AGENTS.md 应参与三方核对：main 未动该文件（核对得上）就重放
 * 进 main，后续提交 X（依赖 D 的 AGENTS.md 改动）不再因 main 缺这段改动而冲突（未修复时 D
 * 的 AGENTS.md 改动被「.md 一律跳过」静默丢下，X 报「隔离合并冲突（冲突文件：AGENTS.md）」
 * 版本失败）。单号：BUG-20261209-008。 */
test('SC-03 未托管根目录发布文档参与核对进main', async function test_SC03_未托管根目录发布文档参与核对进main(t) {
  // 输入：看板仅入选条目 R；Git：main 基线（AGENTS.md = G-1、lib.js = 基线、已删除条目目录
  // doc.md = W-1）→ dev 提交 E（纯条目文档，doc.md → W-1.5）→ dev 提交 D（已删除条目混合：
  // doc.md → W-2 + AGENTS.md → G-2 + code.js 新建 = C-1）→ dev 提交 X（AGENTS.md → G-3，
  // 依赖 D 的改动）；版本计划不含 docsMerge 字段（文档合并未做，AGENTS.md 未托管）
  const r = i_item(1, { status: 'done' });
  let eHash, dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [r] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo([
      ['AGENTS.md', 'G-1\n'],
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/doc.md`, 'W-1\n'],
    ]);
    f_commit([[`agent-team-board/data/requirements/${DELETED_ITEM_ID}/doc.md`, 'W-1.5\n']], `doc: 归档条目文档 ${DELETED_ITEM_ID}`);
    eHash = f_git(['rev-parse', 'HEAD']);
    f_commit([
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/doc.md`, 'W-2\n'],
      ['AGENTS.md', 'G-2\n'],
      ['code.js', 'C-1\n'],
    ], `feat: 归档条目文档与说明修复 ${DELETED_ITEM_ID}`);
    dHash = f_git(['rev-parse', 'HEAD']);
    f_commit([['AGENTS.md', 'G-3\n']], `feat: 说明文档更新 ${r.id}`);
    xHash = f_git(['rev-parse', 'HEAD']);
    f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }] });
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（本单核心，未修复时红灯）：合并走完——D 定向重放把核对得上的 AGENTS.md 改动带进
  // main，X 随后正常重放（未修复时 X 报「隔离合并冲突（冲突文件：AGENTS.md）」停 failed）
  assert.equal(f_readVersion(f).status, 'merged', `未托管的根目录发布文档核对得上应重放进 main（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  const saved = f_readVersion(f);
  // 预期 2：main 上 AGENTS.md 为 D 与 X 的叠加内容（G-2 + G-3）
  assert.equal(f_mainShow('AGENTS.md'), 'G-3\n', 'main 的 AGENTS.md 应含 D 与 X 的叠加改动（未修复时丢 G-2 则 X 报冲突）');
  // 预期 3：条目文档不落地——已删除条目的 doc.md 保持 main 原值
  assert.equal(f_mainShow(`agent-team-board/data/requirements/${DELETED_ITEM_ID}/doc.md`), 'W-1\n', '条目文档部分不得落进 main，应保持 main 原值');
  // 预期 4：纳入留账恰含混合提交 D 一条（E 是纯条目文档不纳入）
  const deps = (saved.merge?.depsIncluded || []).map((d) => d.hash);
  assert.deepEqual(deps, [dHash], `纳入留账应恰含无主混合提交 D（实际：${deps.map((h) => h.slice(0, 8)).join('、') || '空'}）`);
  // 预期 5：重放证据含 D（dep 行）与 X，不含 E
  const replayOriginals = (saved.merge?.replays || []).map((row) => row.original);
  assert.deepEqual(replayOriginals, [dHash, xHash], `重放证据应恰含 D 与 X（实际：${replayOriginals.map((h) => h.slice(0, 8)).join('、')}）`);
  // 预期 6：main 上 code.js 落 D 的改动（代码部分照常重放）
  assert.equal(f_mainShow('code.js'), 'C-1\n', '代码部分照常重放：code.js 应落 D 的改动');
  // 预期 7：条目 R 记录合并完成、版本报错为空
  const rowR = saved.items.find((it) => it.itemId === r.id);
  assert.ok(rowR.mergedAt, '合并走完后条目应记录合并完成');
  assert.equal(saved.merge?.error ?? null, null, '合并成功时版本报错应为空');
});

/** 场景：SC-04（EXPECT-02 护栏）未托管根目录发布文档核对不上报真实冲突——SC-03 布局上让
 * main 侧独立推进 AGENTS.md（G-M，与 D 的 G-2 真实分叉）并把 code.js 推进为与 D 相同内容
 *（定向重放无代码可应用）：D 的 AGENTS.md 部分核对不上时不得静默跳过后记成功，按既有真实
 * 冲突口径报错、main 树保持 main 侧内容。修复前后行为一致（空留痕落回真实冲突 / 不进入定向
 * 重放落回真实冲突），作为护栏不登记红灯。单号：BUG-20261209-008。 */
test('SC-04 未托管根目录发布文档核对不上报真实冲突', async function test_SC04_未托管根目录发布文档核对不上报真实冲突(t) {
  // 输入：看板仅入选条目 R；Git：main 基线（AGENTS.md = G-1、已删除条目目录 doc.md = W-1）→
  // main 侧一笔推进 AGENTS.md → G-M（与 D 的 G-2 真实分叉）并新建 code.js = C-2（与 D 将写入
  // 的内容相同，D 重放时代码部分 target === change 无可应用改动）→ dev 提交 E（纯条目文档，
  // doc.md → W-1.5）→ dev 提交 D（doc.md → W-2 + AGENTS.md → G-2 + code.js 新建 = C-2）→
  // dev 提交 X（AGENTS.md → G-3，依赖 D）；版本计划不含 docsMerge 字段
  const r = i_item(1, { status: 'done' });
  let dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [r] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo([
      ['AGENTS.md', 'G-1\n'],
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/doc.md`, 'W-1\n'],
    ]);
    f_advanceMain([['AGENTS.md', 'G-M\n'], ['code.js', 'C-2\n']]);
    f_commit([[`agent-team-board/data/requirements/${DELETED_ITEM_ID}/doc.md`, 'W-1.5\n']], `doc: 归档条目文档 ${DELETED_ITEM_ID}`);
    f_commit([
      [`agent-team-board/data/requirements/${DELETED_ITEM_ID}/doc.md`, 'W-2\n'],
      ['AGENTS.md', 'G-2\n'],
      ['code.js', 'C-2\n'],
    ], `feat: 归档条目文档与说明修复 ${DELETED_ITEM_ID}`);
    dHash = f_git(['rev-parse', 'HEAD']);
    f_commit([['AGENTS.md', 'G-3\n']], `feat: 说明文档更新 ${r.id}`);
    xHash = f_git(['rev-parse', 'HEAD']);
    f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }] });
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（护栏）：版本停在失败待重试——AGENTS.md 与 main 真实分叉，不得静默跳过后记成功
  assert.equal(f_readVersion(f).status, 'failed', '根目录发布文档核对不上时应停在失败待重试');
  // 预期 2（护栏）：报错按真实冲突口径，不误报「缺少前置提交」
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(error.includes('隔离合并冲突'), `核对不上应按真实冲突口径报错（实际：${error.slice(0, 240)}）`);
  assert.ok(!error.includes('缺少前置提交'), `不得误报「缺少前置提交」（实际：${error.slice(0, 240)}）`);
  // 预期 3：main 树保持 main 侧内容——D 的改动全部不落盘（AGENTS.md 核对不上、条目文档不落地、code.js 已含）
  assert.equal(f_mainShow('AGENTS.md'), 'G-M\n', 'main 的 AGENTS.md 应保持 main 侧独立推进的内容');
  assert.equal(f_mainShow(`agent-team-board/data/requirements/${DELETED_ITEM_ID}/doc.md`), 'W-1\n', '条目文档不得落进 main');
  assert.equal(f_mainShow('code.js'), 'C-2\n', 'code.js 保持 main 已含的内容');
  // 预期 4：条目 R 不记已合并；纳入留账保留 D 一条（失败照常留账）
  const saved = f_readVersion(f);
  const rowR = saved.items.find((it) => it.itemId === r.id);
  assert.equal(rowR.mergedAt, null, '合并失败时条目不得标为已合并');
  const deps = (saved.merge?.depsIncluded || []).map((d) => d.hash);
  assert.deepEqual(deps, [dHash], `纳入留账应保留失败提交 D（实际：${deps.map((h) => h.slice(0, 8)).join('、') || '空'}）`);
});

/** 场景：SC-05（EXPECT-03）无主提交的非条目 .md 冲突按真实冲突处理——无主混合提交 D（已删除
 * 条目）的冲突文件含 skills/x/SKILL.md（非条目 .md、非托管，与 main 三方核对不上）时，不再因
 * 「冲突都是 .md」进入定向重放跳过文档继续重放（未修复时 D 的 SKILL.md 改动被静默丢下、code.js
 * 应用记成功，X 随后干净重放，合并走完而改动丢失）；修复后按真实冲突报错、提交记失败、改动不
 * 落盘。单号：BUG-20261209-008。 */
test('SC-05 无主提交非条目md冲突按真实冲突处理', async function test_SC05_无主提交非条目md冲突按真实冲突处理(t) {
  // 输入：看板仅入选条目 R；Git：main 基线（code.js = C-1、skills/x/SKILL.md = S-1）→ main 侧
  // 独立推进 skills/x/SKILL.md → S-M（与 D 的 S-2 三方分叉）→ dev 提交 D（已删除条目混合：
  // SKILL.md → S-2 + code.js → C-2，code.js 与 main 三方核对得上会被 cherry-pick 干净应用）→
  // dev 提交 X（code.js → C-3，依赖 D 的改动）；版本计划不含 docsMerge 字段
  const r = i_item(1, { status: 'done' });
  let dHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [r] }), versions: [{ ...i_VERSION, merge: {}, items: [] }], setup() {
    f_initRepo([
      ['skills/x/SKILL.md', 'S-1\n'],
      ['code.js', 'C-1\n'],
    ]);
    f_advanceMain([['skills/x/SKILL.md', 'S-M\n']]);
    f_commit([
      ['skills/x/SKILL.md', 'S-2\n'],
      ['code.js', 'C-2\n'],
    ], `feat: 技能文档与代码修复 ${DELETED_ITEM_ID}`);
    dHash = f_git(['rev-parse', 'HEAD']);
    f_commit([['code.js', 'C-3\n']], `feat: 依赖技能文档的代码改动 ${r.id}`);
    xHash = f_git(['rev-parse', 'HEAD']);
    f_patchVersion({ items: [{ itemId: r.id, commits: [xHash] }] });
  } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（本单核心，未修复时红灯）：版本停在失败待重试——非条目 .md 冲突按真实冲突处理，
  // 不得静默跳过后记成功继续重放
  assert.equal(f_readVersion(f).status, 'failed', `非条目 .md 冲突应按真实冲突处理（实际：合并状态 ${f_readVersion(f).status}，报错：${String(f_readVersion(f).merge?.error || '').slice(0, 200)}）`);
  // 预期 2（本单核心，未修复时红灯）：报错含「隔离合并冲突」与冲突文件 skills/x/SKILL.md
  const error = String(f_readVersion(f).merge?.error || '');
  assert.ok(error.includes('隔离合并冲突'), `应按真实冲突口径报错（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('skills/x/SKILL.md'), `报错应列出冲突文件 skills/x/SKILL.md（实际：${error.slice(0, 240)}）`);
  // 预期 3：main 上 skills/x/SKILL.md 保持 main 侧内容（D 的 S-2 不落盘）
  assert.equal(f_mainShow('skills/x/SKILL.md'), 'S-M\n', 'main 的 SKILL.md 应保持 main 侧内容，D 的改动不得静默落盘');
  // 预期 4（未修复时红灯）：D 与 X 的代码改动都不落盘（未修复时 D 的 code.js 应用、X 随后重放至 C-3）
  assert.equal(f_mainShow('code.js'), 'C-1\n', '失败合并不得落盘：code.js 保持 main 原值');
  // 预期 5：条目 R 不记已合并
  const saved = f_readVersion(f);
  const rowR = saved.items.find((it) => it.itemId === r.id);
  assert.equal(rowR.mergedAt, null, '合并失败时条目不得标为已合并');
  // 预期 6：重放证据不含 D 的成功行（未修复时 D 会记成功行）
  assert.ok(!(saved.merge?.replays || []).some((row) => row.original === dHash && !row.error), '无主提交 D 不得记成功重放');
});

/** 场景：SC-06（EXPECT-04）实际 2.0.0 形态缩小场景——文档合并提交把文档 G（skills/
 * agent-team-board/SKILL.md）带进 main；提交 A 新建非条目文档 F（skills/litenvi-refine/
 * SKILL.md）并修改 G；A 之后的提交 B 修改 F；版本计划选 A 与 B 且已完成文档合并。断言 A 重放
 * 后 main 上有 F、B 能正常重放（合并走完不停在 B，等价「预演不再停在 f7611d0c」；未修复时 A
 * 的 F 被丢下、B 报冲突版本失败）。单号：BUG-20261209-008。 */
test('SC-06 实际2.0.0形态新建技能文档进main且后续提交可重放', async function test_SC06_实际2_0_0形态新建技能文档进main且后续提交可重放(t) {
  // 输入：看板条目 P 与 R 均入选；Git：main 基线（skills/agent-team-board/SKILL.md = G-0、
  // lib.js = 基线）→ dev 提交 A（新建 skills/litenvi-refine/SKILL.md = F-1 + 修改
  // skills/agent-team-board/SKILL.md → G-A）→ dev 提交 DOC（技能文档最终版 G → G-DOC）→
  // main 侧真实提交（G → G-DOC，等同文档合并带入后的 main 树）→ dev 提交 B（F → F-2）→
  // dev 提交 X（R 的提交，改 lib.js）；版本落 docsMerge 账（托管集合 =
  // skills/agent-team-board/SKILL.md），items = P(A, B) + R(X)
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let aHash, bHash, docHash, docMain, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo([['skills/agent-team-board/SKILL.md', 'G-0\n']]);
      f_commit([
        ['skills/agent-team-board/SKILL.md', 'G-A\n'],
        ['skills/litenvi-refine/SKILL.md', 'F-1\n'],
      ], `feat: 技能文档同步与新技能 ${p.id}`);
      aHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['skills/agent-team-board/SKILL.md', 'G-DOC\n']], `docs: 技能文档最终版 ${i_VERSION.id}`);
      docHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['skills/agent-team-board/SKILL.md', 'G-DOC\n']], `docs: 技能文档最终版 ${i_VERSION.id}`);
      docMain = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      f_commit([['skills/litenvi-refine/SKILL.md', 'F-2\n']], `fix: 技能文档补充 ${p.id}`);
      bHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nX-功能\n']], `feat: 条目R功能提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: p.id, commits: [aHash, bHash] }, { itemId: r.id, commits: [xHash] }],
        docsMerge: { commitHash: docHash, replayedHash: docMain, replays: [{ itemId: 'docs', original: docHash, replayed: docMain }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（本单核心，未修复时红灯）：合并走完不再停在 B——A 重放后 main 上有 F，B 能正常重放
  assert.equal(f_readVersion(f).status, 'merged', `合并应走完不再停在修改 F 的后续提交（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 240)}）`);
  const saved = f_readVersion(f);
  // 预期 2：main 上有 skills/litenvi-refine/SKILL.md（A 建 + B 改的叠加内容）
  assert.equal(f_mainShow('skills/litenvi-refine/SKILL.md'), 'F-2\n', 'main 应有新建的非条目技能文档且含后续提交的修改');
  // 预期 3：托管的 skills/agent-team-board/SKILL.md 保持文档合并版本
  assert.equal(f_mainShow('skills/agent-team-board/SKILL.md'), 'G-DOC\n', '托管的技能文档应保持文档合并版本');
  // 预期 4：A 的重放证据行附 docsManaged 留痕（混合提交定向重放）
  const aRow = (saved.merge?.replays || []).find((row) => row.original === aHash);
  assert.ok(aRow, '重放证据应含混合提交 A 的行');
  assert.equal(aRow.docsManaged, true, 'A 的重放证据行应附 docsManaged 留痕');
  assert.ok(aRow.replayed && aRow.replayed !== aHash, 'A 的重放提交应真实存在');
  // 预期 5：B 与 X 均有重放证据
  assert.ok((saved.merge?.replays || []).some((row) => row.original === bHash), '后续提交 B 应有重放证据');
  assert.ok((saved.merge?.replays || []).some((row) => row.original === xHash && row.itemId === r.id), '所选提交 X 应有重放证据');
  // 预期 6：main 上 lib.js 落 X 的改动
  assert.equal(f_mainShow('lib.js'), '基线\nX-功能\n', '代码文件照常重放：lib.js 应落 X 的改动');
});

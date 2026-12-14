// 文档合并托管的删除与短路前提用例（BUG-20261215-005）：v2.0.1 发布（BLD-20261211-001）里，
// 技能重组提交删除/改名迁出的旧技能文档（skills/agent-team-board/SKILL.md、dev-closeout.md）
// 落在本版本文档合并托管集合内，挑选合并按「文档部分以文档合并为准」处理：旧路径文件被恢复回
// main（重放证据 docsManaged:true，真实 Git 下 amend 成功即复活旧目录），AGENTS.md 瘦身提交
//（11e3f5c9，纯托管提交）被直接短路记 via='docs-merge' 已包含——main 残留旧技能目录与旧引用，
// 发布前 main 全量测试 4 例失败。本单新行为：托管豁免只适用于「main 当前内容与该提交基线不同」
// 的文件——文档合并确实携入超出提交基线的新内容才存在「以文档合并为准」；提交删除的托管文件
// 不豁免（main 已改 → 真实冲突点名；main=基线 → 删除照常落盘，纯托管短路形态不得记已包含）；
// main 内容与基线一致的全托管提交照常重放落盘。
// 环境边界：litenvi-node lite 链（内存 fs + 内存 Git），经真实页面与生产前后端驱动完整合并
// 流程；Git 历史在 setup 内真实构造（复刻 BLD-20261211-001 的提交形态：文档提交先行、重组
// 提交删除托管文件、main 侧文档重放），docsMerge 落账真实写入版本计划文件（服务端据此组装
// 托管集合），不 Mock 业务函数、不预置业务结果。期望值核对一律用 node:assert。
// 预期红灯：修复完成前 SC-01（删除与 main 演进核对不上被吞成成功重放）、SC-02（被提交删除
// 的托管文件留在 main、合入证据记 via='docs-merge' 假已包含）、SC-03（main=提交基线的纯托管
// 提交被记已包含、改动丢失）三例红灯——红灯均来自断言（ERR_ASSERTION），不是装配失败。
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

// 删除工作区文件并暂存删除（提交由随后的 f_commit 一并落账）——技能重组「改名迁出」的
// 删除半边在历史构造里的真实形态。
function f_remove(file) {
  liteFs.unlinkSync(`${i_PROJECT_ROOT}/${file}`);
  f_git(['add', '--', file]);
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

// 等合并走到终态（merged / failed 任一）再由用例断言核对——不预设成败，失败快结算。
async function f_waitMergeSettled(f) {
  await expect.poll(() => f_readVersion(f).status, { timeout: 15_000, message: '等待合并结算到终态' }).toMatch(/^(merged|failed)$/);
}

/** 场景：SC-01（EXPECT-01）提交删除的托管文件不得被「保留 main 版本」复活——复刻
 * BLD-20261211-001 技能重组「改名迁出旧技能文档」的删除半边：dev 上文档提交 DOC 先改
 * DOC.md（其重放落 main 后该文件入托管集合），其后提交 M 删除 DOC.md（main 内容与 M
 * 基线一致、删除本可干净应用；变更文件全部落在托管集合）。合并后 main 不得残留 DOC.md
 *——现行实现把 M 当纯托管提交短路记 via='docs-merge' 已包含（混合提交现场则经恢复路径
 * 复活旧文件，真实 Git 下即 v2.0.1 残留 skills/agent-team-board/ 的机制）。
 * 单号：BUG-20261215-005。 */
test('SC-01 提交删除的托管文件不得被恢复回main', async function test_SC01_提交删除的托管文件不得被恢复回main(t) {
  // 输入：看板条目 P 与 R 均入选本版本；Git：main 基线（DOC.md = D0/D1/D2、lib.js）→
  // dev 提交 DOC（docs: 发布文档，DOC.md 的 D1 改为 D1-DOC）→ main 侧真实提交同一内容
  //（等同文档合并重放后的 main 树）→ dev 提交 M（P 的提交：仅删除 DOC.md——变更文件全在
  // 托管集合且 main 与 M 基线一致）→ dev 提交 X（R 的提交，lib.js 追加 X-功能）；版本落
  // docsMerge 账（commitHash=DOC、replayedHash=main 侧提交）
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let docHash, docMain, mHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo([['DOC.md', 'D0\nD1\nD2\n']]);
      f_commit([['DOC.md', 'D0\nD1-DOC\nD2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['DOC.md', 'D0\nD1-DOC\nD2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docMain = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      f_remove('DOC.md');
      f_git(['commit', '-m', `feat: 技能重组改名迁出 ${p.id}`]);
      mHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['lib.js', '基线\nX-功能\n']], `feat: 后续条目提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: p.id, commits: [mHash] }, { itemId: r.id, commits: [xHash] }],
        docsMerge: { commitHash: docHash, replayedHash: docMain, replays: [{ itemId: 'docs', original: docHash, replayed: docMain }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  const saved = f_readVersion(f);
  // 预期 1（基线）：合并走完——删除与后续条目提交都应处理完毕
  assert.equal(saved.status, 'merged', `合并应走完（实际：${String(saved.merge?.error || '').slice(0, 240)}）`);
  // 预期 2（本单核心，未修复时红灯）：main 不残留被 M 删除的托管文件 DOC.md——现行实现把
  // M 按纯托管短路记「已包含」、DOC.md 留在 main（混合提交现场在真实 Git 下走恢复路径复活
  // 旧文件，即 v2.0.1 残留 skills/agent-team-board/ 的机制）；修复后删除不参与托管豁免、
  // 照常落盘
  assert.equal(f_mainShow('DOC.md'), null, 'main 不应残留被所选提交删除的托管文件 DOC.md（文档合并托管不得复活已删除路径）');
  // 预期 3：M 的合入证据是真实重放（删除已应用），不得记 via='docs-merge' 假已包含
  const mRow = (saved.merge?.replays || []).find((row) => row.original === mHash);
  assert.ok(mRow, '重放证据应含 M 的行');
  assert.ok(!mRow.via, `M 的删除真实落盘后不得标 via='docs-merge'（实际：${mRow.via || '无'}）`);
  // 预期 4：后续条目提交照常重放落盘
  assert.equal(f_mainShow('lib.js'), '基线\nX-功能\n', '代码文件照常重放：X 的 lib.js 改动应落盘');
  assert.ok((saved.merge?.replays || []).some((row) => row.original === xHash && row.itemId === r.id), '重放证据应含所选提交 X 的正常行');
});

/** 场景：SC-02（EXPECT-01）提交删除托管文件且 main 已改出提交基线时按真实冲突点名——M 删除
 * DOC.md，但 main 侧文档提交把 D1 改写成与 dev 文档提交不同的文字（main 相对 M 基线真实
 * 演进），删除与 main 改动核对不上：合并应停在失败待重试、报错点名 DOC.md，不得把删除吞成
 * 「保留 main 版本」的成功重放。单号：BUG-20261215-005。 */
test('SC-02 提交删除且main已改托管文件时按真实冲突报错', async function test_SC02_提交删除且main已改托管文件时按真实冲突报错(t) {
  // 输入：看板条目 P 与 R 均入选；Git：main 基线（DOC.md = D0/D1/D2、lib.js）→ dev 提交 M
  //（P 的混合提交：删除 DOC.md + lib.js 追加 M-功能）→ dev 提交 DOC（DOC.md 的 D1 改为
  // D1-DOC）→ main 侧真实提交把同一行改写为 D1-MAIN（与 dev 文档版三方不同）→ dev 提交 X
  //（R 的提交，lib.js 追加 X-功能）；版本落 docsMerge 账
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let mHash, docHash, docMain, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      f_initRepo([['DOC.md', 'D0\nD1\nD2\n']]);
      f_remove('DOC.md');
      f_commit([['lib.js', '基线\nM-功能\n']], `feat: 技能重组改名迁出 ${p.id}`);
      mHash = f_git(['rev-parse', 'HEAD']);
      f_commit([['DOC.md', 'D0\nD1-DOC\nD2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['DOC.md', 'D0\nD1-MAIN\nD2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docMain = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      f_commit([['lib.js', '基线\nM-功能\nX-功能\n']], `feat: 后续条目提交 ${r.id}`);
      xHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: p.id, commits: [mHash] }, { itemId: r.id, commits: [xHash] }],
        docsMerge: { commitHash: docHash, replayedHash: docMain, replays: [{ itemId: 'docs', original: docHash, replayed: docMain }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  const saved = f_readVersion(f);
  // 预期 1（本单核心，未修复时红灯）：删除与 main 演进核对不上时按真实冲突口径停在失败待重试
  //——现行实现按「文档部分以文档合并为准」吞掉删除、照常重放成功
  assert.equal(saved.status, 'failed', `提交删除托管文件且 main 已改时应停在失败待重试（实际：${saved.status}，${String(saved.merge?.error || '').slice(0, 200)}）`);
  // 预期 2：报错按隔离合并冲突口径并点名 DOC.md（删除参与三方核对后它不再是「托管豁免」）
  const error = String(saved.merge?.error || '');
  assert.ok(error.includes('隔离合并冲突'), `应按现行冲突口径报「隔离合并冲突」（实际：${error.slice(0, 240)}）`);
  assert.ok(error.includes('DOC.md'), `冲突应点名被删除的托管文件 DOC.md（实际：${error.slice(0, 240)}）`);
  // 预期 3：失败合并不得改动 main——DOC.md 保持 main 侧文档版本，lib.js 保持基线（X 未重放）
  assert.equal(f_mainShow('DOC.md'), 'D0\nD1-MAIN\nD2\n', '失败合并不得改动 main：DOC.md 保持 main 侧内容');
  assert.equal(f_mainShow('lib.js'), '基线\n', '失败合并不得落盘：lib.js 保持基线（M 未重放、X 未执行）');
  // 预期 4：条目 P 不得标为已合并
  const rowP = saved.items.find((it) => it.itemId === p.id);
  assert.equal(rowP.mergedAt, null, '含真实冲突提交的条目不得标为已合并');
});

/** 场景：SC-03（EXPECT-02）main 内容与提交基线一致的纯托管提交不得短路记已包含——复刻
 * AGENTS.md 瘦身提交（11e3f5c9）现场：dev 文档提交 DOC 先把 AGENTS.md 的 L1 改为 L1-DOC
 *（其重放落 main），其后纯文档提交 D1 把 AGENTS.md 改为瘦身版 L1-SLIM——D1 的基线与 main
 * 当前内容一致（文档合并没有携入任何超出 D1 基线的新内容），不存在「以文档合并为准」的
 * 依据，D1 应照常重放使其改动落进 main，不得记 via='docs-merge' 已包含。单号：BUG-20261215-005。 */
test('SC-03 基线与main一致的纯托管提交照常重放落盘', async function test_SC03_基线与main一致的纯托管提交照常重放落盘(t) {
  // 输入：看板条目 P 入选本版本；Git：main 基线（AGENTS.md = L0/L1/L2、lib.js）→ dev 提交
  // DOC（docs: 发布文档，AGENTS.md 的 L1 改为 L1-DOC）→ main 侧真实提交同一内容 → dev 提交
  // D1（P 的纯文档提交：AGENTS.md 改为 L0/L1-SLIM——其父提交内容与 main 当前一致）；版本落
  // docsMerge 账
  const p = i_item(1, { status: 'done' });
  let docHash, docMain, d1Hash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }] }],
    setup() {
      f_initRepo([['AGENTS.md', 'L0\nL1\nL2\n']]);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docHash = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      f_commit([['AGENTS.md', 'L0\nL1-DOC\nL2\n']], `docs: 发布文档 ${i_VERSION.id}`);
      docMain = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      f_commit([['AGENTS.md', 'L0\nL1-SLIM\n']], `doc: 瘦身仓库协作规则 ${p.id}`);
      d1Hash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({
        items: [{ itemId: p.id, commits: [d1Hash] }],
        docsMerge: { commitHash: docHash, replayedHash: docMain, replays: [{ itemId: 'docs', original: docHash, replayed: docMain }] },
      });
    } });
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  const saved = f_readVersion(f);
  // 预期 1（基线）：合并走完——D1 在 main=基线形态下重放必然干净，不构成冲突
  assert.equal(saved.status, 'merged', `合并应走完（实际：${String(saved.merge?.error || '').slice(0, 240)}）`);
  // 预期 2（本单核心，未修复时红灯）：D1 的瘦身内容真实落进 main——现行实现按纯托管短路记
  // 已包含，main 停留文档合并旧版（等同 v2.0.1 的 AGENTS.md 停留旧引用现场）
  assert.equal(f_mainShow('AGENTS.md'), 'L0\nL1-SLIM\n', 'main=提交基线的纯托管提交应照常重放：AGENTS.md 应为 D1 的瘦身版内容');
  // 预期 3：D1 是真实重放（有重放提交），不得标 via='docs-merge' 假已包含
  const d1Row = (saved.merge?.replays || []).find((row) => row.original === d1Hash);
  assert.ok(d1Row, '重放证据应含 D1 的行');
  assert.ok(!d1Row.via, `D1 真实重放落盘后不得标 via='docs-merge'（实际：${d1Row.via || '无'}）`);
  // 预期 4：条目 P 记录合并完成
  const rowP = saved.items.find((it) => it.itemId === p.id);
  assert.ok(rowP.mergedAt, 'D1 重放落盘后条目 P 应记录合并完成');
});

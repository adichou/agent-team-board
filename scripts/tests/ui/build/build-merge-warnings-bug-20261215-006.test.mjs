// 合并警告落账与展示用例（BUG-20261215-006）：版本计划的挑选合并会产生「请手工核对」类
// 警告（托管文档恢复提交失败、失败分支的隔离工作树创建失败等），警告本应写进版本记录
// mergeWarnings 字段供版本详情查阅，但 scripts/server.mjs 合并接口只在内存对象上赋值，随后
// i_saveMergeReplays（scripts/lib/build-store.mjs）重读磁盘版本记录整份写回，内存警告从未落盘
//（BUG-20261215-005 分析在其 test-cases.md UC-06 登记后单独开单）。本单新行为：合并警告随
// 数据层落账持久化（成功与失败分支同一套路径），重新合并整组替换、无警告不残留旧值；版本
// 详情挑选合并面板只读展示已落账警告。
// 环境边界：litenvi-node lite 链（内存 fs + 内存 Git），经真实页面与生产前后端驱动完整合并
// 流程；Git 历史在 setup 内真实构造（文档合并托管 + 混合提交场景），警告触发经命令边界故障
// 注入（t_inject 改写 git commit --amend / git worktree add 的执行结果——错误边界注入，不
// Mock 自研业务函数、不预置业务结果）；结果一律读内存卷 version.json 与 main 树独立核对，
// 不只信页面回显。期望值核对用 node:assert。
// 预期红灯：修复完成前 SC-01（成功合并警告未落账）、SC-02（重新合并后字段仍缺失、谈不上
// 不残留）、SC-03（失败分支警告未落账）、SC-04（版本详情无警告展示）四例红灯——红灯均来自
// 断言（ERR_ASSERTION），不是装配失败。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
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

// files 为 [相对路径, 内容] 数组：逐个写入后一次性 add 并提交。
function f_commit(files, message) {
  for (const [file, content] of files) {
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/${file}`, content);
  }
  f_git(['add', '--', ...files.map(([file]) => file)]);
  f_git(['commit', '-m', message]);
}

// SC-01/02/04 共用的文档合并托管仓库：main 基线（DOC.md 四行原文、lib.js、baseline.txt），
// dev 上先混合提交 M（改 DOC.md 第 4 行 + lib.js），再文档提交 DOC（改 DOC.md 第 2 行，
// 作为文档合并源），最后后续条目提交 X（只改 lib.js）；main 侧文档合并把 DOC.md 演进到
// 与 M 提交一致的版本（第 4 行 MIX 版）→ M 的父基线（四行原文）与 main 当前不同且 M 未
// 删除文件 → DOC.md 对 M 构成托管豁免，走「恢复托管文档 + amend」路径。
function f_initDocsRepo() {
  f_git(['init', '-b', 'main']);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '基线\n');
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/lib.js`, '基线\n');
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/DOC.md`, 'L1\nL2\nL3\nL4\n');
  f_git(['add', '--', 'baseline.txt', 'lib.js', 'DOC.md']);
  f_git(['commit', '-m', 'chore: 基线']);
  f_git(['switch', '-c', 'dev']);
}

// 文档场景的提交构造（dev 顺序：M → DOC → X，与上方注释的文档化前置一致；返回各提交号供
// 版本计划补丁与断言使用）。main 侧文档重放提交 docMain 的 DOC.md 取与 M 提交一致的内容：
// 测试环境内存 Git 的 cherry-pick 按整文件三方应用（litenvi f_applyTreeDelta），main 当前
// 必须等于 M 的父基线或 M 提交内容才能干净落盘，而托管豁免判据又要求 main ≠ M 父基线，
// 「main = M 提交内容」是唯一同时满足两者的构造；DOC 在 M 之上只改第 2 行。
function f_seedDocsScenario(p, r) {
  f_initDocsRepo();
  f_commit([['DOC.md', 'L1\nL2\nL3\nL4-MIX\n'], ['lib.js', '基线\nM-功能\n']], `feat: 混合提交 ${p.id}`);
  const mHash = f_git(['rev-parse', 'HEAD']);
  f_commit([['DOC.md', 'L1\nL2-DOC\nL3\nL4-MIX\n']], `docs: 发布文档 ${i_VERSION.id}`);
  const docHash = f_git(['rev-parse', 'HEAD']);
  f_commit([['lib.js', '基线\nM-功能\nX-功能\n']], `feat: 后续条目提交 ${r.id}`);
  const xHash = f_git(['rev-parse', 'HEAD']);
  f_git(['switch', 'main']);
  f_commit([['DOC.md', 'L1\nL2\nL3\nL4-MIX\n']], `docs: 发布文档 ${i_VERSION.id}`);
  const docMain = f_git(['rev-parse', 'HEAD']);
  f_git(['switch', 'dev']);
  return { docHash, docMain, mHash, xHash };
}

// 把提交号与文档合并账写回当前版本记录（版本计划条目关联与 docsMerge 是合并的真实输入）。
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

// 等合并按钮解除忙态（state.mergeBusy 期间按钮带 aria-disabled，重开合并前先等它就绪）。
async function f_waitMergeButtonReady(f) {
  await expect.poll(() => f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).getAttribute('aria-disabled'), { timeout: 15_000, message: '等待合并按钮解除忙态' }).toBe(null);
}

/** 场景：SC-01（EXPECT-01）成功合并产生的警告落账到版本记录且重放落账不覆盖丢失——混合
 * 提交 M（代码 + 托管文档）重放后「托管文档恢复提交」一步失败（命令边界注入 git commit
 * 失败），合并照常走完并产生一条「请手工核对」警告与重放记录；警告应随落账持久化，
 * 而不是只在内存里出现一次后被重放落账的重读覆盖丢失。单号：BUG-20261215-006。 */
test('SC-01 合并警告落账到版本记录且重放证据保留', async function test_SC01_合并警告落账到版本记录且重放证据保留(t) {
  // 输入：看板条目 P（混合提交 M）与 R（后续提交 X）入选本版本，版本已落 docsMerge 账；
  // 注入 git commit 失败一次（本次合并只有「托管文档恢复提交」这一步调用 commit），从页面
  // 触发挑选合并。
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let mHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      const account = f_seedDocsScenario(p, r);
      mHash = account.mHash;
      xHash = account.xHash;
      f_patchVersion({
        items: [{ itemId: p.id, commits: [mHash] }, { itemId: r.id, commits: [xHash] }],
        docsMerge: { commitHash: account.docHash, replayedHash: account.docMain, replays: [{ itemId: 'docs', original: account.docHash, replayed: account.docMain }] },
      });
    } });
  const removeFault = mgr.command('git').t_inject({ subcommand: 'commit', exit: 1, stderr: '注入失败：托管恢复提交被拦截', once: true });
  t.after(() => removeFault());
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  const saved = f_readVersion(f);
  // 预期 1（基线）：合并走完——警告不阻断合并
  assert.equal(saved.status, 'merged', `合并应走完（实际：${saved.status}，${String(saved.merge?.error || '').slice(0, 200)}）`);
  // 预期 2（基线）：重放证据照常落账——M 与 X 各一行
  const rows = saved.merge?.replays || [];
  assert.ok(rows.some((row) => row.original === mHash), '重放证据应含混合提交 M 的行');
  assert.ok(rows.some((row) => row.original === xHash && row.itemId === r.id), '重放证据应含后续提交 X 的行');
  // 预期 3（基线，警告语义核对）：恢复提交失败 → 重放提交保留文档部分的「重放版本」（即
  // 警告文案「文档部分保留了重放版本」的来源），代码部分照常落进 main——DOC.md 内容随
  // 重放提交落盘、lib.js 为 M 与 X 的合并结果
  assert.equal(f_mainShow('lib.js'), '基线\nM-功能\nX-功能\n', '代码部分照常重放：M 与 X 的 lib.js 改动应落盘');
  assert.ok(f_mainShow('DOC.md') !== null, '警告语义：重放提交应携带 DOC.md（文档部分保留重放版本，具体内容由合并机制决定）');
  // 预期 4（本单核心，未修复时红灯）：警告落账为持久化字段，含「请手工核对」原文与涉事
  // 提交短号——现行实现只在内存赋值后被重放落账的重读丢弃，version.json 无该字段
  assert.ok(Array.isArray(saved.mergeWarnings), `合并警告应落账为数组（实际：${JSON.stringify(saved.mergeWarnings)}）`);
  assert.equal(saved.mergeWarnings.length, 1, `本次合并恰好一条警告（实际：${JSON.stringify(saved.mergeWarnings)}）`);
  assert.ok(saved.mergeWarnings[0].includes('请手工核对'), `警告应保留「请手工核对」原文（实际：${String(saved.mergeWarnings[0] || '')}）`);
  assert.ok(saved.mergeWarnings[0].includes(mHash.slice(0, 8)), `警告应点名涉事提交短号（实际：${String(saved.mergeWarnings[0] || '')}）`);
});

/** 场景：SC-02（EXPECT-02）重新合并不残留旧警告——带警告的合并完成（merged）后解除注入、
 * 重开同一版本的合并（已合并版本增量重开：已并入提交幂等记成功、本次无警告），警告应按
 * 本次结果整组替换为空数组，不残留上一次的「请手工核对」；重放证据照常累积保留。
 * 单号：BUG-20261215-006。 */
test('SC-02 重新合并后不残留旧警告', async function test_SC02_重新合并后不残留旧警告(t) {
  // 输入：与 SC-01 相同的文档托管场景；第一次合并注入 git commit 失败产生警告，随后解除
  // 注入，再从页面重开同版本合并（第二次全部幂等跳过、无警告）。
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  let mHash, xHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      const account = f_seedDocsScenario(p, r);
      mHash = account.mHash;
      xHash = account.xHash;
      f_patchVersion({
        items: [{ itemId: p.id, commits: [mHash] }, { itemId: r.id, commits: [xHash] }],
        docsMerge: { commitHash: account.docHash, replayedHash: account.docMain, replays: [{ itemId: 'docs', original: account.docHash, replayed: account.docMain }] },
      });
    } });
  const removeFault = mgr.command('git').t_inject({ subcommand: 'commit', exit: 1, stderr: '注入失败：托管恢复提交被拦截', once: true });
  t.after(() => removeFault());
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  assert.equal(f_readVersion(f).status, 'merged', `第一次合并应走完（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 200)}）`);
  // 第二次合并前解除故障注入（本次合并无警告），等忙态解除后从页面重开合并
  removeFault();
  await f_waitMergeButtonReady(f);
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  const saved = f_readVersion(f);
  // 预期 1（基线）：重开合并仍走完，重放证据累积保留（不清空既有证据）
  assert.equal(saved.status, 'merged', `重开合并应走完（实际：${saved.status}，${String(saved.merge?.error || '').slice(0, 200)}）`);
  const rows = saved.merge?.replays || [];
  assert.ok(rows.some((row) => row.original === mHash), '重放证据应保留混合提交 M 的行');
  assert.ok(rows.some((row) => row.original === xHash && row.itemId === r.id), '重放证据应保留后续提交 X 的行');
  // 预期 2（本单核心，未修复时红灯）：本次无警告 → mergeWarnings 整组替换为空数组，不残留
  // 上一次的「请手工核对」——现行实现字段从未落盘，谈不上替换与不残留
  assert.deepEqual(saved.mergeWarnings, [], `重开合并后警告应替换为空数组、不残留旧警告（实际：${JSON.stringify(saved.mergeWarnings)}）`);
});

/** 场景：SC-03（EXPECT-03）失败分支的错误警告与成功分支走同一套落账路径——隔离合并工作树
 * 创建失败（命令边界注入 git worktree add 失败）使合并进入异常分支，分支写入的错误警告应
 * 持久化；解除注入重试成功后同口径替换为空数组，不残留失败分支的旧警告。
 * 单号：BUG-20261215-006。 */
test('SC-03 失败分支警告同路径落账且重试后清空', async function test_SC03_失败分支警告同路径落账且重试后清空(t) {
  // 输入：普通单提交场景（无需文档托管），条目 P 的提交只改 lib.js；注入 git worktree 子
  // 命令失败一次使合并建隔离工作树即抛异常，从页面触发挑选合并。
  const p = i_item(1, { status: 'done' });
  let mHash;
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }] }],
    setup() {
      f_git(['init', '-b', 'main']);
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '基线\n');
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/lib.js`, '基线\n');
      f_git(['add', '--', 'baseline.txt', 'lib.js']);
      f_git(['commit', '-m', 'chore: 基线']);
      f_git(['switch', '-c', 'dev']);
      f_commit([['lib.js', '基线\nM-功能\n']], `feat: 条目提交 ${p.id}`);
      mHash = f_git(['rev-parse', 'HEAD']);
      f_patchVersion({ items: [{ itemId: p.id, commits: [mHash] }] });
    } });
  const removeFault = mgr.command('git').t_inject({ subcommand: 'worktree', exit: 128, stderr: 'fatal: 注入失败：隔离合并工作树创建被拦截', once: true });
  t.after(() => removeFault());
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  const failed = f_readVersion(f);
  // 预期 1（基线）：版本停在失败待重试，条目未标已合并，main 不被改动
  assert.equal(failed.status, 'failed', `工作树创建失败应使版本停在失败（实际：${failed.status}）`);
  const rowP = failed.items.find((it) => it.itemId === p.id);
  assert.ok(String(rowP.mergeError || '').includes('创建隔离合并工作树失败'), `失败原因应可查（实际：${String(rowP.mergeError || '')}）`);
  assert.equal(f_mainShow('lib.js'), '基线\n', '失败合并不得改动 main：lib.js 保持基线');
  // 预期 2（本单核心，未修复时红灯）：失败分支的错误警告与成功分支同一套落账路径持久化
  // ——现行实现只在内存赋值，version.json 无该字段
  assert.ok(Array.isArray(failed.mergeWarnings), `失败分支警告应落账为数组（实际：${JSON.stringify(failed.mergeWarnings)}）`);
  assert.ok(failed.mergeWarnings.some((w) => String(w).includes('创建隔离合并工作树失败')), `失败分支警告应含工作树创建失败原文（实际：${JSON.stringify(failed.mergeWarnings)}）`);
  // 预期 3：解除注入后重试成功，警告按本次结果整组替换为空数组（不残留失败分支旧警告）
  removeFault();
  await f_waitMergeButtonReady(f);
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  const retried = f_readVersion(f);
  assert.equal(retried.status, 'merged', `重试应合并成功（实际：${retried.status}，${String(retried.merge?.error || '').slice(0, 200)}）`);
  assert.deepEqual(retried.mergeWarnings, [], `重试成功后警告应替换为空数组（实际：${JSON.stringify(retried.mergeWarnings)}）`);
});

/** 场景：SC-04（EXPECT-04）版本详情可查已落账的合并警告——带警告的合并完成后，版本详情
 * 「挑选合并」步面板内出现警告区块并逐条展示警告原文，数据来自持久化版本记录（刷新后仍
 * 在），让「请手工核对」类提示在合并结束后仍能被人工看到。单号：BUG-20261215-006。 */
test('SC-04 版本详情展示已落账的合并警告', async function test_SC04_版本详情展示已落账的合并警告(t) {
  // 输入：与 SC-01 相同的文档托管场景与故障注入，从页面触发挑选合并。
  const p = i_item(1, { status: 'done' });
  const r = i_item(2, { status: 'done' });
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [p, r] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: p.id, commits: [] }, { itemId: r.id, commits: [] }] }],
    setup() {
      const account = f_seedDocsScenario(p, r);
      f_patchVersion({
        items: [{ itemId: p.id, commits: [account.mHash] }, { itemId: r.id, commits: [account.xHash] }],
        docsMerge: { commitHash: account.docHash, replayedHash: account.docMain, replays: [{ itemId: 'docs', original: account.docHash, replayed: account.docMain }] },
      });
    } });
  const removeFault = mgr.command('git').t_inject({ subcommand: 'commit', exit: 1, stderr: '注入失败：托管恢复提交被拦截', once: true });
  t.after(() => removeFault());
  await f_mergeViaPage(f);
  await f_waitMergeSettled(f);
  // 预期 1（基线）：合并走完且警告已可独立核对（version.json 落账口径见 SC-01）
  assert.equal(f_readVersion(f).status, 'merged', `合并应走完（实际：${String(f_readVersion(f).merge?.error || '').slice(0, 200)}）`);
  // 预期 2（基线）：合并完成行照常展示（面板还在、合并后的自动刷新已落定）
  const pane = f.page.locator('.bld-merge-pane');
  await expect(pane, '合并完成后面板应展示合并完成行').toContainText('合并完成', { timeout: 15_000 });
  // 预期 3（本单核心，未修复时红灯）：面板内展示已落账的警告原文（限定合并面板读取文本，
  // 避免把当次 toast 当成详情展示）——现行实现无任何详情渲染
  const paneText = await pane.textContent();
  assert.ok(String(paneText || '').includes('请手工核对'), `版本详情挑选合并面板应展示已落账的「请手工核对」警告原文（实际面板文本：${String(paneText || '').trim().slice(0, 300)}）`);
});

// 隔离合并「已包含」判定（发布页合并入 main 步）浏览器功能用例：真实页面与生产前后端，
// 环境边界使用 litenvi-node（lite 链），Git 在内存仓库中真实执行（含 cherry-pick 冲突）。
// 覆盖面：内容已在 main 的提交按「已包含」处理不再报冲突（EXPECT-01）、互不兼容的提交照常
// 报冲突不误标已包含（EXPECT-02）、重试幂等与「已包含」徽标及依据展示（EXPECT-03/04）、
// 发布包含性核验认可已包含证据（EXPECT-05）。当前实现尚无「已包含」判定，各用例应红灯；
// 开发实现后转绿。BUG-20261208-003。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

// 内存 Git 命令（断言成功的装配命令用）
function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return String(result.stdout || '').trim();
}

// ---- 夹具内容：rule.txt 三方内容（基线 / 条目提交 X 的改法 / main 内容携带提交的改法）----
const RULE_BASE = '## 规则\n1. 改前先登记（旧文字）\n2. 状态铁律（旧文字二）\n3. 提交带单号（旧文字三）\n';
const RULE_X = '## 规则\n1. 改前先登记（旧文字）\n2. 状态铁律（新文字二）\n3. 提交带单号（新文字三）\n';
const RULE_MAIN = '## 规则\n1. 改前先登记（旧文字）\n2. 状态铁律（新文字二）\n2.5 独立速查行（main 独有）\n3. 提交带单号（新文字三）\n3.5 速查补充行（main 独有）\n';

// 装配「dev 上条目提交 X 改 rule.txt，main 上另一提交携带相同改动内容（含相邻新增行）」：
// 复现 BUG-20261208-003 现场——X 的改动内容已由别的提交带入 main，X 自身不在 main 历史。
function f_setupIncludedContent(commits) {
  f_git(['init', '-b', 'main']);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/base.txt`, '基线\n');
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/rule.txt`, RULE_BASE);
  f_git(['add', '--', 'base.txt', 'rule.txt']);
  f_git(['commit', '-m', '基线提交']);
  f_git(['switch', '-c', 'dev']);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/rule.txt`, RULE_X);
  f_git(['add', '--', 'rule.txt']);
  f_git(['commit', '-m', commits.xMessage]);
  commits.x = f_git(['rev-parse', 'HEAD']);
  if (commits.wMessage) {
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/extra.txt`, '后续条目内容\n');
    f_git(['add', '--', 'extra.txt']);
    f_git(['commit', '-m', commits.wMessage]);
    commits.w = f_git(['rev-parse', 'HEAD']);
  }
  f_git(['switch', 'main']);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/rule.txt`, RULE_MAIN);
  f_git(['add', '--', 'rule.txt']);
  f_git(['commit', '-m', commits.mainMessage]);
  commits.main = f_git(['rev-parse', 'HEAD']);
  f_git(['switch', 'dev']);
}

// 把提交号写回版本记录（版本计划条目关联是合并的真实输入）
function f_patchVersionCommits(itemCommits) {
  const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
  for (const [itemId, list] of Object.entries(itemCommits)) {
    version.items.find((it) => it.itemId === itemId).commits = list;
  }
  liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(version));
}

// 从发布页真实入口执行挑选合并（选版本卡 → 合并步 → 合并按钮 → 确认）
async function f_mergeFromPage(f) {
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="merge"]').click();
  await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click();
  await f.page.locator('#bldMergeGo').click();
}

// 轮询版本状态出结果（merged / failed 均算终态，判定交给断言）
async function f_pollMergeSettled(f) {
  const saved = () => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  await expect.poll(() => saved().status, { timeout: 30_000, message: '版本合并应出结果（已合并或失败）' }).toMatch(/^(merged|failed)$/);
  return saved;
}

/**
 * 场景：版本里「内容已在 main 的提交」（经别的提交携带进 main）排在「未合入提交」之前，从发布页挑选合并。
 * 输入：【Git】dev 提交 X 改 rule.txt（内容已被 main 上的文档重放提交携带），其后提交 W 新增 extra.txt；【界面】确认合并。
 * 预期：X 按「已包含」处理不报冲突；W 照常重放进 main；main 不为 X 产生新提交。
 * 单号：BUG-20261208-003
 */
test('内容已在 main 的提交按已包含合并且后续提交继续重放', async function test_内容已在main的提交按已包含合并且后续提交继续重放(t) {
  // 输入：已完成条目 X（内容已在 main）与条目 W（未合入）纳入同一版本
  const xItem = i_item(41, { status: 'done' });
  const wItem = i_item(42, { status: 'done' });
  const commits = { xMessage: 'feat: 条目规则同步提交', wMessage: 'feat: 条目后续提交', mainMessage: 'doc: 发布文档重放（规则内容先行进入 main）' };
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [xItem, wItem] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: xItem.id, commits: [] }, { itemId: wItem.id, commits: [] }] }],
    setup() {
      f_setupIncludedContent(commits);
      f_patchVersionCommits({ [xItem.id]: [commits.x], [wItem.id]: [commits.w] });
    } });
  await f_mergeFromPage(f);
  const saved = await f_pollMergeSettled(f);

  // 预期 1：版本合并成功（内容已在 main 的提交不再报冲突）
  assert.equal(saved().status, 'merged', 'BUG-20261208-003 预期1：内容已在 main 的提交应按已包含处理，版本应合并成功');
  const rows = Object.fromEntries(saved().items.map((it) => [it.itemId, it]));
  // 预期 2：两个条目均记录合并完成（X 已包含、W 正常重放）
  assert.ok(rows[xItem.id].mergedAt, 'BUG-20261208-003 预期2：已包含提交的条目应记录合并完成');
  assert.ok(rows[wItem.id].mergedAt, 'BUG-20261208-003 预期2：后续提交条目应正常重放合并');
  // 预期 3：main 只增加 W 的重放提交一个提交，且落在内容携带提交之上
  assert.equal(Number(f_git(['rev-list', '--count', 'refs/heads/main'])), 3, 'BUG-20261208-003 预期3：main 应只增加后续重放提交一个提交');
  assert.equal(f_git(['log', '-1', '--format=%s', 'refs/heads/main']), commits.wMessage, 'BUG-20261208-003 预期3：main 新提交应是后续条目的重放');
  assert.equal(f_git(['rev-parse', 'refs/heads/main~1']), commits.main, 'BUG-20261208-003 预期3：重放提交应落在内容携带提交之上');
  // 预期 4：X 本身不在 main 历史中（内容包含而非提交重放）
  const ancestor = liteChildProcess.spawnSync('git', ['merge-base', '--is-ancestor', commits.x, 'refs/heads/main'], { cwd: i_PROJECT_ROOT });
  assert.notEqual(ancestor.status, 0, 'BUG-20261208-003 预期4：原始提交不应被重放进 main（内容已包含即可）');
  // 预期 5：main 的 rule.txt 保持内容携带提交现状（未重复应用、未丢弃），W 的内容真实进入 main
  //（f_git 返回的 git show 输出已 trim，期望值按同一口径去尾部换行比较——带末尾 \n 的常量
  // 与 trim 后的输出直接相等比较永远不可能成立，两侧必须同口径）
  assert.equal(f_git(['show', 'refs/heads/main:rule.txt']), RULE_MAIN.trimEnd(), 'BUG-20261208-003 预期5：main 的 rule.txt 应保持内容携带提交的现状');
  assert.equal(f_git(['show', 'refs/heads/main:extra.txt']), '后续条目内容', 'BUG-20261208-003 预期5：后续提交内容应真实进入 main');
});

/**
 * 场景：版本里「内容已在 main 的提交」与「和 main 互不兼容的提交」（两边把同一处改成不同内容）一起挑选合并。
 * 输入：【Git】dev 提交 X 改 rule.txt（内容已被 main 携带），其后提交 Z 把 base.txt 改成与 main 不同的内容；【界面】确认合并。
 * 预期：X 先按已包含合并；Z 照常报隔离合并冲突（含提交号与冲突文件）并中止；main 内容不被静默改写。
 * 单号：BUG-20261208-003
 */
test('内容已在main的提交已包含而互不兼容提交照常报冲突', async function test_内容已在main的提交已包含而互不兼容提交照常报冲突(t) {
  // 输入：已完成条目 X（内容已在 main）与条目 Z（与 main 互不兼容）纳入同一版本
  const xItem = i_item(43, { status: 'done' });
  const zItem = i_item(44, { status: 'done' });
  const commits = { xMessage: 'feat: 条目规则同步提交', mainMessage: 'doc: 发布文档重放（规则内容先行进入 main）' };
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [xItem, zItem] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: xItem.id, commits: [] }, { itemId: zItem.id, commits: [] }] }],
    setup() {
      f_setupIncludedContent(commits);
      // main 侧把 base.txt 改成与 Z 不同的内容，制造真冲突（两边同处不同内容）
      f_git(['switch', 'main']);
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/base.txt`, 'main 独有改动\n');
      f_git(['add', '--', 'base.txt']);
      f_git(['commit', '-m', 'chore: main 侧独立改动']);
      commits.mainBase = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/base.txt`, '独有改动\n');
      f_git(['add', '--', 'base.txt']);
      f_git(['commit', '-m', 'feat: 条目冲突提交']);
      commits.z = f_git(['rev-parse', 'HEAD']);
      f_patchVersionCommits({ [xItem.id]: [commits.x], [zItem.id]: [commits.z] });
    } });
  await f_mergeFromPage(f);
  const saved = await f_pollMergeSettled(f);

  // 预期 1：版本合并失败（互不兼容的提交照常中止）
  assert.equal(saved().status, 'failed', 'BUG-20261208-003 预期1：与 main 互不兼容的提交应照常报冲突中止');
  const rows = Object.fromEntries(saved().items.map((it) => [it.itemId, it]));
  // 预期 2：排在冲突前的已包含提交应先合并完成（不得被后续冲突回滚）
  assert.ok(rows[xItem.id].mergedAt, 'BUG-20261208-003 预期2：内容已在 main 的提交应先按已包含合并完成');
  // 预期 3：Z 的报错保留现有口径（冲突类型、提交短号、冲突文件清单）
  const zError = String(rows[zItem.id].mergeError || '');
  assert.ok(zError.includes('隔离合并冲突'), `BUG-20261208-003 预期3：Z 应报隔离合并冲突，实际：${zError}`);
  assert.ok(zError.includes(commits.z.slice(0, 12)), `BUG-20261208-003 预期3：报错应含 Z 提交短号，实际：${zError}`);
  assert.ok(zError.includes('base.txt'), `BUG-20261208-003 预期3：报错应含冲突文件清单，实际：${zError}`);
  // 预期 4：main 引用零变动（已包含不产生提交、冲突中止不落任何改动）
  assert.equal(Number(f_git(['rev-list', '--count', 'refs/heads/main'])), 3, 'BUG-20261208-003 预期4：main 不应新增提交');
  assert.equal(f_git(['rev-parse', 'refs/heads/main']), commits.mainBase, 'BUG-20261208-003 预期4：main 头应停在 main 侧独立改动提交');
  // 预期 5：main 内容不被静默改写（X 不重复应用、Z 的互不兼容改动不覆盖 main）。
  // f_git 返回的 git show 输出已 trim，期望值按同一口径去尾部换行比较；Z 的新增行
  // 「独有改动」是 main 行「main 独有改动」的子串，按整文件内容精确相等核对不得误判已包含。
  assert.equal(f_git(['show', 'refs/heads/main:rule.txt']), RULE_MAIN.trimEnd(), 'BUG-20261208-003 预期5：main 的 rule.txt 应保持现状');
  assert.equal(f_git(['show', 'refs/heads/main:base.txt']), 'main 独有改动', 'BUG-20261208-003 预期5：main 的互不兼容改动不应被 Z 覆盖');
});

/**
 * 场景：已包含合并完成后查看版本详情条目行并重试合并。
 * 输入：【Git】dev 提交 X 改 rule.txt（内容已被 main 携带）；【界面】合并成功后切回条目列表查看徽标与依据、刷新页面复核、再次触发合并。
 * 预期：条目行显示「已包含」徽标且依据指向内容携带提交（刷新后仍在）；重试不重复处理，main 头不变。
 * 单号：BUG-20261208-003
 */
test('已包含条目展示合并依据且重试不重复处理', async function test_已包含条目展示合并依据且重试不重复处理(t) {
  // 输入：已完成条目 X（内容已在 main）纳入版本，先完成一次挑选合并
  const xItem = i_item(45, { status: 'done' });
  const commits = { xMessage: 'feat: 条目规则同步提交', mainMessage: 'doc: 发布文档重放（规则内容先行进入 main）' };
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [xItem] }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: xItem.id, commits: [] }] }],
    setup() {
      f_setupIncludedContent(commits);
      f_patchVersionCommits({ [xItem.id]: [commits.x] });
    } });
  await f_mergeFromPage(f);
  const saved = await f_pollMergeSettled(f);

  // 预期 1：合并成功且条目已记录合并完成
  assert.equal(saved().status, 'merged', 'BUG-20261208-003 预期1：内容已在 main 的提交应按已包含合并成功');
  assert.ok(saved().items[0].mergedAt, 'BUG-20261208-003 预期1：条目应记录合并完成');
  // 预期 2：条目行显示「已包含」徽标（区别于普通合入勾）
  await f.page.locator('[data-step="plan"]').click();
  const row = f.page.locator(`[data-row-item="${xItem.id}"]`);
  await expect(row, 'BUG-20261208-003 预期2：条目行应出现').toBeVisible();
  await expect(row, 'BUG-20261208-003 预期2：条目行应显示已包含徽标').toContainText('已包含');
  // 预期 3：依据可追溯（指向内容携带提交的短号）
  await expect(row.locator(`[title*="${commits.main.slice(0, 7)}"]`), 'BUG-20261208-003 预期3：条目行依据应指向内容携带提交').toBeVisible();
  // 预期 4：刷新后依据信息仍在（随版本记录持久化）
  await f.page.reload();
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  const rowAfterReload = f.page.locator(`[data-row-item="${xItem.id}"]`);
  await expect(rowAfterReload, 'BUG-20261208-003 预期4：刷新后条目行应出现').toBeVisible();
  await expect(rowAfterReload, 'BUG-20261208-003 预期4：刷新后条目行仍应显示已包含徽标').toContainText('已包含');
  await expect(rowAfterReload.locator(`[title*="${commits.main.slice(0, 7)}"]`), 'BUG-20261208-003 预期4：刷新后依据仍应指向内容携带提交').toBeVisible();
  // 预期 5：重试合并幂等——已包含条目不重复处理，版本保持已合并、main 头不变
  await f.page.locator('[data-step="merge"]').click();
  await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click();
  await f.page.locator('#bldMergeGo').click();
  const savedAfterRetry = await f_pollMergeSettled(f);
  assert.equal(savedAfterRetry().status, 'merged', 'BUG-20261208-003 预期5：重试后版本应保持已合并');
  assert.equal(Number(f_git(['rev-list', '--count', 'refs/heads/main'])), 2, 'BUG-20261208-003 预期5：重试不应在 main 产生重复提交');
  assert.equal(f_git(['rev-parse', 'refs/heads/main']), commits.main, 'BUG-20261208-003 预期5：重试后 main 头应保持不变');
});

// ---- 发布包含性核验夹具：九份发布文档 + 内容携带提交 + 文档合并重放证据 ----
const f_docNames = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_baseDoc = (name) => `# ${name}\n`;
const AGENTS_BASE_DOC = '# AGENTS.md\n\n## 规则\n1. 改前先登记（旧文字）\n';
const AGENTS_X_DOC = '# AGENTS.md\n\n## 规则\n1. 改前先登记（新文字）\n';
const AGENTS_MAIN_DOC = '# AGENTS.md\n\n## 规则\n1. 改前先登记（新文字）\n1.5 速查表新增行（main 独有）\n';
const README_BASE_DOC = '# README.md\n';
const README_DOCS_DOC = '# README.md\n\n发布说明更新\n';
const f_docDisk = (name) => (name === 'AGENTS.md' ? AGENTS_X_DOC : name === 'README.md' ? README_DOCS_DOC : f_baseDoc(name));
const f_sha = (text) => createHash('sha256').update(text).digest('hex');
const f_docFiles = Object.fromEntries(f_docNames.map((name) => [name, f_sha(f_docDisk(name))]));
const f_docReviewed = Object.fromEntries(Object.entries(f_docFiles).map(([name, hash]) => [name, { hash, at: '2026-12-08T00:00:00.000Z' }]));
// 夹具统一固定九份发布文档的 mtime。发布检查按「基准（默认语言）mtime 严格晚于翻译份 →
// 该翻译份回退未翻译」判定基准变更（scripts/lib/publish-flow.mjs f_detectBaselineShift），
// 而本夹具为搭出现场按提交顺序多次重写 AGENTS.md / README.md，基准 mtime 必然晚于 _en 份，
// 会把四份翻译文档恒判「未翻译」挡住发布文档必检——这是夹具写盘顺序的副作用，与本单被测
// 行为（已包含证据被发布核验消费）无关；固定 mtime 后基准不再晚于翻译份，必检按审核记录
// 正常通过，合并与发布步全程在临时工作树执行不触碰这些文件，固定值保持有效。
const FIXED_DOC_MTIME = new Date('2026-12-08T00:00:00.000Z');

/**
 * 场景：版本按「已包含」合并成功后创建发布，发布检查的条目包含性核验消费已包含证据。
 * 输入：【Git】dev 提交 X 改 AGENTS.md（内容已被 main 的发布文档提交携带），dev 文档提交 D 经文档合并重放进 main；
 * 【文件】九份发布文档与审核记录、文档合并证据落版本记录（夹具统一固定九份文档 mtime，
 * 避免写盘顺序触发基准变更误报——见 FIXED_DOC_MTIME 说明）；【界面】合并后在发布步执行检查。
 * 预期：合并成功；发布检查通过出现「确认发布」，不再报「未包含在主分支」，运行记录预检通过。
 * 单号：BUG-20261208-003
 */
test('已包含合并后发布包含性核验认可证据', async function test_已包含合并后发布包含性核验认可证据(t) {
  // 输入：已完成条目 X 纳入版本；九份文档落盘哈希与审核记录、发行号预置
  const xItem = i_item(46, { status: 'done' });
  const commits = { xMessage: 'feat: 条目内容提交', mainMessage: 'doc: 协作规则同步（发布文档重放）' };
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [xItem] }),
    versions: [{ ...i_VERSION, name: '发布版', version: '1.2.3', merge: {}, items: [{ itemId: xItem.id, commits: [] }],
      docs: { commitHash: '', files: f_docFiles, scopeFp: 'test-scope', scopeStale: false },
      review: { files: f_docReviewed }, docsMerge: null }],
    setup() {
      f_git(['init', '-b', 'main']);
      for (const name of f_docNames) liteFs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, name === 'AGENTS.md' ? AGENTS_BASE_DOC : name === 'README.md' ? README_BASE_DOC : f_baseDoc(name));
      f_git(['add', '--', ...f_docNames]);
      f_git(['commit', '-m', '基线提交']);
      f_git(['switch', '-c', 'dev']);
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/AGENTS.md`, AGENTS_X_DOC);
      f_git(['add', '--', 'AGENTS.md']);
      f_git(['commit', '-m', commits.xMessage]);
      commits.x = f_git(['rev-parse', 'HEAD']);
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, README_DOCS_DOC);
      f_git(['add', '--', 'README.md']);
      f_git(['commit', '-m', 'doc: 发布文档 BLD-20261207-001']);
      commits.docs = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'main']);
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/AGENTS.md`, AGENTS_MAIN_DOC);
      f_git(['add', '--', 'AGENTS.md']);
      f_git(['commit', '-m', commits.mainMessage]);
      commits.main = f_git(['rev-parse', 'HEAD']);
      f_git(['cherry-pick', commits.docs]);
      commits.replayed = f_git(['rev-parse', 'HEAD']);
      f_git(['switch', 'dev']);
      // 固定九份文档 mtime 为同一时点（见 FIXED_DOC_MTIME 说明）：消除夹具写盘顺序造成的
      // 基准变更误报，发布文档必检按审核记录正常求值。
      for (const name of f_docNames) liteFs.utimesSync(`${i_PROJECT_ROOT}/${name}`, FIXED_DOC_MTIME, FIXED_DOC_MTIME);
      const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
      version.items[0].commits = [commits.x];
      version.docs.commitHash = commits.docs;
      version.docsMerge = { commitHash: commits.docs, replayedHash: commits.replayed, mainSha: commits.replayed, mergedAt: '2026-12-08T00:00:00.000Z',
        replays: [{ itemId: 'docs', original: commits.docs, replayed: commits.replayed }],
        history: [{ commitHash: commits.docs, replayedHash: commits.replayed, mainSha: commits.replayed, mergedAt: '2026-12-08T00:00:00.000Z', replays: [{ itemId: 'docs', original: commits.docs, replayed: commits.replayed }] }] };
      liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(version));
    } });
  await f_mergeFromPage(f);
  const saved = await f_pollMergeSettled(f);

  // 预期 1：版本按已包含合并成功
  assert.equal(saved().status, 'merged', 'BUG-20261208-003 预期1：内容已在 main 的提交应按已包含合并成功');
  assert.ok(saved().items[0].mergedAt, 'BUG-20261208-003 预期1：条目应记录合并完成');
  // 预期 2：发布步执行检查通过——条目包含性核验认可已包含证据，出现「确认发布」
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]'), 'BUG-20261208-003 预期2：发布检查入口应可点').toBeVisible();
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo'), 'BUG-20261208-003 预期2：发布检查应通过并出现确认发布（不报「未包含在主分支」）').toHaveText('确认发布', { timeout: 30_000 });
  // 预期 3：运行记录预检通过（挑选条目与发布文档两项必检全过）
  const runsDir = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
  const runId = liteFs.readdirSync(runsDir)[0];
  assert.ok(runId, 'BUG-20261208-003 预期3：应创建发布运行记录');
  const run = JSON.parse(liteFs.readFileSync(`${runsDir}/${runId}/run.json`, 'utf8'));
  assert.equal(run.precheck?.ok, true, `BUG-20261208-003 预期3：发布预检应通过，实际：${JSON.stringify(run.precheck?.checks || null)}`);
});

// BUG-20261207-004 发布页流程数据缓慢（逐提交合并影响分析 + 共用忙碌标记）浏览器黑盒用例：
// 真实页面与生产前后端，环境边界使用 litenvi-node（lite 链，atb serve 装配）。观测面：
// 读 lite 子进程调用账本（liteChildProcess.t_calls）中 argv 带「分支..提交」范围的 git log——
// 那是逐提交合并影响分析（i_analyzePublishIsolation）的特征调用，每提交一次；预期
//（EXPECT-01/02/05）流程数据装配 GET /api/build/publish-plan 不再执行该分析，进入「文档与
// 翻译」页签、点「刷新」、并发多请求的范围 git log 计数均为 0；预期（EXPECT-03/04）
// 「⑤ 提交中…」只在文档提交请求在途显示，① 按钮启动期间有自己的进行中状态（经响应闸门
// 挂起 docs-summary/start 观察在途态）。EXPECT-06（/api/confirms 轮询停顿）为耗时类规格且
// 根因未归因，本轮豁免（理由见条目 test-cases.md）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
// 单号：BUG-20261207-004。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

import { i_openBuild, i_openDocuments, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_P = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// 内存 Git 同步执行（夹具播种用，与 build-merge-snapshot 同口径：main 基线 + dev 条目提交）
function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout.trim();
}

// 装配期 git 观测：自 before 快照起，读调用账本里「argv 带 A..B 范围的 git log」条目
//（逐提交合并影响分析特征，每提交一次）。账本由 openBoard 逐例清零，窗口快照不受前段污染。
function f_rangeLogsSince(before) {
  return liteChildProcess.t_calls().slice(before)
    .filter((call) => call.command === 'git'
      && Array.isArray(call.args) && call.args[0] === 'log'
      && call.args.some((a) => typeof a === 'string' && /^[^\s]+\.\.[^\s]*$/.test(a)))
    .map((call) => call.args.find((a) => typeof a === 'string' && a.includes('..')));
}

// 装配「已合并版本 + 3 个 done 条目（各 1 个 dev 提交，未并入 main）」：现状代码下任何
// 流程数据装配都会对 3 个提交各起一次 git log 范围读取（红灯的特征计数来源）。
async function f_openMergedWithCommits(t) {
  const items = [i_item(1, { status: 'done' }), i_item(2, { status: 'done' }), i_item(3, { status: 'done' })];
  const f = await i_openBuild(t, {
    git: false,
    ...i_boardData({ items, seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/baseline.txt`, '基线\n'); } }),
    versions: [{ ...i_VERSION, status: 'merged', merge: {}, items: items.map((it) => ({ itemId: it.id, commits: [] })) }],
    setup() {
      f_git(['init', '-b', 'main']);
      f_git(['add', '--', 'baseline.txt']);
      f_git(['commit', '-m', '基线']);
      f_git(['branch', 'dev']);
      f_git(['switch', 'dev']);
      const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
      for (let i = 0; i < items.length; i++) {
        liteFs.writeFileSync(`${i_PROJECT_ROOT}/feat-${i + 1}.txt`, `条目 ${i + 1}\n`);
        f_git(['add', '--', `feat-${i + 1}.txt`]);
        f_git(['commit', '-m', `feat: 条目 ${items[i].id}`]);
        version.items[i].commits = [f_git(['rev-parse', 'HEAD'])];
      }
      liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(version));
    },
  });
  return f;
}

/**
 * 场景：用户进入「文档与翻译」页签，流程数据装配不再逐提交做合并影响分析。
 * 输入：【文件】已合并版本关联 3 个条目提交；【Git】内存 main 基线 + dev 条目提交；【界面】点开文档页签。
 * 预期：装配期间零次范围 git log；页签就绪且五步按钮齐全。
 * 单号：BUG-20261207-004（EXPECT-01）。
 */
test('BUG-20261207-004 SC-01 进入文档页签装配不逐提交分析', async function test_SC01_进入文档页签装配不逐提交分析(t) {
  // 输入：【文件】已合并版本关联 3 个条目提交；【Git】内存 main 基线 + dev 条目提交；【界面】点开文档页签。
  const f = await f_openMergedWithCommits(t);
  const before = liteChildProcess.t_calls().length;
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await expect(f.page.locator('#bldDocLangs'), '文档页签应就绪（语言集控件可用）').toBeEnabled();
  const ranges = f_rangeLogsSince(before);
  // 预期 1：装配期间零次逐提交范围 git log（现状：3 个提交各起一次 → 红灯）
  assert.equal(ranges.length, 0, `进入文档页签的流程数据装配不应做逐提交合并影响分析，实测范围 git log ${ranges.length} 次：${JSON.stringify(ranges)}`);
  // 预期 2：页签就绪且五步按钮齐全（装配数据完整，拆分分析不缺功能）
  await expect(f.page.locator('[data-pf-summary]'), '① 按钮应随页签渲染').toBeVisible();
  await expect(f.page.locator('[data-pf-commit]'), '⑤ 按钮应随页签渲染').toBeVisible();
});

/**
 * 场景：直接请求流程数据装配接口（页面轮询、多开页面同口径），服务端不做逐提交分析。
 * 输入：【文件】已合并版本关联 3 个条目提交；【Git】同上；【接口】GET /api/build/publish-plan。
 * 预期：响应 200 且范围 git log 为零；文档四态清单仍在装配响应里。
 * 单号：BUG-20261207-004（EXPECT-02）。
 */
test('BUG-20261207-004 SC-02 流程数据装配接口零逐提交分析', async function test_SC02_流程数据装配接口零逐提交分析(t) {
  // 输入：【文件】已合并版本关联 3 个条目提交；【Git】同上；【接口】GET /api/build/publish-plan。
  const f = await f_openMergedWithCommits(t);
  const before = liteChildProcess.t_calls().length;
  const r = await f.environment.http.request('GET', `/api/build/publish-plan${f_P}&id=${i_VERSION.id}`);
  // 预期 1：接口 200，装配响应仍含文档页签渲染所需数据（四态清单不缺失）
  assert.equal(r.status, 200, `流程数据装配应 200：${JSON.stringify(r.json || r.text).slice(0, 300)}`);
  assert.ok(Array.isArray(r.json.docsFlow?.files) && r.json.docsFlow.files.length >= 5, `装配响应应仍含文档四态清单，实测 docsFlow.files：${JSON.stringify(r.json.docsFlow?.files?.length)}`);
  const ranges = f_rangeLogsSince(before);
  // 预期 2：接口内零次逐提交范围 git log（现状：分析随装配执行，3 个提交各一次 → 红灯）
  assert.equal(ranges.length, 0, `装配接口不应执行逐提交合并影响分析，实测范围 git log ${ranges.length} 次：${JSON.stringify(ranges)}`);
});

/**
 * 场景：点「① AI 总结」启动请求在途时，⑤ 按钮不得显示「提交中…」。
 * 输入：【文件】已合并版本五份默认语言文档；【界面】响应闸门挂起 docs-summary/start 后点 ①。
 * 预期：在途期间 ⑤ 保持静止/已提交态；释放后启动完成，⑤ 同样不处于提交中。
 * 单号：BUG-20261207-004（EXPECT-03）。
 */
test('BUG-20261207-004 SC-03 总结启动期间五步提交按钮不误显提交中', async function test_SC03_总结启动期间五步提交按钮不误显提交中(t) {
  // 输入：【文件】已合并版本五份默认语言文档；【界面】响应闸门挂起 docs-summary/start 后点 ①。
  const f = await i_openDocuments(t);
  const gate = Promise.withResolvers();
  const removeFault = f.environment.http.injectFault({ method: 'POST', path: '/api/build/docs-summary/start', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('[data-pf-summary]').click();
    await expect.poll(() => f.requests('POST', '/api/build/docs-summary/start').length, { message: 'SC-03 总结启动期间五步提交按钮不误显提交中：启动请求应已发出并在途（f.requests POST docs-summary/start 计数为 1）' }).toBe(1);
    // 预期 1：启动请求在途，⑤ 不出现「提交中…」（现状：共用忙碌标记投射到 ⑤ → 红灯）。
    // render 先于 fetch 发出，请求入账时 DOM 已是忙碌态文案；闸门保持下直接读值 + node:assert，
    // 红灯为断言失败（ERR_ASSERTION），不用自动重试掩盖瞬态。
    const commitText = String(await f.page.locator('[data-pf-commit]').textContent());
    assert.ok(!commitText.includes('提交中'), `总结启动在途 ⑤ 只认文档提交请求，不得显示提交中，实际文案：「${commitText}」`);
  } finally { gate.resolve(); removeFault(); }
  // 预期 2（正向控制）：释放后启动完成，① 进入既有「总结中 n/N」口径，⑤ 仍不处于提交中
  await expect(f.page.locator('[data-pf-summary]'), '启动成功后 ① 应进入总结中进度态').toContainText('总结中');
  await expect(f.page.locator('[data-pf-commit]'), '启动完成后 ⑤ 不得残留提交中文案').not.toContainText('提交中');
});

/**
 * 场景：点「① AI 总结」后按钮立即有自己的进行中状态，不被响应等待拖成无反馈。
 * 输入：【文件】已合并版本五份默认语言文档；【界面】响应闸门挂起 docs-summary/start 后点 ①。
 * 预期：在途期间按钮禁用且文案离开静止态「① AI 总结」；释放后显示「总结中 n/N」。
 * 单号：BUG-20261207-004（EXPECT-04）。
 */
test('BUG-20261207-004 SC-04 总结按钮启动期间显示自己的进行中状态', async function test_SC04_总结按钮启动期间显示自己的进行中状态(t) {
  // 输入：【文件】已合并版本五份默认语言文档；【界面】响应闸门挂起 docs-summary/start 后点 ①。
  const f = await i_openDocuments(t);
  const gate = Promise.withResolvers();
  const removeFault = f.environment.http.injectFault({ method: 'POST', path: '/api/build/docs-summary/start', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('[data-pf-summary]').click();
    await expect.poll(() => f.requests('POST', '/api/build/docs-summary/start').length, { message: 'SC-04 总结按钮启动期间显示自己的进行中状态：启动请求应已发出并在途（f.requests POST docs-summary/start 计数为 1）' }).toBe(1);
    // 预期 1：按钮禁用（既有单飞基线，正向控制；等待自动重试不参与本单红灯判定）
    await expect(f.page.locator('[data-pf-summary]'), '启动在途期间 ① 应禁用防重复').toBeDisabled();
    // 预期 2：文案离开静止态「① AI 总结」（现状：外观不变 → 红灯）。render 先于 fetch，请求
    // 入账时 DOM 已是忙碌态文案；直接读值 + node:assert，红灯为断言失败（ERR_ASSERTION）。
    const summaryText = String(await f.page.locator('[data-pf-summary]').textContent());
    assert.notEqual(summaryText.trim(), '① AI 总结', `启动在途 ① 应显示自己的进行中文案，不得保持静止态文案，实际文案：「${summaryText}」`);
  } finally { gate.resolve(); removeFault(); }
  // 预期 3（正向控制）：启动成功后回到既有「总结中 n/N」进度口径
  await expect(f.page.locator('[data-pf-summary]'), '启动成功后 ① 应进入总结中进度态').toContainText('总结中');
});

/**
 * 场景：点「刷新」重新拉流程数据，不触发逐提交合并影响分析。
 * 输入：【文件】已合并版本关联 3 个条目提交；【界面】文档页签就绪后点 data-pf-refresh。
 * 预期：刷新完成的 toast 出现，且刷新窗口内范围 git log 为零。
 * 单号：BUG-20261207-004（EXPECT-05）。
 */
test('BUG-20261207-004 SC-05 刷新按钮重新装配不逐提交分析', async function test_SC05_刷新按钮重新装配不逐提交分析(t) {
  // 输入：【文件】已合并版本关联 3 个条目提交；【界面】文档页签就绪后点刷新。
  const f = await f_openMergedWithCommits(t);
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="docs"]').click();
  await expect(f.page.locator('#bldDocLangs'), '文档页签应就绪（首次装配完成）').toBeEnabled();
  const before = liteChildProcess.t_calls().length;
  // 输入：点「刷新」重新拉全部文件内容与状态
  await f.page.locator('[data-pf-refresh]').click();
  await expect(f.page.locator('#toast'), '刷新完成应有明确反馈').toContainText('已刷新');
  const ranges = f_rangeLogsSince(before);
  // 预期：刷新装配零次逐提交范围 git log（现状：ensurePublishPlan(true) 再次逐提交分析 → 红灯）
  assert.equal(ranges.length, 0, `「刷新」的流程数据装配不应做逐提交合并影响分析，实测范围 git log ${ranges.length} 次：${JSON.stringify(ranges)}`);
});

/**
 * 场景：两个页面并发各发一次流程数据装配，不各自排逐提交分析。
 * 输入：【文件】已合并版本关联 3 个条目提交；【接口】并发两次 GET /api/build/publish-plan。
 * 预期：两请求均 200，窗口内范围 git log 总数为零（现状：两请求共 6 次 → 红灯）。
 * 单号：BUG-20261207-004（EXPECT-05）。
 */
test('BUG-20261207-004 SC-06 并发装配请求不各排逐提交分析', async function test_SC06_并发装配请求不各排逐提交分析(t) {
  // 输入：【文件】已合并版本关联 3 个条目提交；【接口】并发两次流程数据装配。
  const f = await f_openMergedWithCommits(t);
  const before = liteChildProcess.t_calls().length;
  const url = `/api/build/publish-plan${f_P}&id=${i_VERSION.id}`;
  const [r1, r2] = await Promise.all([
    f.environment.http.request('GET', url),
    f.environment.http.request('GET', url),
  ]);
  // 预期 1：两个并发装配请求都成功（页面多开不互相挤垮）
  assert.equal(r1.status, 200, `并发装配请求 1 应 200：${JSON.stringify(r1.json || {}).slice(0, 200)}`);
  assert.equal(r2.status, 200, `并发装配请求 2 应 200：${JSON.stringify(r2.json || {}).slice(0, 200)}`);
  const ranges = f_rangeLogsSince(before);
  // 预期 2：并发窗口内零次逐提交范围 git log（多开页面不得各排一个长分析）
  assert.equal(ranges.length, 0, `并发装配不应各排逐提交合并影响分析，实测范围 git log ${ranges.length} 次：${JSON.stringify(ranges)}`);
});

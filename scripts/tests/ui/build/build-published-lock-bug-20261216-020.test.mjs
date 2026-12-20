// BUG-20261216-020 已发布只读锁误锁全局操作与只读查看：真实页面黑盒用例，经 lite 链装配
// （spawn atb serve + 共享浏览器）。覆盖：选中已发布版本时「＋ 新建版本」可点、面板可输入
// 新版本号并创建成功（全局操作不受锁影响）；已发布版本下删除入口与发布按钮保持锁定（写锁
// 回归）；清单对比文件行可点开看差异、加载失败后重试按钮可用、条目「详情」跳转可打开抽屉
// （只读查看一并解锁，人工 2026-12-16 确认口径）。
// 实现前红灯：#bldNewBtn 被禁用、diff 行与详情按钮被禁用、新建面板输入被拦截（draft 不更新）。
// 2026-12-17 分析修订（夹具过期，实现不动）：REQ-20261216-018 SPEC-09 删除写死路径表后，
// 无 package.json / Package.swift 的项目三类只列手动添加，README 变更不再默认归类——SC-03
// 夹具补播种基线 package.json（无 files，回退 npm 默认 README*）使 README.md 文档变更成立。
// 2026-12-19 分析修订（随 BUG-20261218-021 锚点口径，断言不动）：SC-03 的已发布版本夹具补
// 发布锚点——播种发布运行账本（冻结发布前 main 提交）与版本标签 v2.0.2，版本记录带
// confirmedRunId。已发布版本的清单对比改按发布锚点还原，无锚点时页面提示无法还原而不是列出
// 实时差异；补锚点后本用例在前后两种实现下都成立。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 已发布版本的种子：已发布状态由服务端按确认态（release.confirmedAt，i_isReleased）推导并
// 覆盖回 /api/build/state 的 release.published——version.json 直接写 published 不生效。
const f_PUBLISHED_VERSION = {
  ...i_VERSION, version: '2.0.2', name: '示例版本',
  release: { confirmedAt: '2026-12-16T00:00:00.000Z' },
};
// SC-03 专用的发布运行编号与账本（生产形态 BPUB-UUID，路径与 build-store.f_publishRunOf 同源）。
const f_BPUB = 'BPUB-9c4e2f7a-1d3b-4c5a-8e6f-2b3c4d5e6f70';

// 等详情区渲染落定：首屏 loading（.rel-loading）结束后 .rel-detail 才出现，立即读取型断言
// 前必须先等就绪，否则与 loading 态竞争（沿用 release-info-tabs 既有口径）。
async function f_waitDetailReady(f) {
  await f.page.locator('#buildView .rel-detail').waitFor();
}

// 等视图文本包含指定片段（异步渲染落定窗口）。
async function f_expectViewText(f, fragment, message) {
  await expect.poll(async () => (await f.page.locator('#buildView').innerText()).includes(fragment), { message }).toBe(true);
}

/** 场景：看板只有一条已发布版本且被默认选中，「＋ 新建版本」是全局操作，不受该版本是否已发布影响。
 * 输入：【数据】一条已发布版本（release.published，2.0.2）；【操作】点「＋ 新建版本」开面板，
 * 把版本号改为 9.9.9 后点「创建版本计划」。
 * 预期 1：按钮可点、面板出现（版本号输入框与创建按钮可见）——修复前按钮被只读锁禁用。
 * 预期 2：创建请求按输入的 9.9.9 发出（修复前输入事件被拦截、draft 停留在自动建议的 2.0.3），
 * 创建成功后版本页签出现 9.9.9。
 * 单号：BUG-20261216-020
 */
test('SC-01 已发布版本选中时新建版本可点可建', async function testNewVersionUsableWhenPublishedSelected(t) {
  const f = await i_openBuild(t, { versions: [f_PUBLISHED_VERSION] });
  await f_waitDetailReady(f);
  // 基线：当前选中的确实是已发布版本（详情状态徽标「已发布」）
  await f_expectViewText(f, '已发布', '基线：详情区应显示「已发布」状态徽标');
  // 预期 1：新建按钮可点，点击后面板出现
  const newBtn = f.page.locator('#bldNewBtn');
  await expect(newBtn, '「＋ 新建版本」不应被已发布只读锁禁用').toBeEnabled();
  await newBtn.click();
  const input = f.page.locator('#bldNewVersion');
  await expect(input, '点「＋ 新建版本」应打开新建面板（版本号输入框可见）').toBeVisible();
  await expect(f.page.locator('#bldCreateBtn'), '新建面板应显示「创建版本计划」按钮').toBeVisible();
  // 预期 2：面板输入生效并按输入创建（输入事件不得被只读锁拦截）
  await input.fill('9.9.9');
  await f.page.locator('#bldCreateBtn').click();
  await expect.poll(() => f.requests('POST', '/api/build/version').length, { message: '点「创建版本计划」应发出创建请求' }).toBe(1);
  const sent = JSON.parse(f.requests('POST', '/api/build/version')[0].body);
  assert.equal(sent.version, '9.9.9', `创建请求应携带输入的版本号 9.9.9，实得：${sent.version}`);
  await f_expectViewText(f, '9.9.9', '创建成功后版本页签应出现新版本号 9.9.9');
});

/** 场景：已发布版本的写操作仍被锁定（回归）——删除入口与发布按钮禁用，用户不可点。
 * 输入：【数据】一条已发布版本且被选中；【操作】读详情头部删除入口形态，切到发布页签读发布按钮形态。
 * 预期 1：删除入口禁用且提示「已发布」（渲染态自带禁用，title 来自只读锁口径）。
 * 预期 2：发布按钮禁用且文案保持「发布」（未进入启动态）——只锁查看与全局操作，写锁不动。
 * 单号：BUG-20261216-020
 */
test('SC-02 已发布版本的删除与发布保持锁定', async function testWriteControlsStayLocked(t) {
  const f = await i_openBuild(t, { versions: [f_PUBLISHED_VERSION] });
  await f_waitDetailReady(f);
  // 预期 1：删除入口禁用
  const del = f.page.locator('[data-ver-delete]');
  await expect(del, '已发布版本的删除入口应保持禁用').toBeDisabled();
  await expect(del, '已发布版本删除入口的提示应说明只读原因').toHaveAttribute('title', /已发布/);
  // 预期 2：发布按钮禁用（用户不可点；文案保持「发布」无启动态变化）
  await f.page.locator('[data-step="release"]').click();
  const start = f.page.locator('[data-rel-start]');
  await expect(start, '已发布版本的发布按钮应保持禁用').toBeDisabled();
  await expect(start, '已发布版本发布按钮文案应保持「发布」（未进入启动态）').toHaveText('发布');
});

/** 场景：已发布版本的清单对比是只读查看，文件行可点选在右栏看具体内容差异。
 * 输入：【数据】一条已发布版本且被选中；基线播种 package.json（REQ-20261216-018 SPEC-09 后
 * 无清单文件的项目三类只列手动添加，播种后 README* 回退名单生效），dev 相对 main 改了
 * README.md（夹具提交）；【操作】切到「清单对比」页签，等对比行渲染后点选 README.md 行。
 * 预期 1：文件行可点（不被只读锁禁用）。
 * 预期 2：点选后文件行标记选中（aria-selected=true），右栏差异详情出现且包含 dev 侧新内容
 * ——修复前按钮禁用、点击无效果。交互口径随 REQ-20261216-016 的左右分栏改版同步修订：
 * 文件行由「行内展开」改为「点选后在右栏看差异」，选中态用 aria-selected 标记。
 * 修订（2026-12-17 分析轮）：夹具补播种基线 package.json——018 SPEC-09 删除写死路径表后
 * README 变更不再默认归类（项目无 package.json / Package.swift 时三类只列手动添加），原夹具
 * 对比行为空、用例等待超时；播种后 README.md 按回退名单进文档变更，场景成立。
 * 修订（2026-12-19 分析轮，BUG-20261218-021 锚点口径，断言不动）：已发布版本清单对比改按
 * 发布锚点还原——夹具补播种发布运行账本（冻结发布前 main 提交）与版本标签 v2.0.2，版本记录
 * 带 confirmedRunId，使锚点可解析；不快进 main，README 文档变更在新旧两种口径下都成立。
 * 单号：BUG-20261216-020
 */
test('SC-03 已发布版本的清单对比行可点开看差异', async function testDiffRowClickableWhenPublished(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...f_PUBLISHED_VERSION, release: { confirmedAt: '2026-12-16T00:00:00.000Z', confirmedRunId: f_BPUB } }],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'lock-demo', version: '1.0.0' }, null, 2)}\n`);
    },
    async setup(env) {
      // 发布锚点：先记发布前 main 提交，README 变更提交到 dev 后打版本标签并播种发布运行账本
      const mainSha = env.git.i_run(['rev-parse', 'refs/heads/main']).stdout.trim();
      const devSha = env.git.i_run(['rev-parse', 'refs/heads/dev']).stdout.trim();
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n发布范围内的文档更新\n');
      assert.equal(env.git.i_run(['add', '--', 'README.md']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'docs: dev 文档变更 BUG-20261216-020']).status, 0, '夹具应实际提交到 dev');
      const releasedSha = env.git.i_run(['rev-parse', 'refs/heads/dev']).stdout.trim();
      assert.equal(env.git.i_run(['tag', 'v2.0.2', releasedSha]).status, 0, '夹具应打版本标签 v2.0.2');
      env.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${f_BPUB}/run.json`, JSON.stringify({
        id: f_BPUB, bldId: i_VERSION.id, productId: 'project', bldName: '示例版本', version: '2.0.2',
        status: 'succeeded', createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z', logs: [],
        frozen: { mainBranch: 'main', mainSha, devSha, version: '2.0.2', items: [] },
        steps: [{ key: 'released', status: 'done', label: '版本计划置为已发布' }],
      }));
    },
  });
  await f_waitDetailReady(f);
  await f.page.locator('[data-step="diff"]').click();
  const row = f.page.locator('[data-diff-file]');
  await row.waitFor();
  // 预期 1：文件行可点
  await expect(row, '已发布版本的清单对比行不应被只读锁禁用').toBeEnabled();
  // 输入：点选 README.md 行
  await row.click();
  // 预期 2：点选后行标记选中态，右栏差异详情出现且含 dev 侧新内容
  await expect(row, '点选的文件行应标记 aria-selected=true').toHaveAttribute('aria-selected', 'true');
  const detailBody = f.page.locator('.bld-diff-detail');
  await expect(detailBody, '点选后应在右栏展示具体内容差异').toBeVisible();
  await expect(detailBody, '差异详情应包含 dev 侧的新内容').toContainText('发布范围内的文档更新');
});

/** 场景：已发布版本下只读查看入口可用——清单对比加载失败后的「重试」与条目「详情」跳转。
 * 输入：【数据】一条已发布版本（固化条目清单含 REQ-20261001-001）且被选中，看板播种该条目；
 * 清单对比接口被注入 500；【操作】切到「清单对比」页签点重试，再切到「需求和 Bug」页签点条目「详情」。
 * 预期 1：重试按钮可点，点击后重新发出清单对比请求（修复前禁用、点击无效果）。
 * 预期 2：「详情」按钮可点，点击后打开该条目详情抽屉（修复前禁用）。
 * 单号：BUG-20261216-020
 */
test('SC-04 已发布版本的重试与条目跳转可用', async function testRetryAndGotoItemUsableWhenPublished(t) {
  const f = await i_openBuild(t, {
    versions: [{ ...f_PUBLISHED_VERSION, items: [{ itemId: 'REQ-20261001-001', title: '示例条目' }] }],
    ...i_boardData({ items: [i_item(1)] }),
    faults: [{ method: 'GET', path: '/api/build/release-diff', phase: 'response', status: 500, error: '闸门注入的清单对比失败' }],
  });
  await f_waitDetailReady(f);
  // 预期 1：清单对比失败后重试按钮可点、点击重新发请求
  await f.page.locator('[data-step="diff"]').click();
  const retry = f.page.locator('[data-diff-retry]');
  await retry.waitFor();
  await expect(retry, '清单对比重试按钮不应被只读锁禁用').toBeEnabled();
  await expect(f.page.locator('.rel-form-err'), '注入失败后应显示失败原因').toContainText('闸门注入的清单对比失败');
  const before = f.requests('GET', '/api/build/release-diff').length;
  await retry.click();
  await expect.poll(() => f.requests('GET', '/api/build/release-diff').length, { message: '点重试应重新发出清单对比请求' }).toBeGreaterThan(before);
  // 预期 2：条目「详情」可点，点击打开条目详情抽屉
  await f.page.locator('[data-step="items"]').click();
  const goto = f.page.locator('[data-goto-item="REQ-20261001-001"]');
  await goto.waitFor();
  await expect(goto, '已发布版本的条目「详情」按钮不应被只读锁禁用').toBeEnabled();
  await goto.click();
  await expect(f.page.locator('#drawer .cid').first(), '点「详情」应打开该条目的详情抽屉').toHaveText('REQ-20261001-001', { timeout: 10_000 });
});

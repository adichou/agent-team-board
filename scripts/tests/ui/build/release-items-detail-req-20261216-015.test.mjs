// REQ-20261216-015 版本计划「需求和 Bug」页签的条目详情可点开（真实页面黑盒用例，lite 链装配）。
// 覆盖 README 规格：SPEC-01（未发布与已发布版本计划的条目「详情」按钮都可点击，点开该条目的
// 详情抽屉——已发布只读锁不禁用查看入口）、SPEC-02（详情指向的条目已删除时沿用既有「找不到」
// 提示，抽屉保持关闭）。实现前红灯：未发布版本点「详情」无任何反应（前端动作链路断裂）、
// 已发布版本「详情」按钮被只读锁禁用灰化。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_T0 = '2026-10-01T08:00:00.000Z';
const f_BUG_ID = 'BUG-20261001-002';
// 已发布版本的固化条目清单（runtime/builds/versions/<id>/items.json）里的行形状与发布成功落盘一致。
const f_FIXED_ITEMS = [
  { itemId: 'REQ-20261001-001', title: '需求 1', commit: '01'.repeat(20), commits: ['01'.repeat(20)] },
  { itemId: f_BUG_ID, title: '自动提的超时用例', commit: '02'.repeat(20), commits: ['02'.repeat(20)] },
];

// 读某元素可见文字（空白归一）；元素不唯一或不存在返回 null，由用例断言结论。
async function f_text(locator) {
  if ((await locator.count()) !== 1) return null;
  return (await locator.innerText()).replace(/\s+/g, ' ').trim();
}

// 尽力等待一个可观察条件（最多 2 秒）；等不到不抛错，交给随后的断言给结论——
// 行为未实现时得到的是断言红灯（ERR_ASSERTION）而不是等待超时。
async function f_tryWait(locator) {
  await locator.waitFor({ timeout: 2_000 }).catch(() => { void 0; /* 等不到：由断言报告 */ });
}

// 条目详情抽屉是否已打开（打开时 #drawer 带 has-item 且渲染了标题行；加载中无标题不算打开）。
async function f_drawerOpen(f) {
  const cls = await f.page.locator('#drawer').getAttribute('class');
  return cls.includes('has-item') && (await f.page.locator('#drawer .drawer-title-row h2').count()) > 0;
}

// 私有：播种一条已发布版本（确认账 + succeeded 发布运行 + 固化 items.json），使其命中
// 已发布只读锁（release.published=true）且条目清单读固化文件——只写初始条件，页面行为由生产代码产生。
function f_seedPublishedVersion(fs, itemRows) {
  const bpub = 'BPUB-20261001-001';
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${bpub}`, { recursive: true });
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${bpub}/run.json`, JSON.stringify({
    id: bpub, status: 'succeeded', bldId: i_VERSION.id, version: '2.0.2', createdAt: f_T0, finishedAt: f_T0,
  }));
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${i_VERSION.id}/items.json`, JSON.stringify({ items: itemRows }));
}

/** 场景：未发布版本计划「需求和 Bug」页签里点条目行的「详情」应打开该条目的详情抽屉（SPEC-01）。
 * 输入：【数据】版本计划 2.0.2（未发布），看板有一条已合入条目（已上报 + 归属提交真实落在 dev）；
 * 【操作】打开发布模块 → 版本页签 → 「需求和 Bug」页签 → 点该条目行的「详情」。
 * 预期 1：页签列出该条目行，「详情」按钮存在且可点。
 * 预期 2：点击后切到需求看板并弹出这条条目的详情抽屉（编号与标题对得上），不新开浏览器页签。
 * 单号：REQ-20261216-015
 */
test('SC-01 未发布版本点详情打开条目详情抽屉', async function testDraftVersionDetailOpensDrawer(t) {
  // 输入：未发布版本 + 已合入条目（开发中且已上报，归属提交真实提交到 dev）
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2' }],
    ...i_boardData({ items: [i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })] }),
    async setup(env) {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature.txt`, '需求已合回 dev\n');
      assert.equal(env.git.i_run(['add', '--', 'feature.txt']).status, 0, '夹具应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: 需求实现 REQ-20261001-001']).status, 0, '已合入条目归属提交应落在 dev');
    },
  });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('#buildView .rel-detail').waitFor();
  await f.page.locator('[data-step="items"]').click();
  // 预期 1：条目行列出、「详情」按钮可点（先等行渲染落定再断言）
  const row = f.page.locator('[data-row-item="REQ-20261001-001"]');
  await f_tryWait(row);
  assert.equal(await row.count(), 1, '未发布版本的「需求和 Bug」页签应列出已合入条目行');
  const btn = row.locator('[data-goto-item="REQ-20261001-001"]');
  assert.equal(await btn.count(), 1, '条目行应带「详情」按钮');
  assert.equal(await btn.isEnabled(), true, '未发布版本的「详情」按钮应可点击');
  assert.equal(await f_drawerOpen(f), false, '操作前条目详情抽屉未打开');
  const pagesBefore = f.context.pages().length;
  // 输入：点「详情」
  await btn.click();
  await f_tryWait(f.page.locator('#drawer .drawer-title-row h2', { hasText: '需求 1' }));
  // 预期 2：切到需求看板并弹出这条条目的详情抽屉；不新开页签（红灯点：当前点击无任何反应）
  assert.equal(await f_drawerOpen(f), true, '点「详情」应打开该条目的详情抽屉（当前点击无任何反应）');
  assert.equal(await f_text(f.page.locator('#drawer .card-top .cid').first()), 'REQ-20261001-001', '详情抽屉打开的应是这条条目');
  assert.equal(await f_text(f.page.locator('#drawer .drawer-title-row h2')), '需求 1', '详情抽屉标题应是这条条目的标题');
  assert.equal(await f.page.locator('#reqView').isVisible(), true, '打开详情后应切到需求看板');
  assert.equal(f.context.pages().length, pagesBefore, '点「详情」不应新开浏览器页签');
});

/** 场景：已发布版本计划的条目「详情」不被已发布只读锁禁用，点击照常打开详情抽屉（SPEC-01）。
 * 输入：【数据】版本计划 2.0.2 已发布（确认账 + succeeded 发布运行 + 固化 items.json 含一条需求与
 * 一条 Bug），两条条目都在看板存在；【操作】打开发布模块 → 已发布版本 → 「需求和 Bug」页签，
 * 分别点需求行与 Bug 行的「详情」。
 * 预期 1：需求行与 Bug 行的「详情」按钮都可点，悬停说明仍是「点开条目详情」（不是只读锁文案）。
 * 预期 2：点需求行打开需求详情；点 Bug 行打开 Bug 详情（编号与标题各自对得上）。
 * 单号：REQ-20261216-015
 */
test('SC-02 已发布版本详情不被只读锁禁用且点击打开详情', async function testPublishedVersionDetailStaysClickable(t) {
  // 输入：已发布版本（固化清单含需求与 Bug 各一条），两条条目都在看板存在
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2', release: { confirmedAt: f_T0, confirmedRunId: 'BPUB-20261001-001' } }],
    ...i_boardData({
      items: [
        i_item(1),
        i_item(2, { type: 'bug', id: f_BUG_ID, title: '自动提的超时用例' }),
      ],
      seed: (fs) => f_seedPublishedVersion(fs, f_FIXED_ITEMS),
    }),
  });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('#buildView .rel-detail').waitFor();
  await f.page.locator('[data-step="items"]').click();
  const reqRow = f.page.locator('[data-row-item="REQ-20261001-001"]');
  const bugRow = f.page.locator(`[data-row-item="${f_BUG_ID}"]`);
  await f_tryWait(reqRow);
  assert.equal(await reqRow.count(), 1, '已发布版本的条目清单应列出固化清单里的需求行');
  assert.equal(await bugRow.count(), 1, '已发布版本的条目清单应列出固化清单里的 Bug 行');
  // 预期 1：两行「详情」都可点，悬停说明不是只读锁文案（红灯点：当前被锁禁用灰化）
  const reqBtn = reqRow.locator('[data-goto-item="REQ-20261001-001"]');
  const bugBtn = bugRow.locator(`[data-goto-item="${f_BUG_ID}"]`);
  assert.equal(await reqBtn.isEnabled(), true, '已发布版本需求行的「详情」不应被只读锁禁用（查看详情不是修改版本计划）');
  assert.equal(await bugBtn.isEnabled(), true, '已发布版本 Bug 行的「详情」不应被只读锁禁用（查看详情不是修改版本计划）');
  assert.equal((await reqBtn.getAttribute('title'))?.includes('已发布，版本计划仅可查看'), false, '「详情」悬停说明不应是已发布只读锁文案');
  assert.equal(await f_drawerOpen(f), false, '操作前条目详情抽屉未打开');
  // 预期 2-1：点需求行打开需求详情
  await reqBtn.click();
  await f_tryWait(f.page.locator('#drawer .drawer-title-row h2', { hasText: '需求 1' }));
  assert.equal(await f_drawerOpen(f), true, '点需求行「详情」应打开需求详情抽屉');
  assert.equal(await f_text(f.page.locator('#drawer .card-top .cid').first()), 'REQ-20261001-001', '详情抽屉打开的应是这条需求');
  // 输入：回到发布模块，点 Bug 行的「详情」
  await f.page.getByRole('button', { name: '发布', exact: true }).click();
  await f.page.locator('#buildView .rel-detail').waitFor();
  const bugBtnAgain = f.page.locator(`[data-row-item="${f_BUG_ID}"] [data-goto-item]`);
  await f_tryWait(bugBtnAgain);
  await bugBtnAgain.click();
  await f_tryWait(f.page.locator('#drawer .drawer-title-row h2', { hasText: '自动提的超时用例' }));
  // 预期 2-2：点 Bug 行打开 Bug 详情
  assert.equal(await f_drawerOpen(f), true, '点 Bug 行「详情」应打开 Bug 详情抽屉');
  assert.equal(await f_text(f.page.locator('#drawer .card-top .cid').first()), f_BUG_ID, '详情抽屉打开的应是这条 Bug');
  assert.equal(await f_text(f.page.locator('#drawer .drawer-title-row h2')), '自动提的超时用例', '详情抽屉标题应是这条 Bug 的标题');
});

/** 场景：固化清单里的条目已被删除时，点「详情」沿用既有「找不到」提示且抽屉保持关闭（SPEC-02）。
 * 输入：【数据】版本计划 2.0.2 已发布，固化 items.json 引用 REQ-20261001-009，看板里没有这条条目；
 * 【操作】打开发布模块 → 「需求和 Bug」页签 → 点该行的「详情」。
 * 预期 1：提示「找不到 REQ-20261001-009（可用 atb list 查看全部条目）」。
 * 预期 2：详情抽屉保持关闭（无标题行），需求看板可见，页面照常可用。
 * 单号：REQ-20261216-015
 */
test('SC-03 已删除条目的详情提示找不到且抽屉保持关闭', async function testMissingItemDetailShowsNotFound(t) {
  // 输入：已发布版本，固化清单引用看板里已不存在的条目
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2', release: { confirmedAt: f_T0, confirmedRunId: 'BPUB-20261001-001' } }],
    seed: (fs) => f_seedPublishedVersion(fs, [{ itemId: 'REQ-20261001-009', title: '已被删除的需求', commit: '03'.repeat(20), commits: ['03'.repeat(20)] }]),
  });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('#buildView .rel-detail').waitFor();
  await f.page.locator('[data-step="items"]').click();
  const row = f.page.locator('[data-row-item="REQ-20261001-009"]');
  await f_tryWait(row);
  assert.equal(await row.count(), 1, '条目清单应列出固化清单里的行（即使条目已不存在）');
  // 基线：按钮可点（先钉住只读锁不拦查看）、抽屉未打开、没有提示在显示
  const btn = row.locator('[data-goto-item="REQ-20261001-009"]');
  assert.equal(await btn.isEnabled(), true, '「详情」是查看入口，不应被已发布只读锁禁用');
  assert.equal(await f_drawerOpen(f), false, '操作前条目详情抽屉未打开');
  assert.equal(await f.page.locator('#toast').isVisible(), false, '操作前没有提示在显示');
  // 输入：点「详情」
  await btn.click();
  await f_tryWait(f.page.locator('#toast:not(.hidden)'));
  // 预期 1：沿用既有「找不到」提示（红灯点：当前点击无任何反应，提示不出现）
  const toast = await f_text(f.page.locator('#toast'));
  assert.equal(toast?.includes('找不到 REQ-20261001-009（可用 atb list 查看全部条目）'), true, `点已删除条目的「详情」应提示找不到该编号：${toast}`);
  // 预期 2：抽屉保持关闭，页面照常可用
  assert.equal(await f_drawerOpen(f), false, '打开失败时详情抽屉应保持关闭');
  assert.equal(await f.page.locator('#reqView').isVisible(), true, '打开失败后页面照常可用（需求看板可见）');
});

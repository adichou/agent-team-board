import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteServer from 'litenvi-node/lite-server.mjs';
import { i_boardData, i_item, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem, i_row, i_SEL, i_pausePageClock } from '../../lib/req-selectors.mjs'; // REQ-20261208-006：统一入口随本单加入

const f_commitPath = '/api/commit/item-status';

/** 场景：关闭默认展开，按需读取，且收起时隐藏真实 Git 提交号。
 * 输入：【数据】已完成条目 + 一条主题带单号的 Git 关联提交；【界面】切到已完成档打开该条目
 * 详情，点「提交状态」展开、再点收起。
 * 预期：打开详情不额外读取提交状态；展开才发起读取并显示真实提交号；收起后再点可重新展开；
 * 展开与收起不改写 Git 历史。
 * 单号：REQ-20261130-005。 */
test('SC-01 打开详情无查询，展开关联提交', async function testCommitDetailsLoadOnDemand(t) {
  // 输入：已完成条目和主题带单号的一条 Git 提交。
  const item = i_item(1, { status: 'done' });
  const f = await i_openReqBoard(t, i_boardData({ git: false, items: [item], async setup(env) {
    await env.git.i_run(['init', '-b', 'main']);
    await env.git.i_run(['commit', '--only', '-m', `feat: 交付 ${item.id}`, '--', `agent-team-board/data/requirements/${item.id}/README.md`]);
  } }));
  const commits = f.environment.git.i_log();
  const hash = commits[0]?.hash;
  assert.ok(hash, '内存仓库须有一条关联提交');
  // SPEC-02（REQ-20261211-009）：提交状态只在已完成 / 待测试两档拉取，默认「待接受」档不拉取
  // ——先切到已完成档（切档立即拉取一次）再等首轮提交状态查询回 200；原「默认档等首轮查询」
  // 与 SPEC-02 冲突（等不到），其余断言保持
  await i_lane(f, 'done');
  await expect.poll(() => f.requests('GET', f_commitPath).at(-1)?.serverResponse?.status, { message: '切到已完成档先完成首轮提交状态查询' }).toBe(200);
  await i_pausePageClock(t, f); // REQ-20261208-006：时钟经统一入口安装并暂停，随例恢复
  const beforeOpen = f.requests('GET', f_commitPath).length;
  await i_openItem(f, item.id);
  const drawer = f.page.locator(i_SEL.drawer);
  const toggle = drawer.getByText('提交状态', { exact: true });
  const short = drawer.getByText(hash.slice(0, 5), { exact: true });
  await expect(toggle, '详情保留提交状态入口').toBeVisible();
  assert.equal(await short.isVisible(), false, '打开详情时关联提交号默认隐藏');
  assert.equal(f.requests('GET', f_commitPath).length, beforeOpen, '打开详情不得额外读取 Git 提交状态');

  await toggle.click();
  await expect.poll(() => f.requests('GET', f_commitPath).length, { message: '主动展开才发起读取' }).toBeGreaterThan(beforeOpen);
  await expect(short, '展开后展示真实关联提交号').toBeVisible();
  await toggle.click();
  await expect(short, '再次点击可收起提交号').toBeHidden();
  assert.deepEqual(f.environment.git.i_log(), commits, '展开和收起不得改写 Git 历史');
});

/** 场景：按需读取失败后在详情内重试，恢复正常空态。
 * 输入：【数据】已完成条目无关联提交；【接口】提交状态查询首轮回 503 故障（一次性）；【界面】
 * 打开详情点「提交状态」展开，失败后点「重试读取」。
 * 预期：失败时详情内展示失败提示；重试重新发起读取并按真实索引显示「未提交」空态；查询与
 * 重试均不写入条目。
 * 单号：REQ-20261130-005。 */
test('SC-02 展开查询失败，重试后显示空状态', async function testExpandedCommitDetailsCanRetry(t) {
  // 输入：完成条目无关联提交，详情打开后注入一次读取故障。
  const item = i_item(1, { status: 'done' });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  await i_lane(f, 'done');
  await expect(i_row(f, item.id), '列表正常装载并呈现未提交基线').toContainText('未提交');
  await i_pausePageClock(t, f); // REQ-20261208-006：时钟经统一入口安装并暂停，随例恢复
  await i_openItem(f, item.id);
  const drawer = f.page.locator(i_SEL.drawer);
  const clearFault = liteServer.t_inject({ method: 'GET', path: f_commitPath, status: 503, body: { error: '提交查询故障' }, once: true });
  try {
    await drawer.getByText('提交状态', { exact: true }).click();
    const failed = drawer.getByText('提交状态加载失败', { exact: true });
    const empty = drawer.getByText('未提交', { exact: true });
    await expect(failed.or(empty).first(), '等待读取错误反馈或当前显示的空态').toBeVisible();
    assert.equal(await failed.isVisible(), true, '展开查询失败时详情内展示失败提示');
    const beforeRetry = f.requests('GET', f_commitPath).length;
    await drawer.getByRole('button', { name: '重试读取', exact: true }).click();
    await expect.poll(() => f.requests('GET', f_commitPath).length, { message: '点击重试重新发起读取' }).toBeGreaterThan(beforeRetry);
    await expect(drawer, '重试成功后按真实索引显示未提交').toContainText('未提交');
    assert.equal(f.requests('POST', /./).length, 0, '查询和重试均不得写入条目');
  } finally {
    clearFault();
  }
});

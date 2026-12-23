// BUG-20261205-004 中文筛选档「待接受」切英文再切回后变成「等待中」：词典里多条中文译成同一个英文
//（如「待接受」「等待中」都是 Pending），切回中文按英文反查时分不清原来是谁。修复后切回中文优先取回
// 翻译时记下的原文，没有记录或记录过期时才退回词典反查。
// 真实页面 + 生产前后端，环境边界使用 litenvi-node（lite 链，经 i_openBoard 装配）。本文件补的是
// 既有 SC-SITE-I18N-01（一次往返、只看第一档）之外的路径：全部档位、多次往返、英文态下界面重渲染 /
// 刷新后再切回、空看板、连续点击，以及记录过期时的兜底和整组同值词条。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';
import { i_openBatchMenu, i_row, i_SEL } from '../../lib/req-selectors.mjs';

// 一个档位各一条条目：待接受 / 已接受 / 已计划；开发中 = 进行中未上报；已合入 = merged（REQ-20261215-003）；已完成
function f_sixItems() {
  const at = '2026-10-02T08:00:00.000Z';
  return [
    i_item(1),
    i_item(2, { status: 'accepted' }),
    i_item(3, { status: 'planned' }),
    i_item(4, { status: 'in-progress' }),
    i_item(5, { status: 'merged', agentCompletedAt: at }),
    i_item(6, { status: 'done' }),
  ];
}

// 筛选档可见文字（空白归一化）：档名与计数是两个盒子，按可见文字读会夹换行，这里统一压成单空格
async function f_chipTexts(page) {
  return page.locator('#filterBar .filter-chip').evaluateAll(els => els.map(el => el.textContent.replace(/\s+/g, ' ').trim()));
}

// 当前选中的档位（data-filter）
const f_activeChip = page => page.locator('#filterBar .filter-chip.active').getAttribute('data-filter');

/** 场景：六个筛选档各有一条条目，中英往返一次后逐档还原——不只「待接受」一档，档位顺序与计数不变。
 * 输入：【数据】六个档位各一条条目；【界面】中文打开切英文再切回，逐档读文案。
 * 预期：英文六档译文正确；切回中文六档逐档还原、顺序与计数不变。
 * 单号：BUG-20261205-004。 */
test('SC-BUG-004-02 六档筛选档往返逐档还原', async function test_SixFilterChipsRoundTrip(t) {
  // 输入：六个档位各一条条目，中文打开
  const f = await i_openBoard(t, i_boardData({ items: f_sixItems() }));
  // 预期 1：初始中文——六档顺序、档名、计数
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 1', '已计划 1', '开发中 1', '已合入 1', '已完成 1'],
    'BUG-20261205-004 SC-02：初始中文六档文案（REQ-20261215-003 第六档为已合入）');
  // 输入：切英文
  await f.page.locator('#btnLang').click();
  // 预期 2：英文六档
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-02：应切到英文').toHaveText('中');
  assert.deepEqual(await f_chipTexts(f.page), ['Pending 1', 'Accepted 1', 'Planned 1', 'Developing 1', 'Merged 1', 'Done 1'],
    'BUG-20261205-004 SC-02：英文六档文案（REQ-20261215-003 第六档为已合入）');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：六档全部恢复中文原文，计数不变
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-02：应切回中文').toHaveText('EN');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 1', '已计划 1', '开发中 1', '已合入 1', '已完成 1'],
    'BUG-20261205-004 SC-02：切回中文后六档应逐档还原');
});

/** 场景：中英连续往返三次——第二次起原文记录已被取走并重新记下，往返多次不退化成「等待中」。
 * 输入：【数据】一条待接受条目；【界面】连续三次中英往返，每轮核对筛选档文案。
 * 预期：每轮英文为 Pending 1、切回中文仍是待接受 1（不退化）。
 * 单号：BUG-20261205-004。 */
test('SC-BUG-004-03 连续三次往返筛选档不退化', async function test_ThreeRoundTripsKeepChip(t) {
  // 输入：一条待接受条目，中文打开
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  const chip = f.page.locator('#filterBar .filter-chip').first();
  assert.equal((await chip.textContent()).replace(/\s+/g, ' ').trim(), '待接受 1', 'BUG-20261205-004 SC-03：初始中文');
  for (let round = 1; round <= 3; round++) {
    // 输入：切英文
    await f.page.locator('#btnLang').click();
    // 预期 1：第 N 轮英文为 Pending 1
    await expect(f.page.locator('#btnLang'), `BUG-20261205-004 SC-03：第 ${round} 轮应切到英文`).toHaveText('中');
    assert.equal((await chip.textContent()).replace(/\s+/g, ' ').trim(), 'Pending 1',
      `BUG-20261205-004 SC-03：第 ${round} 轮英文筛选档`);
    // 输入：切回中文
    await f.page.locator('#btnLang').click();
    // 预期 2：第 N 轮切回中文仍是待接受 1
    await expect(f.page.locator('#btnLang'), `BUG-20261205-004 SC-03：第 ${round} 轮应切回中文`).toHaveText('EN');
    assert.equal((await chip.textContent()).replace(/\s+/g, ' ').trim(), '待接受 1',
      `BUG-20261205-004 SC-03：第 ${round} 轮切回中文筛选档`);
  }
});

/** 场景：英文态下点另一个筛选档，筛选条整块重建（新的界面节点，原文记录要重新建立）后再切回中文，
 * 「待接受」档仍是原文，选中档保持。
 * 输入：【界面】切英文后点「已接受」档（筛选条整块重建）再切回中文。
 * 预期：重渲染过的筛选条逐档还原、选中档保持。
 * 单号：BUG-20261205-004。 */
test('SC-BUG-004-04 英文态重渲染筛选条后切回仍还原', async function test_RerenderInEnglishThenRestore(t) {
  // 输入：待接受、已接受各一条，中文打开后切英文
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1), i_item(2, { status: 'accepted' })] }));
  await f.page.locator('#btnLang').click();
  // 预期 1：英文两档
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-04：应切到英文').toHaveText('中');
  assert.deepEqual(await f_chipTexts(f.page), ['Pending 1', 'Accepted 1', 'Planned 0', 'Developing 0', 'Merged 0', 'Done 0'],
    'BUG-20261205-004 SC-04：英文筛选档');
  // 输入：英文态点「已接受」档——筛选条整块重写
  await f.page.locator('#filterBar .filter-chip[data-filter="accepted"]').click();
  // 预期 2：选中档变为 accepted
  assert.equal(await f_activeChip(f.page), 'accepted', 'BUG-20261205-004 SC-04：英文态点档后选中档应为 accepted');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：重渲染过的筛选条逐档还原，选中档保持
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-04：应切回中文').toHaveText('EN');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 1', '已计划 0', '开发中 0', '已合入 0', '已完成 0'],
    'BUG-20261205-004 SC-04：英文态重渲染后切回中文应逐档还原');
  assert.equal(await f_activeChip(f.page), 'accepted', 'BUG-20261205-004 SC-04：往返不应改变选中档');
});

/** 场景：英文态刷新页面（语言记忆为英文，整页在英文下重新加载）再切回中文，筛选档仍是「待接受 1」。
 * 输入：【界面】切英文后整页刷新，再切回中文。
 * 预期：刷新后仍英文（Pending 1）；切回中文筛选档恢复「待接受 1」。
 * 单号：BUG-20261205-004。 */
test('SC-BUG-004-05 英文态刷新后切回中文仍还原', async function test_ReloadInEnglishThenRestore(t) {
  // 输入：一条待接受条目，切英文后刷新
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  await f.page.locator('#btnLang').click();
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  // 预期 1：刷新后仍是英文，筛选档 Pending 1
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-05：刷新后应保持英文').toHaveText('中');
  await expect(f.page.locator('#filterBar .filter-chip').first(), 'BUG-20261205-004 SC-05：刷新后筛选档').toHaveText('Pending 1');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 2：筛选档恢复「待接受 1」
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-05：应切回中文').toHaveText('EN');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 0', '已计划 0', '开发中 0', '已合入 0', '已完成 0'],
    'BUG-20261205-004 SC-05：英文态刷新后切回中文筛选档应还原');
});

/** 场景：往返一次后刷新（语言记忆为中文），筛选档直接按中文显示「待接受 1」。
 * 输入：【界面】中英往返一次后整页刷新。
 * 预期：刷新后中文界面，筛选档「待接受 1」。
 * 单号：BUG-20261205-004。 */
test('SC-BUG-004-06 往返后刷新中文筛选档正确', async function test_ReloadAfterRoundTrip(t) {
  // 输入：一条待接受条目，中英往返一次后刷新
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  await f.page.locator('#btnLang').click();
  await f.page.locator('#btnLang').click();
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  // 预期 1：刷新后中文，筛选档「待接受 1」
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-06：刷新后应保持中文').toHaveText('EN');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 0', '已计划 0', '开发中 0', '已合入 0', '已完成 0'],
    'BUG-20261205-004 SC-06：往返后刷新中文筛选档');
});

/** 场景：空看板（各档计数 0）往返，档名仍逐档还原、计数保持 0。
 * 输入：【界面】空看板中文打开切英文再切回。
 * 预期：英文六档计数 0；切回中文档名逐档还原、计数保持 0。
 * 单号：BUG-20261205-004。 */
test('SC-BUG-004-07 空看板筛选档往返还原', async function test_EmptyBoardRoundTrip(t) {
  // 输入：空看板，中文打开
  const f = await i_openBoard(t, i_boardData());
  // 预期 1：初始中文六档计数 0
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 0', '已接受 0', '已计划 0', '开发中 0', '已合入 0', '已完成 0'],
    'BUG-20261205-004 SC-07：空看板初始中文');
  // 输入：切英文
  await f.page.locator('#btnLang').click();
  // 预期 2：英文
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-07：应切到英文').toHaveText('中');
  assert.deepEqual(await f_chipTexts(f.page), ['Pending 0', 'Accepted 0', 'Planned 0', 'Developing 0', 'Merged 0', 'Done 0'],
    'BUG-20261205-004 SC-07：空看板英文');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：还原
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-07：应切回中文').toHaveText('EN');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 0', '已接受 0', '已计划 0', '开发中 0', '已合入 0', '已完成 0'],
    'BUG-20261205-004 SC-07：空看板切回中文应还原');
});

/** 场景：语言按钮连续快速点两下（中→英→中），最终停在中文，筛选档是「待接受 1」，不残留英文或错译。
 * 连点输入用两次紧挨的元素级点击：第一次点击切英文时整个顶栏随语言重排（英文标签更宽，
 * REQ-20261126-002 加入反馈按钮后 1440 宽下标题会折行、顶栏变高，语言按钮随之移位），
 * dblclick 的第二下打在固定坐标上、已不在按钮上（实测落到 .top-actions 容器）——那不是
 * 切换逻辑丢了点击，是输入本身落在按钮外；本用例防的是切换逻辑吞掉第二次切换（防抖 / 锁），
 * 元素级连续点击才对应规格的「语言按钮快速连点两下」。
 * 输入：【界面】语言按钮连点两下（两次元素级点击间无等待）。
 * 预期：停在中文（html lang=zh-CN）；筛选档是「待接受 1」，不残留英文或错译。
 * 单号：BUG-20261205-004。 */
test('SC-BUG-004-08 语言按钮连点两下停在中文', async function test_DoubleClickLangButton(t) {
  // 输入：一条待接受条目，语言按钮连点两下（两次点击间无等待）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  await f.page.locator('#btnLang').click();
  await f.page.locator('#btnLang').click();
  // 预期 1：停在中文
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-08：连点两下后应停在中文').toHaveText('EN');
  assert.equal(await f.page.evaluate(() => document.documentElement.getAttribute('lang')), 'zh-CN',
    'BUG-20261205-004 SC-08：连点两下后 html lang 应为 zh-CN');
  // 预期 2：筛选档是「待接受 1」
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 0', '已计划 0', '开发中 0', '已合入 0', '已完成 0'],
    'BUG-20261205-004 SC-08：连点两下后筛选档');
});

/** 场景：翻译时记下的原文已经过期（英文态下该段文字被界面改写成别的英文），切回中文不拿过期记录
 * 覆盖，退回词典反查；没被翻译过的用户内容不留记录。引擎与词典断言已迁至
 * scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs（REQ-20261208-005 决定三：
 * 数据层检查移出界面测试，在 Node 里直接核对，断言迁至该文件不是删除）；
 * 本文件保留可见结果类断言（见 SC-BUG-004-01～08、12、13 的真实界面往返）。单号 BUG-20261205-004。 */
/** 场景：词典里译成同一英文的全部中文词条（Pending / Running / Version 等 15 组）与英文值带尾随
 * 空格词条（「当前分支：」→ Current branch: ）往返不留残段：引擎与词典断言已迁至
 * scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs（REQ-20261208-005 决定三：
 * 数据层检查移出界面测试，在 Node 里直接核对，断言迁至该文件不是删除）；
 * 本文件保留可见结果类断言（SC-BUG-004-12 的真实界面往返承接「用户内容不译」的可见面）。 */

/** 场景：往返前后用户内容（条目标题）不译、不串——标题里带「待接受」「等待中」字样，往返后原样；
 * 档名还原不波及条目文字。
 * 输入：【数据】标题含「待接受」「等待中」字样的条目；【界面】中英往返一次。
 * 预期：标题原样不译；筛选档还原。
 * 单号：BUG-20261205-004。 */
test('SC-BUG-004-12 往返不改动条目标题', async function test_RoundTripKeepsItemTitle(t) {
  // 输入：标题含「待接受」「等待中」字样的条目
  const it = i_item(1, { title: '等待中与待接受的说明' });
  const f = await i_openBoard(t, i_boardData({ items: [it] }));
  // 预期 1：中文初始
  assert.equal((await f.page.locator('#reqList').textContent()).includes(it.title), true, 'BUG-20261205-004 SC-12：初始标题');
  // 输入：往返
  await f.page.locator('#btnLang').click();
  await f.page.locator('#btnLang').click();
  // 预期 2：标题原样、筛选档还原
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-12：应回到中文').toHaveText('EN');
  assert.equal((await f.page.locator('#reqList').textContent()).includes(it.title), true, 'BUG-20261205-004 SC-12：往返后标题');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 0', '已计划 0', '开发中 0', '已合入 0', '已完成 0'],
    'BUG-20261205-004 SC-12：往返后筛选档');
});

/** 场景：首次看板读取失败（筛选条还没显示）时切到英文，轮询自动恢复后筛选条在英文态才首次渲染，
 * 再切回中文仍是「待接受 1」——失败恢复路径上的往返。
 * 输入：【接口】首读注入一次性 503 故障；【界面】离线态切英文、等轮询恢复、再切回中文。
 * 预期：首读失败标记离线且筛选条不显示；恢复后英文筛选档与在线标记；切回中文筛选档还原。
 * 单号：BUG-20261205-004。 */
test('SC-BUG-004-13 读取失败恢复后的筛选档往返', async function test_RoundTripAfterReadRecovery(t) {
  // 输入：一条待接受条目；页面首次 GET /api/board 注入一次性 503（看板暂不可读）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)],
    faults: [{ method: 'GET', path: '/api/board', status: 503, body: { error: '看板暂不可读' }, once: true }] }));
  // 预期 1：首读失败标记离线，筛选条不显示
  await expect(f.page.locator(i_SEL.pollState), 'BUG-20261205-004 SC-13：首读失败应标记离线').toHaveClass(/off/);
  assert.equal(await f.page.locator('#filterBar').isVisible(), false, 'BUG-20261205-004 SC-13：首读失败时筛选条不应显示');
  // 输入：离线态切英文，等轮询自动恢复后筛选条出现
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('#filterBar .filter-chip').first(), 'BUG-20261205-004 SC-13：恢复后英文筛选档').toHaveText('Pending 1');
  // 预期 2：恢复后英文筛选档与在线标记
  assert.deepEqual(await f_chipTexts(f.page), ['Pending 1', 'Accepted 0', 'Planned 0', 'Developing 0', 'Merged 0', 'Done 0'],
    'BUG-20261205-004 SC-13：恢复后英文筛选档');
  assert.doesNotMatch(await f.page.locator(i_SEL.pollState).getAttribute('class'), /off/, 'BUG-20261205-004 SC-13：恢复后应回到在线');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：筛选档「待接受 1」
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-13：应切回中文').toHaveText('EN');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 0', '已计划 0', '开发中 0', '已合入 0', '已完成 0'],
    'BUG-20261205-004 SC-13：恢复并切回中文后筛选档应还原');
});

/** 场景：带插值的动态文案（批量菜单「已选 N 项」）在英文态出现，切回中文还原成带同一个 N 的中文，
 * 插值内容不丢。
 * 输入：【界面】切英文勾选一行，切回中文重开批量菜单。
 * 预期：英文计数「1 selected」；切回中文计数「已选 1 项」且勾选保持。
 * 单号：BUG-20261205-004。 */
test('SC-BUG-004-14 英文态动态计数切回中文保留插值', async function test_DynamicCountRoundTrip(t) {
  // 输入：两个待接受条目，切英文后勾选第一行
  const a = i_item(1), b = i_item(2);
  const f = await i_openBoard(t, i_boardData({ items: [a, b] }));
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-14：应切到英文').toHaveText('中');
  await i_row(f, a.id).getByRole('checkbox').check();
  // 预期 1：英文计数「1 selected」
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.batchSelCount), 'BUG-20261205-004 SC-14：英文计数').toHaveText('1 selected');
  // 输入：切回中文，重新打开批量菜单
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-14：应切回中文').toHaveText('EN');
  await i_openBatchMenu(f);
  // 预期 2：中文计数「已选 1 项」，勾选保持
  await expect(f.page.locator(i_SEL.batchSelCount), 'BUG-20261205-004 SC-14：切回中文计数').toHaveText('已选 1 项');
  assert.equal(await i_row(f, a.id).getByRole('checkbox').isChecked(), true, 'BUG-20261205-004 SC-14：往返不应丢失勾选');
});

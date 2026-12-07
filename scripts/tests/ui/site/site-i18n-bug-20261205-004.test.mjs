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

// 一个档位各一条条目：待接受 / 已接受 / 已计划；开发中 = 进行中未上报；待测试 = 进行中已上报；已完成
function f_sixItems() {
  const at = '2026-10-02T08:00:00.000Z';
  return [
    i_item(1),
    i_item(2, { status: 'accepted' }),
    i_item(3, { status: 'planned' }),
    i_item(4, { status: 'in-progress' }),
    i_item(5, { status: 'in-progress', agentCompletedAt: at }),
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
 * 单号 BUG-20261205-004。 */
test('SC-BUG-004-02 六档筛选档往返逐档还原', async function test_SixFilterChipsRoundTrip(t) {
  // 输入：六个档位各一条条目，中文打开
  const f = await i_openBoard(t, i_boardData({ items: f_sixItems() }));
  // 预期 1：初始中文——六档顺序、档名、计数
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 1', '已计划 1', '开发中 1', '待测试 1', '已完成 1'],
    'BUG-20261205-004 SC-02：初始中文六档文案');
  // 输入：切英文
  await f.page.locator('#btnLang').click();
  // 预期 2：英文六档
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-02：应切到英文').toHaveText('中');
  assert.deepEqual(await f_chipTexts(f.page), ['Pending 1', 'Accepted 1', 'Planned 1', 'Developing 1', 'In test 1', 'Done 1'],
    'BUG-20261205-004 SC-02：英文六档文案');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：六档全部恢复中文原文，计数不变
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-02：应切回中文').toHaveText('EN');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 1', '已计划 1', '开发中 1', '待测试 1', '已完成 1'],
    'BUG-20261205-004 SC-02：切回中文后六档应逐档还原');
});

/** 场景：中英连续往返三次——第二次起原文记录已被取走并重新记下，往返多次不退化成「等待中」。
 * 单号 BUG-20261205-004。 */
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
 * 「待接受」档仍是原文，选中档保持。单号 BUG-20261205-004。 */
test('SC-BUG-004-04 英文态重渲染筛选条后切回仍还原', async function test_RerenderInEnglishThenRestore(t) {
  // 输入：待接受、已接受各一条，中文打开后切英文
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1), i_item(2, { status: 'accepted' })] }));
  await f.page.locator('#btnLang').click();
  // 预期 1：英文两档
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-04：应切到英文').toHaveText('中');
  assert.deepEqual(await f_chipTexts(f.page), ['Pending 1', 'Accepted 1', 'Planned 0', 'Developing 0', 'In test 0', 'Done 0'],
    'BUG-20261205-004 SC-04：英文筛选档');
  // 输入：英文态点「已接受」档——筛选条整块重写
  await f.page.locator('#filterBar .filter-chip[data-filter="accepted"]').click();
  // 预期 2：选中档变为 accepted
  assert.equal(await f_activeChip(f.page), 'accepted', 'BUG-20261205-004 SC-04：英文态点档后选中档应为 accepted');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：重渲染过的筛选条逐档还原，选中档保持
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-04：应切回中文').toHaveText('EN');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 1', '已计划 0', '开发中 0', '待测试 0', '已完成 0'],
    'BUG-20261205-004 SC-04：英文态重渲染后切回中文应逐档还原');
  assert.equal(await f_activeChip(f.page), 'accepted', 'BUG-20261205-004 SC-04：往返不应改变选中档');
});

/** 场景：英文态刷新页面（语言记忆为英文，整页在英文下重新加载）再切回中文，筛选档仍是「待接受 1」。
 * 单号 BUG-20261205-004。 */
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
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 0', '已计划 0', '开发中 0', '待测试 0', '已完成 0'],
    'BUG-20261205-004 SC-05：英文态刷新后切回中文筛选档应还原');
});

/** 场景：往返一次后刷新（语言记忆为中文），筛选档直接按中文显示「待接受 1」。单号 BUG-20261205-004。 */
test('SC-BUG-004-06 往返后刷新中文筛选档正确', async function test_ReloadAfterRoundTrip(t) {
  // 输入：一条待接受条目，中英往返一次后刷新
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  await f.page.locator('#btnLang').click();
  await f.page.locator('#btnLang').click();
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  // 预期 1：刷新后中文，筛选档「待接受 1」
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-06：刷新后应保持中文').toHaveText('EN');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 0', '已计划 0', '开发中 0', '待测试 0', '已完成 0'],
    'BUG-20261205-004 SC-06：往返后刷新中文筛选档');
});

/** 场景：空看板（各档计数 0）往返，档名仍逐档还原、计数保持 0。单号 BUG-20261205-004。 */
test('SC-BUG-004-07 空看板筛选档往返还原', async function test_EmptyBoardRoundTrip(t) {
  // 输入：空看板，中文打开
  const f = await i_openBoard(t, i_boardData());
  // 预期 1：初始中文六档计数 0
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 0', '已接受 0', '已计划 0', '开发中 0', '待测试 0', '已完成 0'],
    'BUG-20261205-004 SC-07：空看板初始中文');
  // 输入：切英文
  await f.page.locator('#btnLang').click();
  // 预期 2：英文
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-07：应切到英文').toHaveText('中');
  assert.deepEqual(await f_chipTexts(f.page), ['Pending 0', 'Accepted 0', 'Planned 0', 'Developing 0', 'In test 0', 'Done 0'],
    'BUG-20261205-004 SC-07：空看板英文');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：还原
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-07：应切回中文').toHaveText('EN');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 0', '已接受 0', '已计划 0', '开发中 0', '待测试 0', '已完成 0'],
    'BUG-20261205-004 SC-07：空看板切回中文应还原');
});

/** 场景：语言按钮连续快速点两下（中→英→中），最终停在中文，筛选档是「待接受 1」，不残留英文或错译。
 * 单号 BUG-20261205-004。 */
test('SC-BUG-004-08 语言按钮连点两下停在中文', async function test_DoubleClickLangButton(t) {
  // 输入：一条待接受条目，语言按钮连点两下
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  await f.page.locator('#btnLang').dblclick();
  // 预期 1：停在中文
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-08：连点两下后应停在中文').toHaveText('EN');
  assert.equal(await f.page.evaluate(() => document.documentElement.getAttribute('lang')), 'zh-CN',
    'BUG-20261205-004 SC-08：连点两下后 html lang 应为 zh-CN');
  // 预期 2：筛选档是「待接受 1」
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 0', '已计划 0', '开发中 0', '待测试 0', '已完成 0'],
    'BUG-20261205-004 SC-08：连点两下后筛选档');
});

/** 场景：翻译时记下的原文已经过期（英文态下该段文字被界面改写成别的英文），切回中文不拿过期记录
 * 覆盖，退回词典反查；没被翻译过的用户内容不留记录。用页面已加载的翻译层（window.ATBI18N）在
 * 一段脱离页面的界面上片段上驱动，词典与还原逻辑都是页面真实那份。单号 BUG-20261205-004。 */
test('SC-BUG-004-09 原文记录过期时退回词典反查', async function test_StaleRecordFallsBack(t) {
  // 输入：真实页面（取页面里的翻译层与真实词典）
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  const result = await f.page.evaluate(() => {
    const I = window.ATBI18N;
    const prev = I.getLang();
    const box = document.createElement('div');
    box.innerHTML = '<span id="a"> 待接受 </span><span id="b">需求 9 的原始描述</span>';
    const a = box.querySelector('#a').firstChild;
    const b = box.querySelector('#b').firstChild;
    const out = {};
    I.setLang('en'); I.translateTree(box);
    out.en1 = [a.nodeValue, b.nodeValue];
    // 英文态下界面把 a 改写成另一段英文（记录「待接受」从此过期），b 保持用户内容
    a.nodeValue = 'Running';
    I.translateTree(box);
    out.en2 = a.nodeValue;
    I.setLang('zh'); I.translateTree(box);
    out.zh = [a.nodeValue, b.nodeValue];
    I.applyLang(prev);
    return out;
  });
  // 预期 1：切英文时「待接受」变 Pending（首尾空白保留），用户内容不译
  assert.deepEqual(result.en1, [' Pending ', '需求 9 的原始描述'], 'BUG-20261205-004 SC-09：切英文');
  // 预期 2：英文态再翻一次不改写
  assert.equal(result.en2, 'Running', 'BUG-20261205-004 SC-09：英文态重翻');
  // 预期 3：切回中文按词典反查得到「运行中」，不被过期记录改回「待接受」；用户内容原样
  assert.deepEqual(result.zh, ['运行中', '需求 9 的原始描述'], 'BUG-20261205-004 SC-09：过期记录不应覆盖当前文字');
});

/** 场景：词典里译成同一英文的全部中文词条（Pending / Running / Version 等 15 组，每组列出该英文值
 * 当前全部中文词条；BUG-20261207-003 统一口径把阶段行名词条「汇总结果 → Summary」替换为
 * 「本轮结论 → Final result」后，「摘要」单独成组、「本轮结论」为新组），各自单独往返后都还原成
 * 各自原文——修复只对「待接受」有效、或反查词典的固定兜底值写死，都会在这里失败。
 * 单号 BUG-20261205-004。 */
test('SC-BUG-004-10 同值词条逐条往返还原各自原文', async function test_EverySynonymRoundTrips(t) {
  // 输入：真实页面；15 组同值词条（每组 = 同一英文值的当前全部中文词条），每条中文单独放一段文字
  const f = await i_openBoard(t, i_boardData());
  const groups = [
    [['强制收尾', '确认强制收尾'], 'Force close out'], [['原因（必填）', '解除原因（必填）'], 'Reason (required)'],
    [['收尾中…', '收口处理中…'], 'Closing out…'], [['开始', '启动'], 'Start'], [['确认解除', '确认发布'], 'Confirm release'],
    [['在途', '进行中'], 'In progress'], [['读取中…', '正在读取…'], 'Reading…'], [['版本', '版本号'], 'Version'],
    [['待接受', '等待中'], 'Pending'], [['执行中', '运行中'], 'Running'], [['摘要'], 'Summary'],
    [['未知', '无法判断'], 'Unknown'], [['检测中', '核对中'], 'Checking'], [['回看输出', '查看输出'], 'View output'],
    [['本轮结论'], 'Final result'],
  ];
  const result = await f.page.evaluate(list => {
    const I = window.ATBI18N;
    const prev = I.getLang();
    const box = document.createElement('div');
    const nodes = [];
    for (const [zhs, en] of list) {
      for (const zh of zhs) {
        const span = document.createElement('span');
        span.textContent = zh;
        box.appendChild(span);
        nodes.push({ zh, en, node: span.firstChild });
      }
    }
    I.setLang('en'); I.translateTree(box);
    const enTexts = nodes.map(n => n.node.nodeValue);
    I.setLang('zh'); I.translateTree(box);
    const zhTexts = nodes.map(n => n.node.nodeValue);
    I.applyLang(prev);
    return { enTexts, zhTexts };
  }, groups);
  // 预期 1：切英文后每条都是该组的英文
  const expectedEn = groups.flatMap(([zhs, en]) => zhs.map(() => en));
  assert.deepEqual(result.enTexts, expectedEn, 'BUG-20261205-004 SC-10：同值词条切英文');
  // 预期 2：切回中文后每条是各自原文
  const expectedZh = groups.flatMap(([zhs]) => zhs);
  assert.deepEqual(result.zhTexts, expectedZh, 'BUG-20261205-004 SC-10：同值词条切回中文应逐条还原');
});

/** 场景：英文值带尾随空格的词条（「当前分支：」→ Current branch: ）往返不留残段，空格位置不变。
 * 单号 BUG-20261205-004。 */
test('SC-BUG-004-11 尾随空格词条往返不留残段', async function test_TrailingSpaceEntryRoundTrip(t) {
  // 输入：真实页面；「当前分支：」单独一段
  const f = await i_openBoard(t, i_boardData());
  const result = await f.page.evaluate(() => {
    const I = window.ATBI18N;
    const prev = I.getLang();
    const box = document.createElement('div');
    box.innerHTML = '<span>当前分支：</span>';
    const node = box.firstChild.firstChild;
    const out = {};
    I.setLang('en'); I.translateTree(box);
    out.en = node.nodeValue;
    // 英文态下界面又渲染一次（观察者会再翻一遍同一节点）
    I.translateTree(box);
    out.enAgain = node.nodeValue;
    I.setLang('zh'); I.translateTree(box);
    out.zh = node.nodeValue;
    I.applyLang(prev);
    return out;
  });
  // 预期 1：英文带尾随空格，重翻不变
  assert.equal(result.en, 'Current branch: ', 'BUG-20261205-004 SC-11：切英文');
  assert.equal(result.enAgain, 'Current branch: ', 'BUG-20261205-004 SC-11：英文态重翻');
  // 预期 2：切回中文还原
  assert.equal(result.zh, '当前分支：', 'BUG-20261205-004 SC-11：切回中文应还原');
});

/** 场景：往返前后用户内容（条目标题）不译、不串——标题里带「待接受」「等待中」字样，往返后原样；
 * 档名还原不波及条目文字。单号 BUG-20261205-004。 */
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
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 0', '已计划 0', '开发中 0', '待测试 0', '已完成 0'],
    'BUG-20261205-004 SC-12：往返后筛选档');
});

/** 场景：首次看板读取失败（筛选条还没显示）时切到英文，轮询自动恢复后筛选条在英文态才首次渲染，
 * 再切回中文仍是「待接受 1」——失败恢复路径上的往返。单号 BUG-20261205-004。 */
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
  assert.deepEqual(await f_chipTexts(f.page), ['Pending 1', 'Accepted 0', 'Planned 0', 'Developing 0', 'In test 0', 'Done 0'],
    'BUG-20261205-004 SC-13：恢复后英文筛选档');
  assert.doesNotMatch(await f.page.locator(i_SEL.pollState).getAttribute('class'), /off/, 'BUG-20261205-004 SC-13：恢复后应回到在线');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：筛选档「待接受 1」
  await expect(f.page.locator('#btnLang'), 'BUG-20261205-004 SC-13：应切回中文').toHaveText('EN');
  assert.deepEqual(await f_chipTexts(f.page), ['待接受 1', '已接受 0', '已计划 0', '开发中 0', '待测试 0', '已完成 0'],
    'BUG-20261205-004 SC-13：恢复并切回中文后筛选档应还原');
});

/** 场景：带插值的动态文案（批量菜单「已选 N 项」）在英文态出现，切回中文还原成带同一个 N 的中文，
 * 插值内容不丢。单号 BUG-20261205-004。 */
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

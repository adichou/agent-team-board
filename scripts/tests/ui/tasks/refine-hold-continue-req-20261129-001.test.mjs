// REQ-20261129-001：AI 分析遇到必须人工确认的问题时，只挂起当前条目，完善队列继续领取后面的条目
// （黑盒）。断言口径：调度员与用户可见的业务事实——refine next 的领取结果、refine check 的
// nextAction/notice、批次账本的暂停标志与状态、运行账本的在途状态、确认账本的 waiting 记录。
// 驱动边界：真实 atb CLI（refine create/next/hold/pause/check/done，经 bin 声明入口）；人工确认闭环
// 经看板共享服务生产 HTTP 接口（/api/confirms/<id>/answer|continue——任务页同名操作的后端端点）。
// 独立观测：批次、运行、确认账本直接读文件核对，不用业务返回值互相印证。世界为 lite 内存卷
//（i_openBoard 装配，不触真实数据；清单未引入 litenvi-node，分析不走独立工作区）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_openRefine } from '../../lib/batch-util.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

// 源码夹具先于内存卷装配准备（mock-agent 既有契约：钩子临时根须在文件卷 mock 前落真盘）。
i_hookPluginRoot();
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

// ---------- 读账本（独立观测）：不经被测业务函数 ----------
function f_read(f, rel) {
  return JSON.parse(f.environment.fs.readTextFile(rel));
}
function f_confirmState(f, itemId) {
  return f_confirmFile(f).items[itemId]?.state ?? null;
}
function f_confirmFile(f) {
  return f_read(f, `${i_BOARD_ROOT}/runtime/confirms/confirms.json`);
}
// REQ-20261201-012：批次账本随批次机制取消，loop 世界只有终止标记（loop.json，无暂停概念）。
function f_loop(f) {
  try {
    return f_read(f, `${i_BOARD_ROOT}/runtime/refine/loop.json`);
  } catch {
    return { aborted: false }; // 尚未落盘 = 没有人工终止
  }
}
function f_run(f, runId) {
  return f_read(f, `${i_BOARD_ROOT}/runtime/refine/runs/${runId}/run.json`);
}

/**
 * 场景：A 被声明挂起后，下一位子代理照常领取后面的 B，A 在等待人工、本轮未被终止。
 * 输入：【文件】两条已接受未完善需求 A、B；【Agent】子代理一领取 A 并 hold，子代理二 next、check。
 * 预期：hold 回执说明「已挂起、队列继续」；next 领到 B（退出码 0）；check 为 continue 且提示不含
 * 「队列挂起 / 已暂停」；本轮未被终止；A 的确认记录 waiting、条目仍 accepted。
 * 单号：REQ-20261129-001（SPEC-01、SPEC-02，SC-01）。
 */
test('SC-01 挂起当前条目后继续领取下一条', async function testHoldThenClaimNext(t) {
  const first = i_item(1, { status: 'accepted', description: '待补充' });
  const second = i_item(2, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [first, second] }));
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const runA = await f_agent.json(['refine', 'next', '--by', 'worker-a']);
  assert.equal(runA.itemId, first.id, '基线：首位子代理应领到 A');

  // 输入：A 需要人工拍板，声明挂起
  const held = await f_agent.json(['refine', 'hold', runA.runId, '--reason', '方案待定', '--question', '采用哪种方案？']);
  assert.equal(held.ok, true, 'hold 回执应成功');
  assert.equal(f_confirmState(f, first.id), 'waiting', '挂起后 A 应进入等待人工确认');

  // 预期 1：本轮没有被人工终止（loop 世界无暂停概念，批次标志随之取消）
  assert.equal(f_loop(f).aborted, false, '挂起单条不得终止本轮');
  assert.equal(held.notice.includes('暂停'), false, `hold 回执不应再说「暂停完善队列」：「${held.notice}」`);

  // 预期 2：核对放行，提示里没有整队挂起字样
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.nextAction, 'continue', '还有可领条目时核对应允许补派');
  assert.doesNotMatch(check.notice || '', /队列挂起|已暂停/, '核对提示不应再把整个队列描述为挂起或暂停');

  // 预期 3：下一位子代理真实领到 B
  const runB = await f_agent.json(['refine', 'next', '--by', 'worker-b']);
  assert.equal(runB.itemId, second.id, 'A 挂起后应继续领取 B');
  assert.equal(runB.runId !== runA.runId, true, 'B 应是新的运行记录');

  // 预期 4：A 仍在等待人工、未被改状态，也没有被 B 的运行覆盖
  assert.equal(f_confirmState(f, first.id), 'waiting', '领取 B 不得闭环 A 的确认记录');
  const statusA = f_read(f, `${i_BOARD_ROOT}/runtime/status/${first.id}.json`);
  assert.equal(statusA.status, 'accepted', '挂起的 A 应保持已接受，等待人工');
  assert.equal(f_run(f, runB.runId).itemId, second.id, 'B 的运行账本应落在 B 上');
  assert.equal(f_run(f, runB.runId).phase, 'reserved', 'B 的运行应在途');
});

/**
 * 场景：挂起的条目不占用并行槽位——三路占满后对 C 挂起，第四位子代理仍能领到 D。
 * 输入：【文件】四条已接受未完善需求；【Agent】三个会话各领一条，对 C hold，第四个会话 next。
 * 预期：第四位领到 D（不是 busy「在途已达 3」，也不是整队挂起）；C 确认记录 waiting。
 * 单号：REQ-20261129-001（SPEC-02、SPEC-03，SC-02；当前实现返回 paused 属预期红灯）。
 */
test('SC-02 挂起条目让出并行槽位', async function testHeldItemFreesSlot(t) {
  const items = [1, 2, 3, 4].map((n) => i_item(n, { status: 'accepted', description: '待补充' }));
  const f = await i_openBoard(t, i_boardData({ items }));
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const runs = [];
  for (let i = 0; i < 3; i++) runs.push(await f_agent.json(['refine', 'next', '--by', `slot-${i}`]));
  assert.deepEqual(runs.map((r) => r.itemId), items.slice(0, 3).map((it) => it.id), '基线：三路应各领一条');

  // 输入：对 C 声明挂起
  await f_agent.call(['refine', 'hold', runs[2].runId, '--reason', '信息不足', '--question', '补充哪个字段？']);
  assert.equal(f_confirmState(f, items[2].id), 'waiting', 'C 应进入等待人工确认');

  // 预期：C 不再占槽位，第四位子代理领到 D
  const fourth = await f_agent.json(['refine', 'next', '--by', 'slot-3']);
  assert.equal(fourth.itemId, items[3].id, 'C 挂起后空出的槽位应能领取 D');
  assert.equal(fourth.stop, undefined, `领取不应以停止/繁忙收场：「${JSON.stringify(fourth)}」`);
});

/**
 * 场景：SC-03（已随 REQ-20261201-012 淘汰，留此说明避免编号断档）。
 * 淘汰依据：「人工暂停后续领取」（refine pause / /api/refine/pause）随批次机制整体取消——
 * loop 世界只有终止本轮（refine abort）与逐条挂起（refine hold），没有整队暂停态。
 * 挂起不阻塞队列由 SC-01/SC-02 覆盖，终止优先于挂起由 refine-check-hold 文件覆盖。
 * 单号：REQ-20261129-001（淘汰记录见 BUG-20261204-001 test-cases.md）。
 */
/**
 * 场景：A 挂起、B 已在途时人工作答确认——A 带着答案回到队首，下一次领取续跑 A。
 * 输入：【文件】两条已接受未完善需求；【Agent】领 A、hold、领 B；【接口】作答并确认继续；再 next。
 * 预期：确认记录 confirmed、A 重排队首并标记重试；next 领到 A 且 continuation 带人工答案；批次未被暂停。
 * 单号：REQ-20261129-001（SPEC-04，SC-04）。
 */
test('SC-04 确认后续跑原条目并带回答案', async function testConfirmedItemResumesWithAnswers(t) {
  const first = i_item(1, { status: 'accepted', description: '待补充' });
  const second = i_item(2, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [first, second] }));
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const runA = await f_agent.json(['refine', 'next', '--by', 'resume-worker']);
  await f_agent.call(['refine', 'hold', runA.runId, '--reason', '方案待定', '--question', '采用哪种方案？']);
  const runB = await f_agent.json(['refine', 'next', '--by', 'resume-worker-b']);
  assert.equal(runB.itemId, second.id, '基线：A 挂起期间 B 已在途');

  // 输入：人工作答并确认继续（任务页确认按钮的后端端点）
  const version = f_confirmFile(f).items[first.id].questionsVersion;
  const answered = await f.environment.http.request('POST', `/api/confirms/${first.id}/answer`, {
    answers: [{ q: 'q1', text: '采用方案甲' }],
  });
  assert.equal(answered.status, 200, `人工作答应成功（回包：${JSON.stringify(answered.json)}）`);
  const continued = await f.environment.http.request('POST', `/api/confirms/${first.id}/continue`, { version });
  assert.equal(continued.status, 200, `确认并继续应成功（回包：${JSON.stringify(continued.json)}）`);

  // 预期 1：闭环事实落账（loop 世界无批次候选/重试账本——交接形态记在原运行上，本轮未被终止）
  assert.equal(f_confirmState(f, first.id), 'confirmed', '确认后记录应离开 waiting');
  const handoff = f_run(f, runA.runId);
  assert.equal(handoff.phase, 'interrupted', '确认续跑应把原运行落为交接形态的中断');
  assert.match(String(handoff.reason), /人工确认分析/, '交接原因应注明人工已确认');
  assert.equal(f_loop(f).aborted, false, '确认续跑不得终止本轮');

  // 预期 2：下一次领取续跑 A，并带回人工答案
  const resumed = await f_agent.json(['refine', 'next', '--by', 'resume-worker-c']);
  assert.equal(resumed.itemId, first.id, '确认后应优先续跑 A');
  assert.equal(resumed.continuation?.questions?.[0]?.answer, '采用方案甲', '续跑领取应携带人工答案');
  assert.notEqual(resumed.runId, runA.runId, '续跑应是新的运行记录');
});

/**
 * 场景：队列里只剩挂起项（其余取空）——领取与核对如实说明「只剩 N 项待人工确认」，不误报处理完毕。
 * 输入：【文件】一条已接受未完善需求；【Agent】领取并 hold；再 next 与 check。
 * 预期：next 非零且提示指名 A 待人工确认（不出现「队列挂起」「处理完毕」）；check 为 stop 且提示
 * 含「共 1 项（A）」；批次不被置 finished，pauseRequested 保持 false。
 * 单号：REQ-20261129-001（SPEC-05，SC-05；当前实现报「分析队列挂起」属预期红灯）。
 */
test('SC-05 仅剩挂起项时如实提示待确认', async function testOnlyHeldItemsRemain(t) {
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const f = await i_openBoard(t, i_boardData({ items: [target] }));
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const run = await f_agent.json(['refine', 'next', '--by', 'only-worker']);
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '方案待定', '--question', '采用哪种方案？']);

  // 预期 1：next 停止但如实说明只剩待确认项
  const next = await f_agent.run(['refine', 'next', '--by', 'only-worker-b']);
  assert.notEqual(next.code, 0, '没有可领条目时领取应停止');
  assert.match(next.err, new RegExp(`待人工确认分析：${target.id}`), '停止提示应指名待人工确认的条目');
  assert.doesNotMatch(next.err, /队列挂起|处理完毕/, '停止提示不应再说整队挂起或处理完毕');

  // 预期 2：check 同报，且不就地收尾本轮
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.nextAction, 'stop', '没有可领条目时核对应停止派发');
  assert.equal(check.notice, `待人工确认分析：共 1 项（${target.id}）；方案待定；请到 Status Board 任务页「待人工确认」作答并确认后续跑`, '核对提示应指名待确认数量、条目、原因与确认入口');
  assert.doesNotMatch(check.notice || '', /处理完毕/, '仍有待确认条目时不得提示本轮已处理完毕');

  // 预期 3：本轮保持未终止，等待人工确认后续跑（loop 世界无批次状态与暂停标志）
  assert.equal(f_loop(f).aborted, false, '仍有待确认条目时本轮不应被终止');
  assert.equal(f_confirmState(f, target.id), 'waiting', 'A 应继续等待人工');
});

/**
 * 场景：批量完善任务页如实显示「N 项待人工确认，后续条目继续处理」。
 * 输入：【文件】两条已接受未完善需求；【界面】点「开始」开出分析 loop；【Agent】领取 A、hold；观察任务页概况区。
 * 预期：概况区横幅显示「1 项待人工确认，后续条目继续处理」，不再显示「分析队列：已暂停」。
 *（暂停按钮断言已随 REQ-20261201-012 淘汰：分析侧不再有「暂停后续领取」控件。）
 * 单号：REQ-20261129-001（界面设计 1、2，SC-06）。
 */
test('SC-06 完善任务页按「单条挂起、其余继续」展示', async function testTaskPageShowsItemLevelHold(t) {
  const first = i_item(1, { status: 'accepted', description: '待补充' });
  const second = i_item(2, { status: 'accepted', description: '待补充' });
  const third = i_item(3, { status: 'accepted', description: '待补充' });
  const f = await i_openRefine(t, i_boardData({ items: [first, second, third] }));
  // REQ-20261201-012：点「开始」开出实时 loop（POST /api/refine/create），等创建请求成功即可
  const createdResponse = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.locator('#refineCreate').click();
  assert.equal((await createdResponse).status(), 200, '装配：开轮应成功');
  const run = await f_agent.json(['refine', 'next', '--by', 'ui-worker']);
  assert.equal(run.itemId, first.id, '基线：应领到 A');
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '方案待定', '--question', '采用哪种方案？']);
  // 横幅渲染在分析 loop 视图（有在途运行时）；再领 B 在途，呈现「单条挂起、其余继续」现场
  const runB = await f_agent.json(['refine', 'next', '--by', 'ui-worker-b']);
  assert.equal(runB.itemId, second.id, '装配：B 应在途');

  // 预期：概况区横幅说明单条待确认、后续继续
  const banner = f.page.locator('#batchDrawer .confirm-queue-banner');
  await banner.waitFor({ state: 'visible' });
  const bannerText = await banner.innerText();
  assert.doesNotMatch(bannerText, /已暂停/, '挂起单条时概况区不应显示队列已暂停');
  assert.match(bannerText, /1 项待人工确认，后续条目继续处理/, '概况区应显示待确认数量并说明后续继续');
});

/**
 * 场景：SC-07（已随 REQ-20261201-012 淘汰，留此说明避免编号断档）。
 * 淘汰依据：分析侧「人工暂停后续领取」（refine pause / /api/refine/pause）随批次机制整体取消，
 * 「确认挂起条目不得解除人工暂停」的前提（整队暂停态）在 loop 世界不存在；确认续跑本身由
 * SC-04 覆盖，逐条挂起不阻塞队列由 SC-01/SC-02 覆盖。
 * 单号：REQ-20261129-001（淘汰记录见 BUG-20261204-001 test-cases.md）。
 */
/**
 * 场景：批量完善任务页的待确认横幅中英文同步——中文显示「N 项待人工确认，后续条目继续处理」，
 * 切到英文显示对应英文，切回中文逐字还原，条目编号始终可点击。
 * 输入：【文件】两条已接受未完善需求；【界面】启动完善任务、切换语言；【Agent】领取 A 并 hold。
 * 预期：中文横幅含「1 项待人工确认，后续条目继续处理」；英文横幅含「awaiting human confirmation」
 * 且不含中文；切回中文还原；横幅里的编号带跳转标记。
 * 单号：REQ-20261129-001（界面设计 1，SC-08；开发阶段新增，文案在 scripts/web/i18n.js 同步）。
 */
test('SC-08 完善任务页待确认横幅中英文同步', async function testTaskPageBannerEnglish(t) {
  const first = i_item(1, { status: 'accepted', description: '待补充' });
  const second = i_item(2, { status: 'accepted', description: '待补充' });
  const third = i_item(3, { status: 'accepted', description: '待补充' });
  const f = await i_openRefine(t, i_boardData({ items: [first, second, third] }));
  // REQ-20261201-012：点「开始」开出实时 loop，等创建请求成功即可
  const createdResponse = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.locator('#refineCreate').click();
  assert.equal((await createdResponse).status(), 200, '装配：开轮应成功');
  const run = await f_agent.json(['refine', 'next', '--by', 'ui-en-worker']);
  assert.equal(run.itemId, first.id, '基线：应领到 A');
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '方案待定', '--question', '采用哪种方案？']);
  // 横幅渲染在分析 loop 视图（有在途运行时）；再领 B 在途，呈现「单条挂起、其余继续」现场
  await f_agent.json(['refine', 'next', '--by', 'ui-en-worker-b']);
  const banner = f.page.locator('#batchDrawer .confirm-queue-banner');
  const zhHead = '1 项待人工确认，后续条目继续处理';
  const enHead = '1 item(s) awaiting human confirmation — later items keep processing';

  // 预期 1：中文横幅说明单条待确认、后续继续
  await expect(banner, '中文横幅应显示待确认数量并说明后续继续').toContainText(zhHead);

  // 输入：切换英文
  await f.page.locator('#btnLang').click();
  // 预期 2：英文界面显示英文横幅，不再残留中文
  await expect(banner, '英文界面应显示英文横幅').toContainText(enHead);
  await expect(banner, '英文横幅不应残留中文').not.toContainText('待人工确认');

  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：中文逐字还原，编号可点击跳转
  await expect(banner, '切回中文后横幅应逐字还原').toContainText(zhHead);
  await expect(banner.locator(`[data-goto-item="${first.id}"]`), '横幅里的条目编号应可点击跳转').toBeVisible();
});

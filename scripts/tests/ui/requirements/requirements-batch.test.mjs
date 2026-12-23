// 需求页批量操作（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：全选/全不选与选择不开详情、搜索范围内批量接受、批量
// 移入计划/驳回待接受/移出计划、批量部分失败只重试失败项、选择桶按档位隔离与非选择档隐藏
// 控件、在途请求的按钮禁用与重复操作防护。
// BUG-20261206-001 修订：批量操作从筛选栏平铺按钮收敛为「批量操作」二级菜单（触发按钮
// #batchMenuToggle + 浮层菜单 #batchMenu，菜单项保留原按钮 id）——所有点按先经 i_openBatchMenu
// 展开菜单；全选/全不选执行后菜单收起，流转项执行期间菜单保持展开（忙碌禁用可见）、完成后收起；
// 「已选 N 项」计数改在菜单状态行 #batchSelCount 与触发按钮角标 #batchCountBadge 观察。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_BOARD_ROOT, i_REGISTRY_FILE, i_openReqBoard, i_readState } from '../../lib/lite-board.mjs';
import { i_openBatchMenu, i_row, i_lane, i_search, i_SEL, i_panelText } from '../../lib/req-selectors.mjs';

import { i_boardData, i_item } from '../../lib/lite-board.mjs';

/** 场景：批量选择全选/全不选与计数联动，选择不打开详情抽屉且不改条目状态。
 * 输入：【数据】三个待接受条目；【界面】展开批量操作菜单观察初始态，勾选一条后看计数，再点
 * 「全选」「全不选」。
 * 预期：全不选初始禁用；勾选计数联动（菜单状态行与触发按钮角标）且不打开详情抽屉；全选 /
 * 全不选后勾选与角标相应联动；条目状态不变。
 * 单号：REQ-20261021-001；REQ-20260909-002（来源 selection-bar-merge.test.mjs）；
 * BUG-20261206-001（入口改经批量操作二级菜单，计数在菜单状态行与触发按钮角标观察）。 */
test('SC-REQ-BATCH-01 全选全不选和选择不打开详情', async function test_SC_REQ_BATCH_01_全选全不选和选择不打开详情(t) {
  // 输入：三个待接受条目 REQ-20261001-001/002/003
  const items = [i_item(1), i_item(2), i_item(3)], f = await i_openReqBoard(t, i_boardData({ items }));
  // 输入：① 展开批量操作菜单，初始观察「全不选」禁用
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.selectNoneButton), "SC-REQ-BATCH-01 全选全不选和选择不打开详情：f.page.locator(t_SEL.selectNoneButton)").toBeDisabled();
  await f.page.keyboard.press('Escape'); // 收起菜单（焦点回触发按钮），不影响选择
  // 输入：② 勾选 001
  await i_row(f, items[0].id).getByRole('checkbox').check();
  // 预期 1：计数为已选 1 项（菜单状态行），勾选不打开详情抽屉
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.batchSelCount), "计数为已选 1 项，且勾选不打开详情抽屉：f.page.locator(t_SEL.batchSelCount)").toHaveText('已选 1 项');
  await expect(f.page.locator(i_SEL.drawerTitle), "计数为已选 1 项，且勾选不打开详情抽屉：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  // 输入：③ 点「全选」（执行后菜单收起）
  await f.page.locator(i_SEL.selectAllButton).click();
  // 预期 2：计数为已选 3 项（角标与菜单状态行一致）
  await expect(f.page.locator(i_SEL.batchCountBadge), "计数为已选 3 项：f.page.locator(t_SEL.batchCountBadge)").toHaveText('3');
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.batchSelCount), "计数为已选 3 项：f.page.locator(t_SEL.batchSelCount)").toHaveText('已选 3 项');
  // 输入：④ 点「全不选」（执行后菜单收起）
  await f.page.locator(i_SEL.selectNoneButton).click();
  // 预期 3：全不选后无勾选残留、触发按钮角标隐藏
  await expect(f.page.locator(i_SEL.batchCountBadge), "全不选后无勾选残留：f.page.locator(t_SEL.batchCountBadge)").toBeHidden();
  await expect(f.page.locator(i_SEL.listCheckedInputs), "全不选后无勾选残留：f.page.locator(t_SEL.listCheckedInputs)").toHaveCount(0);
  // 预期 4：三条目状态均未变化（仍待接受）
  assert.ok(items.every(it => i_readState(f, it.id).status === 'submitted'), '三条目状态均未变化（仍待接受）');
});

/** 场景：搜索不再收窄列表与勾选池——命中进结果面板；全选仍只作用于当前档全部条目，批量操作不越档。
 * 单号 REQ-20261021-001。 单号 REQ-20260906-017（来源 accept-ui.test.mjs）。
 * 单号 REQ-20260908-027（来源 selection-lane-scope.test.mjs）。
 * 单号 REQ-20261031-004（来源 app-controls-completion.mjs#selectedVisibleItemsRespectBothSearchAndLane；
 * REQ-20261207-002 起搜索收窄取消，勾选池只随档位）。
 * 单号 BUG-20261206-001（入口改经批量操作二级菜单）。
 * REQ-20261207-002（q3 已确认：列表就地过滤移除，搜索收窄勾选池的行为随之取消）。
 * 输入：【数据】三个待接受条目（搜索词命中其中两条）+ 其他档同词命中条目；【界面】搜索后展开
 * 菜单点「全选」「接受所选」。
 * 预期：命中进结果面板（跨档）；列表按当前档保持全量不收窄；全选只选当前档全部条目；批量
 * 操作不越档。
 * 单号：REQ-20261021-001；REQ-20260906-017（来源 accept-ui.test.mjs）；REQ-20260908-027（来源
 * selection-lane-scope.test.mjs）；REQ-20261031-004；BUG-20261206-001；REQ-20261207-002。 */
test('SC-REQ-BATCH-02 搜索不收窄列表与勾选池', async function test_SC_REQ_BATCH_02_搜索不收窄列表与勾选池(t) {
  // 输入：三个待接受条目「待处理甲」「待处理乙」「其他丙」，另有已计划条目「待处理丁」——
  // 搜索词同样命中丁，但丁不在当前档（列表按档位显示，与搜索词无关）
  const items = [i_item(1, { title: '待处理甲' }), i_item(2, { title: '待处理乙' }), i_item(3, { title: '其他丙' })];
  const planned = i_item(4, { status: 'planned', title: '待处理丁' });
  const f = await i_openReqBoard(t, i_boardData({ items: [...items, planned] }));
  // 输入：① 搜索「待处理」回车
  await i_search(f, '待处理');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：命中进结果面板（跨档 3 条：甲乙丁），列表按当前档保持全量 3 行（丙也在，丁不在；面板缺失时先由 assert 判定红灯）
  const panelText02 = await i_panelText(f);
  assert.ok(panelText02.includes('「待处理」'), `搜索命中应进结果面板（实得：${panelText02.slice(0, 120)}）`);
  const hitIds = () => f.page.locator('#searchPanel .hit-row.item').evaluateAll(nodes => nodes.map(n => n.dataset.hitId));
  await expect.poll(hitIds, { message: "面板跨档命中甲乙丁：() => hitIds()" }).toEqual([items[0].id, items[1].id, planned.id]);
  await expect(f.page.locator(i_SEL.reqRows), "列表按档位保持全量 3 行（不随搜索收窄）：f.page.locator(t_SEL.reqRows)").toHaveCount(3);
  // 输入：② 展开批量操作菜单，点「全选」（全选作用当前档全部条目，菜单执行后收起）
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.selectAllButton).click();
  // 预期 2：全选不受搜索影响——选当前档全部 3 条（已选 3 项，不含其他档的丁）
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.batchSelCount), "全选选当前档全部 3 条（不含其他档的丁）：f.page.locator(t_SEL.batchSelCount)").toHaveText('已选 3 项');
  // 输入：③ 点「接受所选」（流转期间菜单保持展开，完成后收起）
  await f.page.locator(i_SEL.acceptSelectedButton).click();
  // 预期 3：批量接受后甲乙丙均 accepted
  await expect(f.page.locator(i_SEL.batchResult), "批量接受后甲乙丙均 accepted：f.page.locator(t_SEL.batchResult)").toContainText('成功 3 条');
  assert.equal(i_readState(f, items[0].id).status, 'accepted', '搜索不收窄列表与勾选池');
  assert.equal(i_readState(f, items[1].id).status, 'accepted', '搜索不收窄列表与勾选池');
  assert.equal(i_readState(f, items[2].id).status, 'accepted', '搜索不收窄列表与勾选池');
  // 预期 4：批量操作不越档——已计划档的丁保持 planned
  assert.equal(i_readState(f, planned.id).status, 'planned', '批量操作不越档——已计划档的丁保持 planned');
});

/** 场景：已接受条目批量移入计划，结果提示成功数、状态转 planned 且勾选清除。
 * 输入：【数据】两个已接受条目；【界面】切已接受档展开菜单全选后点「移入计划」。
 * 预期：结果提示「成功 2 条」；两状态均 planned；勾选清除。
 * 单号：REQ-20261021-001；REQ-20260908-018（来源 plan-batch-move.test.mjs）；REQ-20260909-002
 * （来源 selection-bar-merge.test.mjs）；BUG-20261206-001（入口改经批量操作二级菜单）。 */
test('SC-REQ-BATCH-03 批量移入计划', async function test_SC_REQ_BATCH_03_批量移入计划(t) {
  // 输入：两个已接受条目 REQ-20261001-001/002
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'accepted' })], f = await i_openReqBoard(t, i_boardData({ items }));
  // 输入：① 切「已接受」档；② 展开菜单点「全选」；③ 点「移入计划」
  await i_lane(f, 'accepted');
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.selectAllButton).click();
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.planAddButton).click();
  // 预期 1：结果提示「成功 2 条」
  await expect(f.page.locator(i_SEL.batchResult), "结果提示「成功 2 条」：f.page.locator(t_SEL.batchResult)").toContainText('成功 2 条');
  // 预期 2：两状态均 planned，勾选清除
  assert.ok(items.every(it => i_readState(f, it.id).status === 'planned'), '两状态均 planned，勾选清除');
  await expect(f.page.locator(i_SEL.listCheckedInputs), "两状态均 planned，勾选清除：f.page.locator(t_SEL.listCheckedInputs)").toHaveCount(0);
});

/** 场景：已接受条目批量驳回回待接受，结果提示成功数、状态回 submitted 且勾选清除。
 * 输入：【数据】两个已接受条目；【界面】切已接受档全选后点「驳回待接受」。
 * 预期：结果提示「成功 2 条」；两状态均回 submitted；勾选清除。
 * 单号：REQ-20261021-001；BUG-20261206-001（入口改经批量操作二级菜单）。 */
test('SC-REQ-BATCH-04 批量驳回待接受', async function test_SC_REQ_BATCH_04_批量驳回待接受(t) {
  // 输入：两个已接受条目 REQ-20261001-001/002
  const items = [i_item(1, { status: 'accepted' }), i_item(2, { status: 'accepted' })], f = await i_openReqBoard(t, i_boardData({ items }));
  // 输入：① 切「已接受」档；② 展开菜单点「全选」；③ 点「驳回待接受」
  await i_lane(f, 'accepted');
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.selectAllButton).click();
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.planRejectButton).click();
  // 预期 1：结果提示「成功 2 条」
  await expect(f.page.locator(i_SEL.batchResult), "结果提示「成功 2 条」：f.page.locator(t_SEL.batchResult)").toContainText('成功 2 条');
  // 预期 2：两状态均回 submitted，勾选清除
  assert.ok(items.every(it => i_readState(f, it.id).status === 'submitted'), '两状态均回 submitted，勾选清除');
  await expect(f.page.locator(i_SEL.listCheckedInputs), "两状态均回 submitted，勾选清除：f.page.locator(t_SEL.listCheckedInputs)").toHaveCount(0);
});

/** 场景：已计划条目批量移出计划回已接受，结果提示成功数且勾选清除。
 * 输入：【数据】两个已计划条目；【界面】切已计划档全选后点「移出计划」。
 * 预期：结果提示「成功 2 条」；两状态均回 accepted；勾选清除。
 * 单号：REQ-20261021-001；REQ-20260908-010（来源 planned-state.test.mjs）；BUG-20261206-001
 * （入口改经批量操作二级菜单）。 */
test('SC-REQ-BATCH-05 批量移出计划', async function test_SC_REQ_BATCH_05_批量移出计划(t) {
  // 输入：两个已计划条目 REQ-20261001-001/002
  const items = [i_item(1, { status: 'planned' }), i_item(2, { status: 'planned' })], f = await i_openReqBoard(t, i_boardData({ items }));
  // 输入：① 切「已计划」档；② 展开菜单点「全选」；③ 点「移出计划」
  await i_lane(f, 'planned');
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.selectAllButton).click();
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.planRemoveButton).click();
  // 预期 1：结果提示「成功 2 条」
  await expect(f.page.locator(i_SEL.batchResult), "结果提示「成功 2 条」：f.page.locator(t_SEL.batchResult)").toContainText('成功 2 条');
  // 预期 2：两状态均回 accepted，勾选清除
  assert.ok(items.every(it => i_readState(f, it.id).status === 'accepted'), '两状态均回 accepted，勾选清除');
  await expect(f.page.locator(i_SEL.listCheckedInputs), "两状态均回 accepted，勾选清除：f.page.locator(t_SEL.listCheckedInputs)").toHaveCount(0);
});

/** 场景：批量接受部分失败保留失败项勾选，重试只补做失败条目且成功项不重复写。
 * 输入：【数据】两个待接受条目，第二项状态 POST 注入一次性 503；【界面】全选点「接受所选」，
 * 失败后不再勾选直接重试。
 * 预期：首次提示「成功 1 条，失败 1 条」并含失败原因；成功项不回滚、失败项保留原状态与勾选；
 * 重试只补做失败项（成功项 POST 不重复）。
 * 单号：REQ-20261021-001；REQ-20260906-017（来源 accept-ui.test.mjs）；BUG-20261206-001
 * （入口改经批量操作二级菜单）。 */
test('SC-REQ-BATCH-06 批量部分失败并只重试失败项', async function test_SC_REQ_BATCH_06_批量部分失败并只重试失败项(t) {
  // 输入：两个待接受条目 REQ-20261001-001/002；注入一次性故障——002 的状态 POST 返回
  // 503「第二项暂不可用」
  const a = i_item(1), b = i_item(2), f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${b.id}/status`, status: 503, body: { error: '第二项暂不可用' }, once: true });
  // 输入：① 展开菜单点「全选」；② 再展开点「接受所选」（甲成功、乙失败）
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.selectAllButton).click();
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.acceptSelectedButton).click();
  // 预期 1：首次提示「成功 1 条，失败 1 条」且含失败原因
  await expect(f.page.locator(i_SEL.batchResult), "首次提示「成功 1 条，失败 1 条」且含失败原因：f.page.locator(t_SEL.batchResult)").toContainText('成功 1 条，失败 1 条');
  await expect(f.page.locator(i_SEL.batchResult), "首次提示「成功 1 条，失败 1 条」且含失败原因：f.page.locator(t_SEL.batchResult)").toContainText('第二项暂不可用');
  // 预期 2：甲不回滚（accepted），乙保留原状态与勾选
  assert.equal(i_readState(f, a.id).status, 'accepted', '甲不回滚（accepted），乙保留原状态与勾选');
  assert.equal(i_readState(f, b.id).status, 'submitted', '批量部分失败并只重试失败项');
  await expect(i_row(f, b.id).getByRole('checkbox'), "甲不回滚（accepted），乙保留原状态与勾选：t_row(f, b.id).getByRole('checkbox')").toBeChecked();
  // 输入：③ 不重新勾选，再展开菜单点「接受所选」只重试乙
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.acceptSelectedButton).click();
  // 预期 3：重试后乙 accepted，甲的 POST 仍只有 1 次（不重复写）
  await expect.poll(() => i_readState(f, b.id).status, { message: "重试后乙 accepted，甲的 POST 仍只有 1 次（不重复写）：() => t_readState(f, b.id).status" }).toBe('accepted');
  assert.equal(f.requests('POST', `/api/item/${a.id}/status`).length, 1, '批量部分失败并只重试失败项');
  assert.equal(f.requests('POST', `/api/item/${b.id}/status`).length, 2, '批量部分失败并只重试失败项');
});

/** 场景：选择桶按档位隔离互不覆盖，已接受档动作组随选择显隐，开发中档整体隐藏批量控件。
 * 输入：【数据】三个条目分属待接受 / 已接受 / 开发中三档；【界面】跨档勾选与切档观察，展开
 * 菜单核对动作组，点全不选后回各档核对。
 * 预期：选择桶按档位隔离互不覆盖；已接受档菜单内动作组随选择显隐（有「移入计划」、无「接受
 * 所选」）；全不选只清当前档；开发中档整体隐藏批量操作入口（触发按钮与菜单都不出现）。
 * 单号：REQ-20261021-001；REQ-20260909-002（来源 selection-bar-merge.test.mjs）；
 * REQ-20260908-027（来源 selection-lane-scope.test.mjs）；REQ-20261031-004（来源
 * app-orchestration-completion.mjs#selectionRules）；BUG-20261206-001（动作组显隐改在菜单内
 * 观察，非选择档隐藏触发按钮）。 */
test('SC-REQ-BATCH-07 档位选择隔离和非选择档隐藏控件', async function test_SC_REQ_BATCH_07_档位选择隔离和非选择档隐藏控件(t) {
  // 输入：三个条目分属三档：001 待接受、002 已接受、003 开发中
  const a = i_item(1), b = i_item(2, { status: 'accepted' }), c = i_item(3, { status: 'in-progress' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b, c] }));
  // 输入：① 在待接受档勾选 001
  await i_row(f, a.id).getByRole('checkbox').check();
  // 输入：② 切已接受档勾选 002
  await i_lane(f, 'accepted');
  // 预期 1：跨档切换后不保留勾选（选择不跨档泄漏）——角标隐藏、无勾选残留
  await expect(f.page.locator(i_SEL.batchCountBadge), "跨档切换后不保留勾选（选择不跨档泄漏）：f.page.locator(t_SEL.batchCountBadge)").toBeHidden();
  await i_row(f, b.id).getByRole('checkbox').check();
  // 预期 2：已接受档菜单内动作组随选择显隐（有「移入计划」、无「接受所选」）
  await i_openBatchMenu(f);
  await expect(f.page.locator(i_SEL.planAddButton), "已接受档菜单内动作组随选择显隐（有「移入计划」、无「接受所选」）：f.page.locator(t_SEL.planAddButton)").toBeVisible();
  await expect(f.page.locator(i_SEL.acceptSelectedButton), "已接受档菜单内动作组随选择显隐（有「移入计划」、无「接受所选」）：f.page.locator(t_SEL.acceptSelectedButton)").toBeHidden();
  // 输入：③ 切回待接受档看 001
  await i_lane(f, 'submitted');
  // 预期 3：选择桶按档位隔离互不覆盖（回待接受档 001 仍勾选）
  await expect(i_row(f, a.id).getByRole('checkbox'), "选择桶按档位隔离互不覆盖（回待接受档 001 仍勾选）：t_row(f, a.id).getByRole('checkbox')").toBeChecked();
  // 输入：③b 切已接受档展开菜单点「全不选」——只清当前档（执行后菜单收起）
  await i_lane(f, 'accepted');
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.selectNoneButton).click();
  // 预期 3b：已接受档清空、角标隐藏
  await expect(f.page.locator(i_SEL.batchCountBadge), "已接受档清空：f.page.locator(t_SEL.batchCountBadge)").toBeHidden();
  await expect(i_row(f, b.id).getByRole('checkbox'), "已接受档清空：t_row(f, b.id).getByRole('checkbox')").not.toBeChecked();
  // 输入：③c 切回待接受档
  await i_lane(f, 'submitted');
  // 预期 3c：清空仅当前档——待接受档 001 的勾选不受其他档全不选影响
  await expect(i_row(f, a.id).getByRole('checkbox'), "清空仅当前档——待接受档 001 的勾选不受其他档全不选影响：t_row(f, a.id).getByRole('checkbox')").toBeChecked();
  // 输入：④ 切开发中档
  await i_lane(f, 'developing');
  // 预期 4：开发中档整体隐藏批量操作入口（触发按钮与菜单都不出现）
  await expect(f.page.locator(i_SEL.batchMenuToggle), "开发中档整体隐藏批量操作入口：f.page.locator(t_SEL.batchMenuToggle)").toBeHidden();
  await expect(f.page.locator(i_SEL.batchMenu), "开发中档整体隐藏批量操作入口：f.page.locator(t_SEL.batchMenu)").toBeHidden();
});

/** 场景：批量接受在途时接受菜单项与勾选框禁用、页面不发第二个请求；重复提交的服务端约定
 * （已接受条目再接受被拒、状态不被二次改写）经页面同源请求通道直连验证，放行后最终 accepted。
 * 输入：【数据】一个待接受条目，状态 POST 真实受理后回包被闸门挂起；【界面】全选点「接受
 * 所选」，在途期间经页面同源通道直发重复接受请求，最后放行闸门。
 * 预期：在途期间接受菜单项与勾选框禁用、页面不发第二个请求；服务端拒绝重复接受（403 点名
 * accepted）且状态不被二次改写；放行后条目最终 accepted。
 * 单号：REQ-20261021-001；REQ-20260908-027（来源 selection-lane-scope.test.mjs）；
 * BUG-20261206-001（在途禁用改在展开的批量菜单内观察）。 */
test('SC-REQ-BATCH-08 批量接受在途禁止重复操作', async function test_SC_REQ_BATCH_08_批量接受在途禁止重复操作(t) {
  // 输入：一个待接受条目 REQ-20261001-001；注入响应阶段挂起故障——001 的状态 POST 真实受理
  // 后（条目已落 accepted）回包被人工闸门挂起（REQ-20261208-005 决定一：服务端防线要在服务端
  // 真实处理后验证，传输层挂起时服务端还没见到请求）
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/status`, phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：① 展开菜单点「全选」；② 再展开点「接受所选」（流转期间菜单保持展开）
    await i_openBatchMenu(f);
    await f.page.locator(i_SEL.selectAllButton).click();
    await i_openBatchMenu(f);
    await f.page.locator(i_SEL.acceptSelectedButton).click();
    // 预期 1：在途期间接受菜单项与勾选框禁用（页面防线）
    await expect(f.page.locator(i_SEL.acceptSelectedButton), "在途期间接受菜单项与勾选框禁用：f.page.locator(t_SEL.acceptSelectedButton)").toBeDisabled();
    await expect(i_row(f, a.id).getByRole('checkbox'), "在途期间接受菜单项与勾选框禁用：t_row(f, a.id).getByRole('checkbox')").toBeDisabled();
    // 预期 2：页面不产生第二个 POST（仅 1 次）
    await expect.poll(() => f.requests('POST', `/api/item/${a.id}/status`).length, { message: "页面不得产生第二个 POST（仅 1 次）：() => f.requests('POST', `/api/item/${a.id}/status`).length" }).toBe(1);
    // 预期 2（续，REQ-20261208-005 决定一）：重复提交的服务端防线——已受理为 accepted 后，同样的
    // 接受请求经页面同源请求通道直连被拒（网页端不允许 accepted → accepted），状态不被二次改写
    const origin = new URL(f.page.url()).origin;
    const duplicate = await f.page.request.post(`${origin}/api/item/${a.id}/status`, { data: { to: 'accepted' } });
    assert.equal(duplicate.status(), 403, `已受理为 accepted 后重复接受应被服务端拒绝（实际 ${duplicate.status()}：${JSON.stringify(await duplicate.json().catch(() => null))}）`);
    assert.match(String((await duplicate.json().catch(() => null))?.error || ''), /accepted/, `拒绝文案应点名当前状态 accepted：${JSON.stringify(await duplicate.json().catch(() => null))}`);
    assert.equal(i_readState(f, a.id).status, 'accepted', '被拒的重复提交不得改写状态');
  // 输入：③ 释放闸门放行请求
  } finally { gate.resolve(); }
  // 预期 3：放行后条目最终 accepted
  await expect.poll(() => i_readState(f, a.id).status, { message: "放行后条目最终 accepted：() => t_readState(f, a.id).status" }).toBe('accepted');
});

/**
 * 场景：批量接受中仅一份状态文件写入失败，成功项不回滚，解除后只重试失败项。
 * 输入：【文件】待接受A/B；【故障】B的runtime/status写入EIO；【界面】批量菜单全选接受，解除故障再接受保留勾选项。
 * 预期：首次成功1失败1，B文件不变；第二次B成功，A/B各只有一条接受历史，Git零提交。
 * 单号：REQ-20261031-004；来源plan-failure.mjs#partialFailureMixedResults。
 * 单号：BUG-20261206-001（入口改经批量操作二级菜单）。
 */
test('SC-REQ-BATCH-09 文件写入部分失败与精确重试', async function test_SC_REQ_BATCH_09_文件写入部分失败与精确重试(t) {
  // 输入：【文件】待接受A/B；【故障】B的runtime/status写入EIO；【界面】批量菜单全选接受，解除故障再接受保留勾选项。
  const a = i_item(1), b = i_item(2), f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  const file = `${i_BOARD_ROOT}/runtime/status/${b.id}.json`, before = f.environment.fs.readTextFile(file);
  const remove = liteFs.t_inject({ op: 'writeFileSync', matches: path => path.includes('/runtime/status/') && path.includes(b.id), code: 'EIO' });
  try {
    await i_openBatchMenu(f);
    await f.page.locator(i_SEL.selectAllButton).click();
    await i_openBatchMenu(f);
    await f.page.locator(i_SEL.acceptSelectedButton).click();
    await expect(f.page.locator(i_SEL.batchResult), "SC-REQ-BATCH-09 文件写入部分失败与精确重试：f.page.locator(t_SEL.batchResult)").toContainText('成功 1 条，失败 1 条');
    assert.equal(i_readState(f, a.id).status, 'accepted', '成功项不应回滚');
    assert.equal(f.environment.fs.readTextFile(file), before, '失败项状态和历史必须逐字不变');
    await expect(i_row(f, b.id).getByRole('checkbox'), "SC-REQ-BATCH-09 文件写入部分失败与精确重试：t_row(f, b.id).getByRole('checkbox')").toBeChecked();
  } finally { remove(); }
  // 输入：等上一轮流转彻底收尾（刷新返回后菜单才收起，触发按钮回到未展开）再重新展开菜单
  await expect(f.page.locator(i_SEL.batchMenuToggle), "SC-REQ-BATCH-09 上一轮流转应收尾（菜单收起）：f.page.locator(t_SEL.batchMenuToggle)").toHaveAttribute('aria-expanded', 'false');
  await i_openBatchMenu(f);
  await f.page.locator(i_SEL.acceptSelectedButton).click();
  await expect.poll(() => i_readState(f, b.id).status, { message: "SC-REQ-BATCH-09 文件写入部分失败与精确重试：() => t_readState(f, b.id).status" }).toBe('accepted');
  assert.equal(i_readState(f, a.id).history.length, 1, '成功项只记录一次流转');
  assert.equal(i_readState(f, b.id).history.length, 1, '失败尝试不得计入历史');
  assert.equal(f.requests('POST', `/api/item/${a.id}/status`).length, 1, '成功项不能重复请求');
  assert.equal(f.requests('POST', `/api/item/${b.id}/status`).length, 2, '失败项显式重试一次');
  assert.equal(f.environment.git.i_log().length, 0, '批量状态流转不能产生Git提交');
});


/**
 * 场景：批量接受首条响应在途时切项目，停止尚未发送的后续条目。
 * 输入：【文件】主项目三条待接受、第二项目空看板；【网络】首条状态响应闸门；【界面】批量菜单全选接受后切第二项目并放行。
 * 预期：仅首条在发起项目accepted，其余仍submitted；新项目无旧勾选、旧反馈和隐式写入。
 * 单号：REQ-20261031-004；来源items-business.mjs#batchTransitions 项目身份守卫。
 * 单号：BUG-20261206-001（入口改经批量操作二级菜单）。
 */
test('SC-REQ-BATCH-10 切项目停止剩余批量请求', async function test_SC_REQ_BATCH_10_切项目停止剩余批量请求(t) {
  // 输入：【文件】主项目三条待接受、第二项目空看板；【网络】首条状态响应闸门；【界面】批量菜单全选接受后切第二项目并放行。
  const items = [i_item(1), i_item(2), i_item(3)], other = '/mock/batch-second';
  const f = await i_openReqBoard(t, i_boardData({ items, seed(fs) {
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) fs.mkdirSync(`${other}/agent-team-board/${dir}`);
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, counters: { requirement: 0, bug: 0 } }));
    const registry = JSON.parse(fs.readTextFile(i_REGISTRY_FILE)); registry.projects.push(other); fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify(registry));
  } }));
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: /\/api\/item\/[^/]+\/status$/, phase: 'response', wait: gate.promise, once: true });
  try {
    await i_openBatchMenu(f);
    await f.page.locator(i_SEL.selectAllButton).click();
    await i_openBatchMenu(f);
    await f.page.locator(i_SEL.acceptSelectedButton).click();
    await expect.poll(() => f.requests('POST', /\/status$/).length, { message: "SC-REQ-BATCH-10 切项目停止剩余批量请求：() => f.requests('POST', /\\/status$/).length" }).toBe(1);
    await f.page.locator('#projectSel').selectOption(other); await expect(f.page.locator(i_SEL.reqRows), "SC-REQ-BATCH-10 切项目停止剩余批量请求：f.page.locator(t_SEL.reqRows)").toHaveCount(0);
    gate.resolve(); await expect.poll(() => f.requests('POST', /\/status$/).filter(r => !!r.response).length, { message: "SC-REQ-BATCH-10 切项目停止剩余批量请求：() => f.requests('POST', /\\/status$/).filter(r => !!r.response).length" }).toBe(1);
    await expect(f.page.locator(i_SEL.listCheckedInputs), "SC-REQ-BATCH-10 切项目停止剩余批量请求：f.page.locator(t_SEL.listCheckedInputs)").toHaveCount(0);
    assert.equal(items.filter(a => i_readState(f, a.id).status === 'accepted').length, 1, '只应接受已经发出的首条');
    assert.equal(items.filter(a => i_readState(f, a.id).status === 'submitted').length, 2, '切项目应阻止未发出的两条');
    assert.equal(f.requests('POST', /\/status$/).length, 1, '旧批量任务不能在新项目继续请求');
    assert.equal(f.environment.fs.listDir(`${other}/agent-team-board/runtime/status`).length, 0, '新项目不能接收旧批量变更');
  } finally { gate.resolve(); }
});

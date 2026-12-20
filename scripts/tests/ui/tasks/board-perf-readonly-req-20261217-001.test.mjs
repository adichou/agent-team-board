// REQ-20261217-001 SPEC-04 浏览器诊断入口 boardPerf 只读语义的黑盒用例。
// 断言口径：真实打开看板、真实点击条目发起详情加载（记录由 scripts/web/actions/http.mjs 的
// i_recordBoardPerf 写入页面内存）；随后核对诊断入口在 window 上的暴露形态为「getter 访问器、
// 无 setter、快照冻结」——该形态从机制上排除经全局的任何写操作生效（push / 元素改写 / 整体重新
// 赋值都落在被冻结的只读快照或被无 setter 拦下），记录内容仍可读取且字段契约不变（字段语义由
// BUG-20261203-005 既有用例守护，本单不重复断言具体取值）。
// 页面内经 globalThis 访问诊断入口（globalThis === window），测试文件保持 Node 全局口径、
// 不需要额外授予浏览器全局名。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_lane, i_row, i_SEL } from '../../lib/req-selectors.mjs';

// 真实轮询等待条件成立；超时后以断言失败收口——保证行为未实现时用例以 ERR_ASSERTION
// 红灯呈现，而不是等待超时（等待本身交给 expect.poll，不用固定睡眠猜时序）。
async function f_pollAssert(condition, message, timeoutMs = 10_000) {
  try {
    await expect.poll(condition, { timeoutMs, message }).toBe(true);
  } catch {
    assert.ok(false, `${message}（等待 ${timeoutMs} 毫秒后仍未成立）`);
  }
}

/**
 * 场景：打开看板并点开条目详情，诊断入口出现详情加载记录后，核对 window.boardPerf 的只读
 * 暴露形态与快照冻结（SPEC-04 只读口径）。
 * 输入：【页面】一条已提交条目，打开看板切到对应档位并点击条目（真实详情加载）。
 * 预期：1) window.boardPerf 出现至少一条记录且记录可读、requestId 字段契约保持；
 *       2) window.boardPerf 经 getter 访问器暴露（无 setter、非可写数据属性）；
 *       3) 读到的记录快照被冻结（经全局的写操作无法生效）。
 * 单号：REQ-20261217-001（SPEC-04）
 */
test('testBoardPerfGlobalExposedAsReadOnlySnapshot', async function testBoardPerfGlobalExposedAsReadOnlySnapshot(t) {
  // 输入：一条已提交条目；看板打开后切到「已提交」档并点开详情（真实发起 /api/item/<id> 加载）
  const item = i_item(1, { status: 'submitted' });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  await i_lane(f, 'submitted');
  await i_row(f, item.id).click();
  await expect(f.page.locator(i_SEL.drawerTitle), '打开条目后详情应渲染完成').toBeVisible();
  // 预期 1：真实详情加载应产生诊断记录，且经全局读取的记录与既有消费契约兼容
  await f_pollAssert(async () => await f.page.evaluate(() => (globalThis.boardPerf || []).length) > 0,
    'globalThis.boardPerf（window.boardPerf）应保留本次详情加载记录');
  const records = await f.page.evaluate(() => JSON.parse(JSON.stringify(globalThis.boardPerf)));
  assert.ok(records.every((record) => typeof record.requestId === 'string' && record.requestId.length > 0),
    '诊断记录经只读入口应可读取且 requestId 字段契约不变');
  // 预期 2 / 3：window.boardPerf 应为「getter 访问器 + 无 setter + 冻结快照」的只读暴露
  const exposure = await f.page.evaluate(() => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'boardPerf');
    return descriptor === undefined ? null : {
      hasGetter: typeof descriptor.get === 'function',
      hasSetter: descriptor.set !== undefined,
      isWritableData: descriptor.writable === true,
      snapshotFrozen: Object.isFrozen(globalThis.boardPerf),
    };
  });
  assert.ok(exposure, '详情加载后 window.boardPerf 应已定义（诊断入口存在）');
  assert.equal(exposure.hasGetter, true, 'boardPerf 应经 getter 访问器暴露只读快照');
  assert.equal(exposure.hasSetter, false, 'boardPerf 访问器不得提供 setter（整体重新赋值必须被拦下）');
  assert.equal(exposure.isWritableData, false, 'boardPerf 不得是可写数据属性');
  assert.equal(exposure.snapshotFrozen, true, '读到的记录快照应被冻结（push / 元素改写不得生效）');
});

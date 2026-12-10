import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_openReqBoard, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

/**
 * 场景：请求达到性能日志阈值时，空项目仍可从首页初始化。
 * 输入：未初始化项目，阈值为 0，从首页点击初始化。
 * 预期：初始化前显示引导且无运行目录，初始化后看板、配置和请求日志均可用。
 * 单号：BUG-20261209-001。
 */
test('testInitRemainsAvailableWhenPerfLoggingIsEnabled', async function testInitRemainsAvailableWhenPerfLoggingIsEnabled(t) {
  const originalThreshold = process.env.ATB_PERF_THRESHOLD_MS;
  t.after(() => {
    if (originalThreshold === undefined) delete process.env.ATB_PERF_THRESHOLD_MS;
    else process.env.ATB_PERF_THRESHOLD_MS = originalThreshold;
  });
  process.env.ATB_PERF_THRESHOLD_MS = '0';
  const f = await i_openReqBoard(t, i_boardData({ uninitializedBoard: true }));
  const runtime = `${i_BOARD_ROOT}/runtime`;
  // 预期：首轮请求结束后，卡片可操作，运行目录未被日志创建。
  await expect(f.page.locator(i_SEL.initCard), '阈值为零时仍应显示初始化卡片').toBeVisible();
  assert.equal(f.environment.fs.exists(runtime), false, '初始化前性能日志不得创建运行目录');

  await f.page.locator(i_SEL.initButton).click();
  // 预期：初始化成功后，配置写入且后续看板请求照常写入日志。
  await expect(f.page.locator(i_SEL.board), '初始化后应显示看板').toBeVisible();
  assert.ok(f.environment.fs.exists(`${runtime}/config.json`), '初始化应写入配置');
  const lines = f.environment.fs.readTextFile(`${runtime}/logs/perf.log`).trim().split('\n');
  assert.ok(lines.map((line) => JSON.parse(line)).some((record) => record.kind === 'request' && record.status === 200),
    '初始化后日志应包含成功请求的 JSON 记录');
});

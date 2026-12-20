// BUG-20261217-005 用例（页面装配面）：i_openBoard 的 serve 冷启动等待在拨动时代按固定虚拟拍数
// 计（60 拍），真实世界的异步装配工作（每次 spawn 缓存穿透的 ESM 模块图加载、真实 loopback 绑定）
// 慢于拍数消耗速度时装配提前放弃。全量测试红灯的主力形态就在这一面：ui/tasks、ui/build 下
// cron-*、scheduled-release-* 等约 40 个文件、两轮 36～44 例，报错「看板 CLI 装配失败
// （atb serve 未在虚拟时钟驱动预算内退出）」（证据：runtime/dispatch/
// fulltest-2026-12-16T20-13-03-977Z.log）。
// 覆盖面（登记在条目 test-cases.md 的 SC-03）：冻结 lite-timer 时钟后开板（cron 系页面用例的
// 既有装配顺序，litenviRun 每次 spawn 穿透 ESM 缓存、atb CLI 模块图 88+ 模块全量重载），CLI
// 入口模块加载慢于拨动时代的预算时，开板不抛装配失败，等到 serve 真正退出并完成页面就绪。
// 等待方式（REQ-20261217-008 修订）：f_ensureServer 在真实时钟窗口内启动 serve（解冻 → 纯等
// 退出 → 重冻结），不设预算、无放弃分支——慢加载只是真实时间多花一段；20 秒竞赛守护退役
//（真实定时器竞赛被 lint 清零），挂死由运行器按文件预算兜底。
// 已知边界（与根因同源，等待方式修订后消失）：拨动时代装配放弃会让在途 serve 在门面还原后外溢
// 真实世界（实测重启真实 8888 看板）——i_openBoard 不暴露 CLI 句柄，本文件无法像 bin 侧用例
// 那样加防外溢围栏；装配等待改为等到真正退出后，该外溢路径随之消失。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 慢加载注入（模块边界，真实加载照常执行）：装载钩子对命中的 atb.mjs 按轮转数配置先空转指定
// 次数的事件循环再交还默认装载器。配置经状态文件传递——Node 22 起 register 装载钩子跑在独立
// 线程，globalThis 不共享（本单对照实验实测），文件是测试与钩子线程的协调通道：开板前经 lite-fs
// 在「门面未 mock」窗口直写真实盘、收尾在还原 lite-fs 后删除（删除后钩子按 0 处理）。
const f_STATE_FILE = path.join(os.tmpdir(), `atb-serve-slow-load-ui-${process.pid}.json`); // 进程内唯一，不跨文件泄漏
register('data:text/javascript,' + encodeURIComponent(`
import fs from 'node:fs';
export async function load(url, context, next) {
  const turns = String(url).split('?')[0].endsWith('/scripts/atb.mjs')
    ? (() => { try { return Number(JSON.parse(fs.readFileSync('${f_STATE_FILE}', 'utf8')).atb) || 0; } catch { return 0; } })()
    : 0;
  for (let i = 0; i < turns; i++) await new Promise((resolve) => setImmediate(resolve));
  return next(url, context);
}`), { parentURL: import.meta.url });

const f_EPOCH = Date.parse('2026-12-11T08:00:00.000Z');
// 轮转数取值依据：拨动时代 lite-board 驱动预算 60 拍 × 每拍约 25 次事件循环轮转 ≈ 1500 次；
// 注入 4000 次确定性超过预算（红灯不依赖机器负载边际）。等待方式修订（REQ-20261217-008）后
// 保留同一注入量：它等价于一段确定的额外加载耗时，装配等待照常等到 CLI 真正加载完成。
const f_SLOW_TURNS = 4000;

/**
 * 场景：冻结 lite-timer 时钟后首次开板（cron 系页面用例的既有装配顺序），CLI 入口模块加载慢于
 * 拨动时代的预算（确定性等价注入：atb.mjs 装载先空转 4000 次事件循环轮转再真实加载）。
 * 输入：liteTimer.t_mock 冻结时钟；慢加载注入；i_openBoard 装配（真实时钟窗口内 spawn atb serve
 * 冷启动 + 卷复位 + 播种 + 页面 goto）。
 * 预期：开板不抛装配失败，等到 serve 真正退出并完成页面就绪：时钟冻结回用例起点、#reqView 可见、
 * #pollState 标题离开「连接中…」。
 * 单号：BUG-20261217-005（SC-03）· REQ-20261217-008（等待方式修订）
 */
test('SC-03 CLI 慢加载时开板等待等到真实加载完成且页面就绪', async function testSlowCliLoadOpenBoardCompletes(t) {
  // 输入：t_mock 冻结时钟（先于开板，与 cron 系页面用例同序）+ CLI 慢加载注入（状态文件登记）
  liteFs.t_unmock(); // 强制还原（幂等）保证登记直写真实盘——不依赖其他收尾的还原是否成功
  liteFs.writeFileSync(f_STATE_FILE, JSON.stringify({ atb: f_SLOW_TURNS }));
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => {
    liteTimer.t_unmock();
    liteFs.t_unmock(); // 本文件单用例：先还原 lite-fs 再删真实状态文件（lite-board 文件级收尾幂等）
    liteFs.rmSync(f_STATE_FILE, { force: true }); // 慢加载撤销，不污染后续用例
  });

  // 预期 1：开板完成并返回 fixture（共享装配在真实时钟窗口内启动服务，等到 CLI 真正加载完成）
  const opened = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  assert.equal(liteTimer.now(), f_EPOCH, '开板完成后虚拟时钟应冻结在用例起点（解冻窗口只包含服务启动）');

  // 预期 2：页面就绪——看板视图可见，轮询标题离开「连接中…」（首轮轮询落定）
  await opened.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await opened.page.waitForFunction(() => {
    const el = document.querySelector('#pollState');
    return !!el && el.getAttribute('title') !== '连接中…';
  }, null, { timeout: 10_000 });
  const pollTitle = await opened.page.getAttribute('#pollState', 'title');
  assert.ok(pollTitle !== '连接中…', `首轮轮询应落定：#pollState 标题应离开「连接中…」（实际：${pollTitle}）`);
});

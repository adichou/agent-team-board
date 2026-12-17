// BUG-20261217-005 红灯用例（页面装配面）：i_openBoard 的 serve 冷启动等待（lite-board
// f_waitForServeClose）与 bin 侧 serve-clock 同缺陷——驱动预算按固定虚拟拍数计（60 拍），
// 真实世界的异步装配工作（每次 spawn 缓存穿透的 ESM 模块图加载、真实 loopback 绑定）慢于
// 拍数消耗速度时装配提前放弃。全量测试红灯的主力形态就在这一面：ui/tasks、ui/build 下
// cron-*、scheduled-release-* 等约 40 个文件、两轮 36～44 例，报错「看板 CLI 装配失败
// （atb serve 未在虚拟时钟驱动预算内退出）」（证据：runtime/dispatch/
// fulltest-2026-12-16T20-13-03-977Z.log）。
// 覆盖面（登记在条目 test-cases.md 的 SC-03）：冻结 lite-timer 时钟后开板（cron 系页面用例的
// 既有装配顺序，litenviRun 每次 spawn 穿透 ESM 缓存、atb CLI 模块图 88+ 模块全量重载），CLI
// 入口模块加载慢于 60 拍驱动预算时，开板不得抛装配失败，应等到 serve 真正退出并完成页面就绪
// （等待预算按真实时间兜底）。慢加载经 node:module register 装载钩子在模块边界注入确定次数的
// 事件循环轮转（不睡真实时间），真实模块加载照常执行；红灯形态沿 BUG-20261211-008 口径由
// 20 秒竞赛守护把装配报错转成断言红灯。
// 已知边界（与根因同源，修复后消失）：现状红灯运行会让在途 serve 在门面还原后外溢真实世界
//（实测重启真实 8888 看板）——i_openBoard 不暴露 CLI 句柄，本文件无法像 bin 侧红灯用例那样
// 加防外溢围栏；装配等待改为等到真正退出后，该外溢路径随之消失。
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
const f_GUARD_MS = 20_000; // 守护上限：修复后开板秒级完成；异常挂死时 20 秒足够判负
// 轮转数取值依据：lite-board 驱动预算 60 拍 × 每拍约 25 次事件循环轮转 ≈ 1500 次；注入 4000 次
// 确定性超过预算（红灯不依赖机器负载边际），修复后真实时间预算（秒级）远大于 4000 次轮转的真实耗时。
const f_SLOW_TURNS = 4000;

// 开板带守护：装配报错如实带出（装配问题与行为红灯分开呈现）；work 先落定即撤销守护定时器
//（Promise.race 不取消败者，不撤销会让 20 秒原生句柄挂在事件循环上）。
async function f_openBoardGuarded(t, provided) {
  let opened = null;
  let bootError = null;
  let revokeGuard = () => {};
  const work = i_openBoard(t, provided).then(
    (fixture) => { opened = fixture; },
    (error) => { bootError = error; },
  ).finally(() => revokeGuard());
  await Promise.race([
    work,
    // 守护：race 数组成员内的执行器定时器（lint 放行的超时竞赛形态），只作挂死兜底，不用于时序判定
    new Promise((resolve) => {
      const id = setTimeout(() => resolve(), f_GUARD_MS);
      revokeGuard = () => { clearTimeout(id); resolve(); };
    }),
  ]);
  return { opened, bootError };
}

/**
 * 场景：冻结 lite-timer 时钟后首次开板（cron 系页面用例的既有装配顺序），CLI 入口模块加载慢于
 * 60 拍驱动预算（确定性等价注入：atb.mjs 装载先空转 4000 次事件循环轮转再真实加载）。
 * 输入：liteTimer.t_mock 冻结时钟；慢加载注入；i_openBoard 装配（spawn atb serve 冷启动 + 卷复位
 * + 播种 + 页面 goto）。
 * 预期：开板不抛「看板 CLI 装配失败（atb serve 未在虚拟时钟驱动预算内退出）」，应按真实时间继续
 * 驱动到 serve 退出并完成页面就绪：#reqView 可见、#pollState 标题离开「连接中…」。
 * 单号：BUG-20261217-005（SC-03）
 */
test('SC-03 CLI 慢加载时开板等待按真实时间兜底完成且页面就绪', async function testSlowCliLoadOpenBoardCompletes(t) {
  // 输入：t_mock 冻结时钟（先于开板，与 cron 系页面用例同序）+ CLI 慢加载注入（状态文件登记）
  liteFs.t_unmock(); // 强制还原（幂等）保证登记直写真实盘——不依赖其他收尾的还原是否成功
  liteFs.writeFileSync(f_STATE_FILE, JSON.stringify({ atb: f_SLOW_TURNS }));
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => {
    liteTimer.t_unmock();
    liteFs.t_unmock(); // 本文件单用例：先还原 lite-fs 再删真实状态文件（lite-board 文件级收尾幂等）
    liteFs.rmSync(f_STATE_FILE, { force: true }); // 慢加载撤销，不污染后续用例
  });

  // 预期 1：开板完成并返回 fixture（现状红灯点：60 拍驱动预算在 CLI 加载完成前耗尽 → 装配失败）
  const { opened, bootError } = await f_openBoardGuarded(t, i_boardData({ items: [i_item(1)] }));
  assert.ok(opened || bootError, `CLI 模块慢加载下开板应在 ${f_GUARD_MS / 1000} 秒守护内完成`);
  assert.ok(opened, `开板不得因固定拍数预算耗尽而放弃（现状红灯：${bootError ? bootError.message.slice(0, 400) : '无'}）`);

  // 预期 2：页面就绪——看板视图可见，轮询标题离开「连接中…」（首轮轮询落定）
  await opened.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await opened.page.waitForFunction(() => {
    const el = document.querySelector('#pollState');
    return !!el && el.getAttribute('title') !== '连接中…';
  }, null, { timeout: 10_000 });
  const pollTitle = await opened.page.getAttribute('#pollState', 'title');
  assert.ok(pollTitle !== '连接中…', `首轮轮询应落定：#pollState 标题应离开「连接中…」（实际：${pollTitle}）`);
});

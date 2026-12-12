// REQ-20261211-001：serve 等待的虚拟时钟驱动装配（测试共享装配，不进生产链路）。
// serve 的启动轮询与探活复探等待改从 litenvi-node/lite-timer.mjs 导入 setTimeout 后，测试先把时钟
// 切成虚拟时钟，再按「排空待处理事件 → 推进虚拟时钟 → 再排空」逐轮驱动等待到退出——时序由事件
// 排空保证，不靠并发、不靠真实时间、不靠轮询等待；未 t_mock 时 lite-timer 原样转发原生定时器，
// 线上行为不变。
import liteTimer from 'litenvi-node/lite-timer.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

// 文件私有：排空 Node 事件队列——反复 setImmediate 让路，使已就绪的 I/O 回调与微任务全部沉淀。
// 虚拟时钟冻结时被驱动方唯一能继续的条件就是虚拟定时器——排空不再产生新事件即停在等待上，
// 「先排空再推进」的先后顺序由此保证（推进之前 serve 已处于等待状态）。
async function f_settleEvents(turns = 25) {
  for (let turn = 0; turn < turns; turn++) await new Promise((resolve) => setImmediate(resolve));
}

// 进入虚拟时钟世界并登记用例收尾还原（t_mock 幂等；还原后同文件真实启动看板服务的用例不受影响）。
export function i_mockServeClock(t) {
  liteTimer.t_mock();
  t.after(() => { liteTimer.t_unmock(); });
}

// 逐轮驱动等待：「排空 → 推进 stepMs → 排空」循环，直到 isSettled 为真或轮数用尽。
// 只做装配与驱动，不做断言——serve 是否如期退出由用例体断言；等待仍挂在原生定时器上时推进无效，
// 轮数用尽仍未 settled，即为「等待未接 lite-timer」的红灯形态。
export async function i_driveServeTicks(stepMs, maxSteps, isSettled) {
  await f_settleEvents();
  for (let step = 0; step < maxSteps && !isSettled(); step++) {
    await liteTimer.t_advanceMs(stepMs);
    await f_settleEvents();
  }
}

// 冻结时钟下等待虚拟 serve CLI 关闭（BUG-20261211-009：bin 侧装配与 008 页面装配同缺陷面）。
// serve 的启动等待改走 lite-timer 后（REQ-20261211-001），装配先 t_mock 冻结时钟再 spawn `atb serve`
// 时，纯 waitForClose 永不返回。等待关闭与虚拟时钟驱动并行：t_advanceMs 未冻结（原生透传）时维持
// 纯等待，既有不冻结路径行为不变；冻结态按本文件既有节拍逐轮推进（step 200ms 与启动轮询同拍，
// 轮数上限覆盖 serve 两处等待预算：启动轮询 25×200ms + 探活复探 10×250ms 合计至多 45 拍，取 60 留
// 裕量）；子进程先关即返，轮数用尽仍未关按装配失败抛错（不挂死、不静默），由用例守护或断言收场。
// stderr 取值可以是字符串或取值函数（装配期早于 stderr 聚齐，用 getter 供失败消息取当前值）。
// 装配纪律：与 f_waitForServeClose（lite-board，008）同模式——本链引用 lite-timer，链内携带幂等
// t_mock；lite-child_process 的 t_mock 由调用方装配（bin 侧世界逐例显式 t_mock），本函数只读关闭事件。
export async function i_waitForServeClose(child, stderr) {
  const frozen = await liteTimer.t_advanceMs(0).then(() => true, () => false);
  if (!frozen) return liteChildProcess.waitForClose(child);
  liteTimer.t_mock();
  let closed = false;
  const closing = liteChildProcess.waitForClose(child).then((result) => { closed = true; return result; });
  await i_driveServeTicks(200, 60, () => closed);
  if (!closed) {
    const detail = typeof stderr === 'function' ? stderr() : String(stderr ?? '');
    throw new Error(`serve 装配失败（atb serve 未在虚拟时钟驱动预算内退出）：${detail.slice(0, 2000)}`);
  }
  return closing;
}

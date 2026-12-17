// REQ-20261211-001：serve 等待的虚拟时钟驱动装配（测试共享装配，不进生产链路）。
// serve 的启动轮询与探活复探等待改从 litenvi-node/lite-timer.mjs 导入 setTimeout 后，测试先把时钟
// 切成虚拟时钟，再按「排空待处理事件 → 推进虚拟时钟 → 再排空」逐轮驱动等待到退出——时序由事件
// 排空保证，不靠并发、不靠真实时间、不靠轮询等待；未 t_mock 时 lite-timer 原样转发原生定时器，
// 线上行为不变。
// BUG-20261217-005：放弃判据改按真实时间计。serve 的真实装配工作（ESM 模块图加载、端口绑定）落在
// 真实世界的异步 I/O 上，固定拍数预算几十毫秒真实时间就烧完——高负载下装配在守护就绪前放弃
//（全量测试 44 例装配超时红灯），驱动循环改为「真实预算内逐拍驱动照旧，预算用尽才放弃」，拍数
// 只作防护性兜底。本文件只从 lite-timer 导入默认门面（未导入 Date），裸 Date.now() 恒为宿主真实
// 时钟——虚拟时钟冻结不影响真实预算的计量。
import liteTimer from 'litenvi-node/lite-timer.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

// 装配等待的真实时间预算（毫秒）：拍数的真实消耗速度随宿主负载浮动，不能作为放弃判据；真实预算
// 取 20 秒——高负载下秒级的真实装配耗时绰绰有余，又与装配用例的 20 秒竞赛守护同量级（预算先到
// 即如实放弃，不拖到运行器超时）。两份装配等待（本文件与 lite-board）共用同一取值。
export const i_ASSEMBLY_REAL_BUDGET_MS = 20_000;
// 防护性拍数兜底：只在真实预算计量失效（如 isSettled 永不成立且时钟停滞）时防失控。每拍含约
// 50 次事件循环让渡与一次推进，20 秒真实预算内可达拍数远小于十万——预算先到，此值不参与放弃。
export const i_ASSEMBLY_TICK_CEIL = 100_000;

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

// 逐轮驱动等待：「排空 → 推进 stepMs → 排空」循环，直到 isSettled 为真、轮数用尽或真实预算到期。
// 只做装配与驱动，不做断言——serve 是否如期退出由用例体断言；等待仍挂在原生定时器上时推进无效，
// 轮数用尽仍未 settled，即为「等待未接 lite-timer」的红灯形态。BUG-20261217-005：循环条件增加
// 真实时钟上限——调用方给足轮数时（装配等待），拍数不再是放弃原因，真实预算用尽才放弃。
export async function i_driveServeTicks(stepMs, maxSteps, isSettled) {
  await f_settleEvents();
  const deadline = Date.now() + i_ASSEMBLY_REAL_BUDGET_MS;
  for (let step = 0; step < maxSteps && !isSettled() && Date.now() < deadline; step++) {
    await liteTimer.t_advanceMs(stepMs);
    await f_settleEvents();
  }
}

// 冻结时钟下等待虚拟 serve CLI 关闭（BUG-20261211-009：bin 侧装配与 008 页面装配同缺陷面）。
// serve 的启动等待改走 lite-timer 后（REQ-20261211-001），装配先 t_mock 冻结时钟再 spawn `atb serve`
// 时，纯 waitForClose 永不返回。等待关闭与虚拟时钟驱动并行：t_advanceMs 未冻结（原生透传）时维持
// 纯等待，既有不冻结路径行为不变；冻结态按本文件既有节拍逐轮推进（step 200ms 与启动轮询同拍）。
// BUG-20261217-005：放弃判据改按真实时间计——拍数上限只作防护性兜底（i_ASSEMBLY_TICK_CEIL），
// 真实预算（i_ASSEMBLY_REAL_BUDGET_MS）内 serve 的真实装配工作再慢（慢模块加载、高负载）都继续
// 逐拍驱动到退出；子进程先关即返，真实预算用尽仍未关按装配失败抛错（不挂死、不静默），由用例
// 守护或断言收场。放弃前先收场在途 serve：显式终止虚拟子进程并等其退出（EXPECT-03）——否则门面
// 还原后这个半路 serve 会落到真实世界继续执行（实测会探测真实 8888、误重启开发者的看板）。
// stderr 取值可以是字符串或取值函数（装配期早于 stderr 聚齐，用 getter 供失败消息取当前值）。
// 装配纪律：与 f_waitForServeClose（lite-board，008）同模式——本链引用 lite-timer，链内携带幂等
// t_mock；lite-child_process 的 t_mock 由调用方装配（bin 侧世界逐例显式 t_mock），本函数只读关闭事件。
export async function i_waitForServeClose(child, stderr) {
  const frozen = await liteTimer.t_advanceMs(0).then(() => true, () => false);
  if (!frozen) return liteChildProcess.waitForClose(child);
  liteTimer.t_mock();
  let closed = false;
  const closing = liteChildProcess.waitForClose(child).then((result) => { closed = true; return result; });
  await i_driveServeTicks(200, i_ASSEMBLY_TICK_CEIL, () => closed);
  if (!closed) {
    // SIGKILL 直接收场（真实与虚拟世界对已退出子进程的 kill 都安全返回 false，不抛错）。
    child.kill('SIGKILL');
    // 终止后关闭事件经微任务送达（虚拟世界）或由真实 kill 触发（不冻结路径不会到这里）；竞速上限
    // 只防真实世界异常（如 kill 失败），不是时序判定——收场失败也让装配失败如实抛出。
    await Promise.race([
      closing.then(() => {}, () => {}),
      new Promise((resolve) => { setTimeout(resolve, 2000); }),
    ]);
    const detail = typeof stderr === 'function' ? stderr() : String(stderr ?? '');
    throw new Error(`serve 装配失败（atb serve 未在装配等待真实预算 ${i_ASSEMBLY_REAL_BUDGET_MS / 1000} 秒内退出）：${detail.slice(0, 2000)}`);
  }
  return closing;
}

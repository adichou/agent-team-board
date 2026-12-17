// REQ-20261217-008：serve 装配等待的「真实时钟窗口」原语（测试共享装配，不进生产链路）。
// serve 启动后半段停在一个 200 毫秒轮询定时器上，此前靠「排空 → 拨 200ms → 再排空」的拨动循环
// 等命令退出；拨动分不清命令在加载模块还是在轮询，高负载下拍数在加载期被烧光（全量 44 例误报
// 装配失败）。新口径：spawn 前若时钟已冻结，先记下用例设定的虚拟时刻并解冻，在真实时钟下等命令
// 退出（退出码非 0 由调用方按装配失败处理），服务就绪后把时钟冻结回记下的时刻——解冻到重冻结
// 之间只有服务启动，没有用例业务；用例业务全部发生在重冻结之后，看到的仍是自己设定的时间。
// 时序约束（为什么解冻必须先于 spawn）：lite-timer 的 t_unmock 会丢弃挂在冻结时钟上的未触发
// 定时器——serve 自己排的 200ms 轮询定时器若在解冻前挂上虚拟时钟会被丢弃、命令挂死；先解冻再
// spawn，serve 的定时器全部落在原生透传上（真实句柄），重冻结时它们已随命令退出全部完成。
// BUG-20261217-005 留下的「真实预算 + 放弃竞速」随拨动循环一并退役：等待不设预算，等不到退出
// 即由运行器按文件预算兜底，装配失败只由退出码非 0 判定（口径不变）。
import liteTimer from 'litenvi-node/lite-timer.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

// 进入虚拟时钟世界并登记用例收尾还原（t_mock 幂等；还原后同文件真实启动看板服务的用例不受影响）。
export function i_mockServeClock(t) {
  liteTimer.t_mock();
  t.after(() => { liteTimer.t_unmock(); });
}

// 文件私有：冻结时钟下在「真实时钟窗口」内执行一段 serve 装配等待。探测冻结（t_advanceMs 未冻结
// 时抛错，经 Promise 链归结成布尔——两态对静态分析保持未知，两条路径都可达）；冻结时先记录用例
// 起点（liteTimer.now()）再解冻，work 结束（含抛错）后按记下的时刻重新冻结、有错再如实抛出；
// 未冻结原样执行。重冻结不用 finally：装配纪律的静态检查（atb/no-unmocked-litenvi-in-test）把
// finally 段的调用计为清理而非装配，t_mock 放进 finally 会让所有走本链的用例报「缺少 t_mock」。
// 窗口内不要做用例业务：解冻会丢弃解冻前已挂在虚拟时钟上的未触发定时器（见文件头时序约束），
// 窗口只允许包含服务启动与对它的等待。
async function f_unfreezeWindow(work) {
  const frozen = await liteTimer.t_advanceMs(0).then(() => true, () => false);
  if (!frozen) return work();
  const savedNow = liteTimer.now();
  liteTimer.t_unmock();
  let settled = null;
  let windowError = null;
  try {
    settled = await work();
  } catch (error) {
    windowError = error;
  }
  liteTimer.t_mock({ now: savedNow });
  if (windowError) throw windowError;
  return settled;
}

// 冻结时钟下等待虚拟 serve CLI 关闭（真实时钟窗口）：解冻 → 纯等待退出 → 重冻结。装配失败由
// 调用方按退出码判定（本函数不设预算、无放弃分支）；未冻结路径维持纯等待，既有不冻结用例不变。
// 装配纪律：本链引用 lite-timer（探测与重冻结），链内携带重冻结 t_mock（atb/no-unmocked-litenvi-
// in-test）；lite-child_process 的 t_mock 由调用方装配（bin 侧世界逐例显式 t_mock），本函数只读
// 关闭事件。
export async function i_waitForServeClose(child) {
  return f_unfreezeWindow(() => liteChildProcess.waitForClose(child));
}

// 冻结时钟下把一段「spawn serve 并等待退出」整体放进真实时钟窗口执行（自 spawn、拿不到子进程
// 句柄的用例入口）：窗口先解冻再执行 work，保证 serve 排下的轮询定时器落在原生透传上（时序约束）；
// work 落定后时钟冻结回用例起点。serve 是否如期退出由 work 内部与用例体断言。
export async function i_runServeOnRealClock(work) {
  return f_unfreezeWindow(work);
}

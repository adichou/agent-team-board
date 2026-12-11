// 定时发布域 action（REQ-20261210-013）：提醒状态查询的读取薄壳与两条提醒路径的收敛。
// 数据面：GET /api/scheduled-release/state（服务端返回 { pending, plan, activeRun }）。
// 业务面（View–Action 契约）：状态查询 / 「同一（计划, 运行）只弹一次」的记录判定归 action；
// 提示框 DOM 与跳转发布模块归 View（经 components 注入 showReminderDialog / gotoBuildRelease）。
// 两条提醒路径（README SC-5 / SC-6）：
// - 启动前提醒 remindOnLaunch：用户点 AI 分析 / AI 开发面板的启动按钮时调用——存在未发布定时
//   发布计划即弹（不阻塞启动，调用方不等待、失败静默）；弹出时记「启动已提醒」标记。
// - 轮询检测提醒 pollReminder：主轮询调用——pending 且 activeRun 在场、该（计划, 运行）组合
//   未弹过才弹；弹出即记录（localStorage atb.scheduledRelease.reminded，刷新不重复弹）。
//   「启动已提醒」标记（atb.scheduledRelease.launchReminded）用于吸收启动后紧随的同一计划
//   首个在途运行——启动时已提醒过，轮询侧只补记录不再弹，标记随即清除；换一个运行（下一次
//   执行）会再弹（频繁提示促使用户尽早发布）。
import { i_fetchApi } from './http.mjs';

// 弹出记录：计划编号:运行编号 → true。localStorage 不可用（隐私模式等）按会话内记录降级，
// 不阻塞提醒本身。
const f_REMINDED_KEY = 'atb.scheduledRelease.reminded';
// 启动已提醒标记：{ planId, at }。同启动弹窗的吸收依据，见文件头说明。
const f_LAUNCH_REMINDED_KEY = 'atb.scheduledRelease.launchReminded';

function f_readRemindedKeys() {
  try {
    const raw = localStorage.getItem(f_REMINDED_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((k) => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

function f_markRemindedKey(key) {
  const list = f_readRemindedKeys();
  if (list.includes(key)) return;
  list.push(key);
  try { localStorage.setItem(f_REMINDED_KEY, JSON.stringify(list)); } catch (error) { console.debug('scheduled-release：提醒记录写入失败（存储不可用），退化为会话内记录', error); }
}

function f_readLaunchReminded() {
  try {
    const raw = localStorage.getItem(f_LAUNCH_REMINDED_KEY);
    const rec = raw ? JSON.parse(raw) : null;
    return rec && typeof rec.planId === 'string' ? rec : null;
  } catch {
    return null;
  }
}

function f_markLaunchReminded(planId) {
  try { localStorage.setItem(f_LAUNCH_REMINDED_KEY, JSON.stringify({ planId, at: new Date().toISOString() })); } catch (error) { console.debug('scheduled-release：启动提醒标记写入失败（存储不可用），仅本次会话生效', error); }
}

function f_clearLaunchReminded(planId) {
  const rec = f_readLaunchReminded();
  if (!rec || rec.planId !== planId) return;
  try { localStorage.removeItem(f_LAUNCH_REMINDED_KEY); } catch (error) { console.debug('scheduled-release：启动提醒标记清除失败（存储不可用），不影响提醒记录', error); }
}

// 数据薄壳：GET 提醒状态（非 2xx 抛错，由调用方按「查询失败不提醒」承接）。
async function f_fetchState(components) {
  return i_fetchApi('/api/scheduled-release/state', {}, components.state.project);
}

// View 只提供提示框展示与导航能力；何时弹 / 是否已弹过的判定归 action。
function f_createScheduledReleaseInteractionActions(components) {
  const { state, showReminderDialog, gotoBuildRelease } = components;

  // 展示一条提醒（plan 载荷交 View 渲染）；「去发布」按钮的跳转委托 View 回调。
  function f_show(reminder) {
    if (!showReminderDialog || !reminder || !reminder.plan) return;
    showReminderDialog({
      plan: reminder.plan,
      activeRun: reminder.activeRun || null,
      onGoRelease: () => gotoBuildRelease?.(reminder.plan.id),
    });
  }

  // 启动前提醒（SC-5）：存在未发布定时发布计划即弹。查询或展示失败记录后跳过——提醒不得
  // 阻塞或破坏启动流程（调用方 fire-and-forget，不等本函数完成即继续创建任务）。
  async function remindOnLaunch() {
    try {
      const st = await f_fetchState({ state });
      if (!st || !st.pending || !st.plan) return;
      f_markLaunchReminded(st.plan.id);
      f_show(st);
    } catch (error) { console.debug('scheduled-release：启动前提醒查询失败，本轮不提醒（不阻塞启动）', error); }
  }

  // 轮询检测提醒（SC-6）：pending 且在途运行在场、该（计划, 运行）未弹过才弹。启动已提醒的
  // 同计划首个在途运行只补记录不再弹（吸收启动弹窗，见文件头），标记随即清除。
  async function pollReminder() {
    try {
      const st = await f_fetchState({ state });
      if (!st || !st.pending || !st.plan || !st.activeRun || !st.activeRun.runId) return;
      const key = `${st.plan.id}:${st.activeRun.runId}`;
      if (f_readRemindedKeys().includes(key)) return;
      f_markRemindedKey(key);
      const launch = f_readLaunchReminded();
      if (launch && launch.planId === st.plan.id) {
        f_clearLaunchReminded(st.plan.id); // 启动时已提醒：本次只补记录，不再弹
        return;
      }
      f_show(st);
    } catch (error) { console.debug('scheduled-release：轮询提醒查询失败，本轮不提醒（不阻塞轮询链）', error); }
  }

  return { remindOnLaunch, pollReminder };
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_scheduledReleaseActions = { fetchState: f_fetchState, createScheduledReleaseInteractionActions: f_createScheduledReleaseInteractionActions };

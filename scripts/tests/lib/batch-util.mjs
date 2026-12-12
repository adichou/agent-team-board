// AI 开发任务模块（批量实施）页面用例脚手架：任务面板打开入口 + 批次/运行账本种子。
// 账本形状对齐 lib/batch.mjs 落账字段（batches/<batchId>/batch.json、runs/<runId>/run.json），
// 只种生产读取侧实际消费的字段；页面断言一律走真实入口渲染，不读内部实现。
import { i_openBoard, i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item } from './lite-board.mjs';

export { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item };

const f_T0 = '2026-11-01T04:00:00Z';
// 私有：遗留种子账本固定编号（批次机制取消后仅供 i_seedBatch/i_seedRun 种子自用）
const f_BATCH_ID = 'batch-20261101-040000-00c1';
const f_RUN_ID = 'run-20261101-040000-00a1';

// REQ-20261201-012：批次账本种子 i_seedBatch（与其账本拼装 f_batchLedger）随批次机制取消退役——
// loop 世界运行态由 runtime/dispatch/runs/<runId>/run.json（无 batchId）推导；i_listRuns 只在展示
// 历史批次记录时读旧账本，没有用例需要再种新批次账本。淘汰记录见 BUG-20261204-001 test-cases.md。

// run.json 种子：phase 终态 reported/blocked/failed 原样透出到记录页；存量缺字段（P09）传 null 删键
export function i_seedRun(fs, patch = {}) {
  const run = {
    runId: f_RUN_ID,
    batchId: f_BATCH_ID,
    itemId: patch.itemId || 'REQ-20261001-001',
    owner: 'seed-owner',
    executor: 'zcode',
    createdAt: f_T0,
    startedAt: f_T0,
    phase: 'reported',
    childSessionId: null,
    attempts: 1,
    cancelRequested: false,
    reason: null,
    reportRef: null,
    finishedAt: f_T0,
    ...patch,
  };
  if (run.omitFields) for (const key of run.omitFields) delete run[key];
  delete run.omitFields;
  const dir = `${i_BOARD_ROOT}/runtime/dispatch/runs/${run.runId}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify(run));
  return run;
}

// 打开任务模块「AI 开发」子面板（默认）或指定模式。
// 页面时钟经 i_openBoard 的 pageClock 统一入口装配（REQ-20261208-006）；轮询由用例推进触发。
// 面板数据仍经真实 /api/batch/current 读取，保留 checkBatch 的实际收尾与快照语义。
async function f_openTask(t, { mode = 'develop', seed, ...options } = {}) {
  const f = await i_openBoard(t, { ...options, seed(fs) {
    // REQ-20261212-001：开发并发度缺省为 3（并发模式：上报不再当场合回、在途不再互斥）。经本脚手架打开
    // 「AI 开发」面板的既有用例验证的都是并发度 = 1 的现行流程，这里把样例项目显式固定为 1，
    // 用例断言不受缺省值变化影响；验证并发模式本身的用例自带样例世界，不经本入口。
    if (mode === 'develop') {
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
    }
    if (seed) seed(fs);
  } });
  // 共享上下文不挂 init 脚本：页面装载后直写浏览快照，再带 view 参数重进（历史派发用例同法，
  // 该批用例已随 REQ-20261209-003 淘汰删除）
  await f.page.evaluate(([key, snapshot]) => sessionStorage.setItem(key, JSON.stringify(snapshot)), [`atb.viewstate:${i_PROJECT_ROOT}`, { v: 1, view: 'runs', batchMode: mode }]);
  const url = new URL(f.page.url());
  url.searchParams.set('view', 'runs');
  await f.page.goto(url.href);
  const drawer = f.page.locator('#batchDrawer');
  await drawer.locator('.batch-modes').waitFor();
  return f;
}

export async function i_openDevelop(t, options = {}) {
  const f = await f_openTask(t, { mode: 'develop', ...options });
  // 有批次渲染状态 chip，无批次渲染启动区——两者其一即面板就绪
  await f.page.waitForSelector('#batchDrawer .dev-start, #batchDrawer .chip.batch-st');
  return f;
}

export async function i_openRefine(t, options = {}) {
  return f_openTask(t, { mode: 'refine', ...options });
}

// 已处理/待处理等计数行（.task-stats）


// 二级页签切换（纯前端，无请求）：overview / queue / prompt / records
export async function i_openPane(f, pane) {
  await f.page.locator(`#batchDrawer .task-pane-tab[data-task-pane="${pane}"]`).click();
  return f.page.locator(`#batchDrawer .task-pane[data-pane="${pane}"]:not(.hidden)`);
}


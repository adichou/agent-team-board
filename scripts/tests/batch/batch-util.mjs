// AI 开发任务模块（批量实施）页面用例脚手架：任务面板打开入口 + 批次/运行账本种子。
// 账本形状对齐 lib/batch.mjs 落账字段（batches/<batchId>/batch.json、runs/<runId>/run.json），
// 只种生产读取侧实际消费的字段；页面断言一律走真实入口渲染，不读内部实现。
import { openBoard, BOARD_ROOT, PROJECT_ROOT, boardData, item } from '../lite-board.mjs';

export { BOARD_ROOT, PROJECT_ROOT, boardData, item };

const T0 = '2026-11-01T04:00:00Z';
export const BATCH_ID = 'batch-20261101-040000-00c1';
export const RUN_ID = 'run-20261101-040000-00a1';

// batch.json 种子（缺省为「执行中」一轮；字段与 createBatch 落账同形，多余键不落）
export function batchLedger(patch = {}) {
  const batch = {
    batchId: BATCH_ID,
    mode: 'zcode',
    agent: 'subagent',
    projectRoot: PROJECT_ROOT,
    createdAt: T0,
    lastActivityAt: T0,
    candidates: [],
    prompt: '主调度提示词正文（占位，页面提示词页签展示用）',
    status: 'running',
    pauseRequested: false,
    abortRequested: false,
    currentRunId: null,
    ...patch,
  };
  return { batch, patch };
}

export function seedBatch(fs, patch = {}) {
  const { batch } = batchLedger(patch);
  const dir = `${BOARD_ROOT}/runtime/dispatch/batches/${batch.batchId}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/batch.json`, JSON.stringify(batch));
  return batch;
}

// run.json 种子：phase 终态 reported/blocked/failed 原样透出到记录页；存量缺字段（P09）传 null 删键
export function seedRun(fs, patch = {}) {
  const run = {
    runId: RUN_ID,
    batchId: BATCH_ID,
    itemId: patch.itemId || 'REQ-20261001-001',
    owner: 'seed-owner',
    executor: 'zcode',
    createdAt: T0,
    startedAt: T0,
    phase: 'reported',
    childSessionId: null,
    attempts: 1,
    cancelRequested: false,
    reason: null,
    reportRef: null,
    finishedAt: T0,
    ...patch,
  };
  if (run.omitFields) for (const key of run.omitFields) delete run[key];
  delete run.omitFields;
  const dir = `${BOARD_ROOT}/runtime/dispatch/runs/${run.runId}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify(run));
  return run;
}

// 打开任务模块「AI 开发」子面板（默认）或指定模式。
// 默认保持原生轮询；timerMock 用例在每次导航后重新启用 gate，由用例显式推进。
// 面板数据仍经真实 /api/batch/current 读取，保留 checkBatch 的实际收尾与快照语义。
async function openTask(t, { mode = 'develop', ...options } = {}) {
  const f = await openBoard(t, options);
  // 共享上下文不挂 init 脚本：页面装载后直写浏览快照，再带 view 参数重进（dispatch.test.mjs 同法）
  await f.page.evaluate(([key, snapshot]) => sessionStorage.setItem(key, JSON.stringify(snapshot)), [`atb.viewstate:${PROJECT_ROOT}`, { v: 1, view: 'runs', batchMode: mode }]);
  const url = new URL(f.page.url());
  url.searchParams.set('view', 'runs');
  await f.page.goto(url.href);
  const drawer = f.page.locator('#batchDrawer');
  await drawer.locator('.batch-modes').waitFor();
  if (options.timerMock) await f.environment.timers.t_setTimerMock(options.timerMock);
  return f;
}

export async function openDevelop(t, options = {}) {
  const f = await openTask(t, { mode: 'develop', ...options });
  // 有批次渲染状态 chip，无批次渲染启动区——两者其一即面板就绪
  await f.page.waitForSelector('#batchDrawer .dev-start, #batchDrawer .chip.batch-st');
  return f;
}

export async function openRefine(t, options = {}) {
  return openTask(t, { mode: 'refine', ...options });
}

// 已处理/待处理等计数行（.task-stats）
export function stats(f) {
  return f.page.locator('#batchDrawer .task-stats');
}

// 二级页签切换（纯前端，无请求）：overview / queue / prompt / records
export async function openPane(f, pane) {
  await f.page.locator(`#batchDrawer .task-pane-tab[data-task-pane="${pane}"]`).click();
  return f.page.locator(`#batchDrawer .task-pane[data-pane="${pane}"]:not(.hidden)`);
}

// 读回批次账本（断言 UI 动作的真实落账后果）
export function readBatchLedger(f, batchId = BATCH_ID) {
  return JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/batches/${batchId}/batch.json`));
}

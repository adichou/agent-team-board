// 单项时限超时强杀路径（SC-DISPATCH-20）：真实调度全文加载，lite-timer 虚拟时钟只替换
// scheduler/codex-adapter 两个模块的时间边界——生产 60 分钟看门狗经 advanceMs 确定性推过，
// 不再依赖原链的 150ms 注入（BUG-20260910-012 间歇失败根源）。测试进程仅重绑子进程、
// 进程面与上述时间边界，调度与执行逻辑不替换。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_openBoard, i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_readState } from '../../lib/lite-board.mjs';

const f_modules = ['scheduler', 'codex-adapter', 'codex-preflight'].map(name => new URL(`../../../lib/${name}.mjs`, import.meta.url).href);
const f_child = 'data:text/javascript,' + encodeURIComponent(`import cp from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-child_process.mjs'))}; export const spawn = cp.spawn, spawnSync = cp.spawnSync, execFileSync = cp.execFileSync;`);
const f_processModule = import.meta.resolve('litenvi-node/lite-process.mjs');
const f_timerModule = import.meta.resolve('litenvi-node/lite-timer.mjs');
const f_timerPrepend = `import { liteProcess as process } from ${JSON.stringify(f_processModule)};\nimport { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(f_timerModule)};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === 'node:child_process' && ${JSON.stringify(f_modules)}.includes(context.parentURL)) return { url: ${JSON.stringify(f_child)}, shortCircuit: true };
  return next(specifier, context);
}
export async function load(url, context, next) {
  const result = await next(url, context);
  if (${JSON.stringify(f_modules.slice(0, 2))}.includes(url)) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_readJson = (f, path) => JSON.parse(f.environment.fs.readTextFile(path));

/**
 * 场景：真实调度对挂死执行强杀——开启派发后执行不退出，推进虚拟时钟越过生产单项时限
 *（60 分钟默认），看门狗 SIGINT 回收执行并落账 failed(timeout)，失败条目不自动重派且
 * 不阻塞后续已计划条目正常派发（BUG-20260906-006 尝试预算语义的超时路径）。
 * 输入：【文件】两条已计划需求与显式 CLI/模型派发设置；【命令】执行流回线程事件后挂起
 *（gate 不退出）；【界面】开启自动派发，等待当前执行与强杀结算。【时钟】lite-timer 从固定
 * 纪元起步，advanceMs 推进（虚拟时钟仅注入 scheduler/codex-adapter）。
 * 预期：- run 进入 running、记录线程、条目在执行者启动前已被调度器认领（in-progress、owner 为条目编号，
 *         REQ-20261129-003 SPEC-01：调度器先认领拿到工作区再启动执行者；本项目非 Git，没有工作区）
 *       - 推过 60 分钟后 run=failed、reason=timeout、明细含「超过单项时限（60 分钟）」，
 *         attempt 记 SIGINT、尝试预算恰 1 次不跨 run 重置
 *       - 执行器不因超时暂停（enabled 保持开启、无暂停原因），被强杀的执行不再占据当前执行位
 *         （REQ-20261124-004：收尾后如实复算等待原因并立即补派下一条，当前执行位随即让给后续条目）
 *       - 失败条目不产生第二个 run；第二条已计划条目被正常派发进入 running
 * 单号：REQ-20260906-003（来源 scheduler-unclaimed.test.mjs timeout-sleep 段；BUG-20260906-006 /
 * BUG-20260910-012）；REQ-20261129-003（SPEC-01 调度器先认领，修订三处条目状态断言与运行目录取数）。
 */
test('SC-DISPATCH-20 超时强杀：SIGINT 回收、failed(timeout) 落账、不重派不阻塞', async function test_SC_DISPATCH_20_超时强杀_SIGINT_回收_failed_timeout_落账_不重派不阻塞(t) {
  const gate = Promise.withResolvers();
  // 时钟先于世界进入虚拟：页面首查 dispatch/status 即经 schedulerFor 建调度器并 start()，
  // loop 链的 tick 定时器必须落在冻结世界（后 mock 会把首链留在原生真实时钟上）
  liteTimer.t_unmock();
  liteTimer.t_mock({ now: '2026-10-08T04:00:00.000Z' });
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' }), i_item(2, { status: 'planned' })], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, codex: { cliPath: '/mock/bin/codex-hang', cliPathExplicit: true, enabled: false, allowNonGit: true, retries: 0, modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' } } }));
  }, setup() {
    mgr.t_defineUserCommand('codex-hang', {
      i_runSync(argv) {
        if (argv.includes('models')) return { status: 0, stdout: JSON.stringify({ models: [{ slug: 'test-model', supported_reasoning_levels: ['high'] }] }), stderr: '' };
        return { status: 0, stdout: 'codex exec --json --output-last-message --skip-git-repo-check\n', stderr: '' };
      },
      i_run(argv, ctx, proc) {
        proc.stdout.write('{"type":"thread.started","thread_id":"hang-thread"}\n');
        gate.promise.then(() => { proc.emit('exit', 0, null); proc.emit('close', 0, null); });
      },
    });
    liteFs.chmodSync('/mock/bin/codex-hang', 0o755);
  } }));
  const settingsFile = `${i_BOARD_ROOT}/runtime/dispatch/settings.json`, runsDir = `${i_BOARD_ROOT}/runtime/dispatch/runs`;
  let runId;
  try {
    await f.page.evaluate(([key, value]) => sessionStorage.setItem(key, JSON.stringify(value)), [`atb.viewstate:${i_PROJECT_ROOT}`, { v: 1, view: 'runs', batchMode: 'codex' }]);
    const url = new URL(f.page.url()); url.searchParams.set('view', 'runs'); await f.page.goto(url.href);
    // 输入：开启自动派发（首轮派发在开启时同步发生，看门狗落在冻结世界）
    await f.page.locator('#cxToggle').check();
    await expect.poll(() => !!f.requests('POST', '/api/dispatch/codex/toggle').at(-1)?.serverResponse, { message: "SC-DISPATCH-20 超时强杀：SIGINT 回收、failed(timeout) 落账、不重派不阻塞：() => !!f.requests('POST', '/api/dispatch/codex/toggle').at(-1)?.serverResponse" }).toBe(true);
    assert.equal(f.requests('POST', '/api/dispatch/codex/toggle').at(-1).serverResponse.status, 200, '开启应成功');
    // 预期 1：真实调度同步领取——当前执行可见、run running、线程已记录、条目已被调度器认领（先认领后启动执行者）
    await expect(f.page.locator('#cxStopCurrent'), "真实调度同步领取——当前执行可见、run running、线程已记录、条目保持 planned：f.page.locator('#cxStopCurrent')").toBeVisible({ timeout: 15_000 });
    runId = f.requests('GET', '/api/dispatch/status').at(-1).serverResponse.json.current.runId;
    const runFile = `${runsDir}/${runId}/run.json`;
    await expect.poll(() => f_readJson(f, runFile).phase, { message: "真实调度同步领取——当前执行可见、run running、线程已记录、条目保持 planned：() => f_readJson(f, runFile).phase" }).toBe('running');
    assert.equal(f_readJson(f, runFile).threadId, 'hang-thread', '执行线程应已持久化');
    assert.equal(f_readJson(f, runFile).attempts.length, 1, '初始尝试恰一次');
    assert.equal(i_readState(f, 'REQ-20261001-001').status, 'in-progress', '执行者启动前调度器应以条目编号认领（REQ-20261129-003 SPEC-01）');
    assert.equal(i_readState(f, 'REQ-20261001-001').owner, 'REQ-20261001-001', '认领 owner 应为条目编号');

    // 输入：推进虚拟时钟越过生产单项时限（60 分钟默认；途中 900 次 tick < 时钟循环上限）
    await liteTimer.t_advanceMs(60 * 60_000);
    // 预期 2：强杀落账 failed(timeout)——SIGINT 回收、明细保留真实时限、预算不跨 run 重置
    await expect.poll(() => f_readJson(f, runFile).phase, { message: "强杀落账 failed(timeout)——SIGINT 回收、明细保留真实时限、预算不跨 run 重置：() => f_readJson(f, runFile).phase" }).toBe('failed');
    assert.equal(f_readJson(f, runFile).result.reason, 'timeout', '结算原因应为超时');
    assert.ok(f_readJson(f, runFile).result.detail.includes('超过单项时限（60 分钟）'), `明细应含真实时限：${f_readJson(f, runFile).result.detail}`);
    assert.equal(f_readJson(f, runFile).attempts.length, 1, '尝试预算不得跨 run 重置');
    assert.equal(f_readJson(f, runFile).attempts[0].signal, 'SIGINT', '看门狗应以 SIGINT 中断执行');
    assert.equal(i_readState(f, 'REQ-20261001-001').status, 'in-progress', '超时不改变认领状态：条目仍由条目编号持有，等待人工处理');

    // 预期 3：执行器不因超时暂停——开关保持开启、无暂停原因；被强杀的执行不再占据当前执行位
    //（REQ-20261124-004 收尾即补派：当前执行位随即让给下一条，不再要求出现「空窗」观测点）
    assert.equal(f_readJson(f, settingsFile).codex.enabled, true, '超时不是环境级失败，开关应保持开启');
    const status = await f.environment.http.request('GET', `/api/dispatch/status?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
    assert.equal(status.json.paused, false, '超时不得暂停执行器');
    assert.ok(status.json.current === null || status.json.current.runId !== runId, `被强杀的执行应让出当前执行位：${JSON.stringify(status.json.current)}`);

    // 预期 4：失败条目不重派，后续已计划条目正常派发
    await liteTimer.t_advanceMs(30_000);
    // 运行目录里另有认领时落的手工收口账本目录（manual-<条目编号>，任何认领都会产生），只数调度器的 run- 目录
    const runIds = f.environment.fs.listDir(runsDir).filter(id => id.startsWith('run-'));
    assert.equal(runIds.length, 2, '失败条目不得被自动重派出第二个 run');
    const nextId = runIds.find(id => id !== runId);
    await expect.poll(() => f_readJson(f, `${runsDir}/${nextId}/run.json`).phase, { message: "失败条目不重派，后续已计划条目正常派发：() => f_readJson(f, `${runsDir}/${nextId}/run.json`).phase" }).toBe('running', { timeout: 15_000 });
    assert.equal(f_readJson(f, `${runsDir}/${nextId}/run.json`).itemId, 'REQ-20261001-002', '失败项不得阻塞后续条目派发');
    assert.equal(i_readState(f, 'REQ-20261001-001').status, 'in-progress', '后续派发不得改写超时条目的状态');
    assert.equal(i_readState(f, 'REQ-20261001-002').status, 'in-progress', '后续条目同样由调度器先认领再派发');
  } finally {
    gate.resolve();
    liteTimer.t_unmock();
  }
});

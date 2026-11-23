import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_openBoard, i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item } from '../../lib/lite-board.mjs';

// 测试进程仅重绑原生子进程与信号边界，三个生产模块全文加载，调度和执行逻辑不替换。
const f_modules = ['scheduler', 'codex-adapter', 'codex-preflight'].map(name => new URL(`../../lib/${name}.mjs`, import.meta.url).href);
const f_child = 'data:text/javascript,' + encodeURIComponent(`import cp from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-child_process.mjs'))}; export const spawn = cp.spawn, spawnSync = cp.spawnSync, execFileSync = cp.execFileSync;`);
const f_processModule = import.meta.resolve('litenvi-node/lite-process.mjs');
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === 'node:child_process' && ${JSON.stringify(f_modules)}.includes(context.parentURL)) return { url: ${JSON.stringify(f_child)}, shortCircuit: true };
  return next(specifier, context);
}
export async function load(url, context, next) {
  const result = await next(url, context);
  if (${JSON.stringify(f_modules.slice(0, 2))}.includes(url)) return { ...result, source: ${JSON.stringify(`import { liteProcess as process } from ${JSON.stringify(f_processModule)};\n`)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

/**
 * 场景：正式派发页面开启真实调度并出现当前执行，停止确认取消不发停止请求。
 * 输入：【文件】已计划条目、明确CLI及模型；【命令】Codex版本/帮助/目录和执行流在环境边界提供，执行退出闸门挂起；【界面】开自动派发，点停止并取消，最后关闭派发并结束外部进程。
 * 预期：真实后端enabled持久化，当前运行由真实调度创建；取消后仍running、零stop POST；关闭后enabled=false，执行收尾释放且无新派发。
 * 单号：REQ-20261031-004；来源app-controls-completion.mjs#stopCancellationMakesNoRequest、settings-api.mjs#dispatchSettingsRoundtrip 开关段。
 */
test('SC-DISPATCH-16 当前执行停止取消与开关持久化', async function test_SC_DISPATCH_16_当前执行停止取消与开关持久化(t) {
  // 输入：【文件】已计划条目、明确CLI及模型；【命令】Codex版本/帮助/目录和执行流在环境边界提供，执行退出闸门挂起；【界面】开自动派发，点停止并取消，最后关闭派发并结束外部进程。
  const gate = Promise.withResolvers();
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, codex: { cliPath: '/mock/bin/codex-controlled', cliPathExplicit: true, enabled: false, allowNonGit: true, modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' } } }));
  }, setup() {
    mgr.t_defineUserCommand('codex-controlled', {
      i_runSync(argv) {
        if (argv.includes('models')) return { status: 0, stdout: JSON.stringify({ models: [{ slug: 'test-model', supported_reasoning_levels: ['high'] }] }), stderr: '' };
        return { status: 0, stdout: 'codex test --json --output-last-message --skip-git-repo-check\n', stderr: '' };
      },
      i_run(argv, ctx, proc) {
        proc.stdout.write('{"type":"thread.started","thread_id":"controlled-thread"}\n');
        gate.promise.then(() => { proc.emit('exit', 0, null); proc.emit('close', 0, null); });
      },
    });
    liteFs.chmodSync('/mock/bin/codex-controlled', 0o755);
  } }));
  await f.page.evaluate(([key, value]) => sessionStorage.setItem(key, JSON.stringify(value)), [`atb.viewstate:${i_PROJECT_ROOT}`, { v: 1, view: 'runs', batchMode: 'codex' }]);
  const url = new URL(f.page.url()); url.searchParams.set('view', 'runs'); await f.page.goto(url.href);
  let runId;
  try {
    await expect(f.page.locator('#cxToggle'), "SC-DISPATCH-16 当前执行停止取消与开关持久化：f.page.locator('#cxToggle')").not.toBeChecked(); await f.page.locator('#cxToggle').check();
    await expect.poll(() => !!f.requests('POST', '/api/dispatch/codex/toggle').at(-1)?.serverResponse, { message: "SC-DISPATCH-16 当前执行停止取消与开关持久化：() => !!f.requests('POST', '/api/dispatch/codex/toggle').at(-1)?.serverResponse" }).toBe(true);
    assert.equal(f.requests('POST', '/api/dispatch/codex/toggle').at(-1).serverResponse.status, 200, JSON.stringify(f.requests('POST', '/api/dispatch/codex/toggle').at(-1).serverResponse.json), '当前执行停止取消与开关持久化');
    await expect(f.page.locator('#cxStopCurrent'), "SC-DISPATCH-16 当前执行停止取消与开关持久化：f.page.locator('#cxStopCurrent')").toBeVisible({ timeout: 15_000 });
    runId = f.requests('GET', '/api/dispatch/status').at(-1).serverResponse.json.current.runId;
    assert.equal(f.requests('GET', '/api/dispatch/status').at(-1).serverResponse.json.waiting, null, '真实执行期间不能显示等待原因');
    assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`)).codex.enabled, true, '真实开关应持久化开启');
    const runFile = `${i_BOARD_ROOT}/runtime/dispatch/runs/${runId}/run.json`;
    assert.equal(JSON.parse(f.environment.fs.readTextFile(runFile)).phase, 'running', '当前执行应由真实调度启动');
    await f.page.locator('#cxStopCurrent').click(); await f.page.locator('.confirm-wrap').getByRole('button', { name: '取消', exact: true }).click();
    assert.equal(f.requests('POST', '/api/dispatch/codex/stop').length, 0, '取消停止确认不能发停止请求');
    assert.equal(JSON.parse(f.environment.fs.readTextFile(runFile)).phase, 'running', '取消后当前执行仍在运行');
    await expect(f.page.locator('#cxStopCurrent'), "SC-DISPATCH-16 当前执行停止取消与开关持久化：f.page.locator('#cxStopCurrent')").toBeEnabled();
    await f.page.locator('#cxToggle').uncheck();
    await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`)).codex.enabled, { message: "SC-DISPATCH-16 当前执行停止取消与开关持久化：() => JSON.parse(f.environment.fs.readTextFile(`${t_BOARD_ROOT}/runtime/dispatch/settings.json`)).codex.enable" }).toBe(false);
  } finally {
    gate.resolve();
    if (runId) await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/runs/${runId}/run.json`)).phase, { timeout: 20_000 , message: "SC-DISPATCH-16 当前执行停止取消与开关持久化：() => JSON.parse(f.environment.fs.readTextFile(`${t_BOARD_ROOT}/runtime/dispatch/runs/${runId}/run.json`)).pha"}).not.toBe('running');
  }
});

/**
 * 场景：真实派发等待区分空队列与依赖阻塞，用户标题作为文字展示。
 * 输入：【文件】空项目或两条已计划依赖未满足的需求，标题含HTML；【命令】只读CLI预检通过、执行命令不得启动；【界面】开启派发读等待说明再关闭。
 * 预期：空队列说明等待已计划项；依赖场景准确两项及前置单号，标题转义；两种场景均不产生执行记录。
 * 单号：REQ-20261031-004；来源dispatch-flow.mjs#domainVocabsAndRules。
 */
test('SC-DISPATCH-19 空队列与依赖等待真实文案', async function test_SC_DISPATCH_19_空队列与依赖等待真实文案(t) {
  // 输入：【文件】空项目或两条已计划依赖未满足的需求，标题含HTML；【命令】只读CLI预检通过、执行命令不得启动；【界面】开启派发读等待说明再关闭。
  for (const blocked of [false, true]) {
    const a = i_item(1, { status: 'planned', title: '<b>标题</b>' }), b = i_item(2, { status: 'planned' }), prerequisite = i_item(3);
    const f = await i_openBoard(t, i_boardData({ items: blocked ? [a, b, prerequisite] : [], seed(fs) {
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, codex: { cliPath: '/mock/bin/codex-wait', cliPathExplicit: true, enabled: false, allowNonGit: true, modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' } } }));
      if (blocked) fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/policies.json`, JSON.stringify({ version: 1, items: { [a.id]: { dependsOn: [prerequisite.id] }, [b.id]: { dependsOn: [prerequisite.id] } } }));
    }, setup() {
      mgr.t_defineUserCommand('codex-wait', { i_runSync: () => ({ status: 0, stdout: 'codex test --json --output-last-message --skip-git-repo-check\n', stderr: '' }), i_run() { throw new Error('等待场景不得启动模型'); } });
      liteFs.chmodSync('/mock/bin/codex-wait', 0o755);
    } }));
    await f.page.evaluate(key => sessionStorage.setItem(key, JSON.stringify({ v: 1, view: 'runs', batchMode: 'codex' })), `atb.viewstate:${i_PROJECT_ROOT}`);
    const url = new URL(f.page.url()); url.searchParams.set('view', 'runs'); await f.page.goto(url.href);
    try {
      await f.page.locator('#cxToggle').check();
      await expect(f.page.locator('#batchDrawer'), "SC-DISPATCH-19 空队列与依赖等待真实文案：f.page.locator('#batchDrawer')").toContainText(blocked ? '依赖阻塞：2 项' : '队列已空：等待已计划条目');
      const status = f.requests('GET', '/api/dispatch/status').at(-1).serverResponse.json;
      assert.equal(status.waiting.kind, blocked ? 'deps-blocked' : 'empty', '说明应来自真实调度等待原因');
      if (blocked) {
        await expect(f.page.locator('#batchDrawer'), "SC-DISPATCH-19 空队列与依赖等待真实文案：f.page.locator('#batchDrawer')").toContainText('<b>标题</b>');
        await expect(f.page.locator('#batchDrawer b').filter({ hasText: '标题' }), "SC-DISPATCH-19 空队列与依赖等待真实文案：f.page.locator('#batchDrawer b').filter({ hasText: '标题' })").toHaveCount(0);
        await expect(f.page.locator('#batchDrawer'), "SC-DISPATCH-19 空队列与依赖等待真实文案：f.page.locator('#batchDrawer')").toContainText(`前置未完成：${prerequisite.id}`);
      }
      assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/runtime/dispatch/runs`), false, '无可派发条目不得生成模型运行');
    } finally { if (await f.page.locator('#cxToggle').isChecked()) await f.page.locator('#cxToggle').uncheck(); }
  }
});

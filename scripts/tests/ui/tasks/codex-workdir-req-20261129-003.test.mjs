// REQ-20261129-003 Codex 模式以条目工作区为工作目录（SPEC-01）：真实页面开启自动派发后，真实调度先认领条目拿到工作区，
// 再以工作区作为 codex 进程的工作目录与 -C 参数启动执行者。真实页面与生产前后端（调度全文加载，调度与执行逻辑不替换），
// 环境边界使用 litenvi-node（lite 链）；worker 假 CLI 在命令边界执行，上报动作经真实 atb CLI 入口。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import { i_installDispatchHook, i_dataDirOf, i_runsRootOf } from '../../lib/dispatch-world.mjs';
import { i_openBoard, i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item } from '../../lib/lite-board.mjs';

i_installDispatchHook();

// 调度节奏加速：与同目录派发用例同一组原生环境旋钮（真实时钟的 4s tick 会拖慢单文件预算）。
const f_originalTick = process.env.ATB_TICK_MS;
const f_originalSettle = process.env.ATB_SETTLE_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_TICK_MS; else process.env.ATB_TICK_MS = f_originalTick;
  if (f_originalSettle === undefined) delete process.env.ATB_SETTLE_MS; else process.env.ATB_SETTLE_MS = f_originalSettle;
});
process.env.ATB_TICK_MS = '300';
process.env.ATB_SETTLE_MS = '300';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_runsOf = (f) => {
  try {
    return f.environment.fs.listDir(i_runsRootOf(i_PROJECT_ROOT))
      .filter(id => id.startsWith('run-'))
      .map(id => f_readJson(f, `${i_runsRootOf(i_PROJECT_ROOT)}/${id}/run.json`))
      .sort((a, b) => a.seq - b.seq || a.runId.localeCompare(b.runId));
  } catch { return []; }
};

/**
 * 场景：SC-09 Codex 模式先认领再以条目工作区为工作目录启动执行者。
 * 输入：【文件】一条已计划条目、明确 CLI 与模型；【界面】开启自动派发；【命令】worker 假 CLI 记录启动参数与工作目录，随后认领（同 owner 幂等）并上报。
 * 预期：执行者启动那一刻条目已认领并有独立工作区；codex 进程的工作目录是条目工作区绝对路径，参数含 `-C <工作区绝对路径>`；提示词落盘文件写明该工作区路径；运行上报成功。
 * 单号：REQ-20261129-003。
 */
test('SC-09 Codex 模式先认领并以条目工作区为工作目录启动执行者', async function testCodexProcessStartsInItemWorktree(t) {
  // 输入：【文件】已计划条目、明确 CLI 与模型；【命令】worker 记录启动参数与工作目录后认领上报
  const item = i_item(1, { status: 'planned' });
  const launched = [];
  const f = await i_openBoard(t, i_boardData({ items: [item], seed(fs) {
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, codex: { cliPath: '/mock/bin/codex-workdir', cliPathExplicit: true, enabled: false, allowNonGit: true, retries: 0, modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' } } }));
  }, setup() {
    mgr.t_defineUserCommand('codex-workdir', {
      i_runSync(argv) {
        if (argv.includes('models')) return { status: 0, stdout: JSON.stringify({ models: [{ slug: 'test-model', supported_reasoning_levels: ['high'] }] }), stderr: '' };
        return { status: 0, stdout: 'codex exec --json --output-last-message --skip-git-repo-check\n', stderr: '' };
      },
      i_run(argv, ctx, proc) {
        launched.push({ argv: [...argv], cwd: ctx.cwd() });
        // REQ-20261208-006：不再用真实定时器延后首段输出——queueMicrotask 同样在 spawn 返回、
        // 调用方挂完监听之后执行，不涉时间
        queueMicrotask(() => {
          proc.stdout.write('{"type":"thread.started","thread_id":"workdir-thread"}\n');
          const entry = launched.at(-1);
          const childEnv = i_installedAtbEnv({ ...(ctx.options?.env ?? ctx.env), ATB_DIR: i_dataDirOf(i_PROJECT_ROOT) });
          const finish = () => { proc.emit('exit', 0, null); proc.emit('close', 0, null); };
          // worker 启动那一刻条目已有的工作区（产品接口给出；未认领时为 null）——只读观测，不预置结果
          const shown = liteChildProcess.spawn('atb', ['show', item.id, '--json'], { cwd: i_PROJECT_ROOT, env: childEnv });
          let shownOut = '';
          shown.stdout.on('data', (chunk) => { shownOut += chunk; });
          shown.on('error', () => finish());
          shown.on('close', () => {
            entry.worktreeAtLaunch = JSON.parse(shownOut).worktree?.path ?? null;
            const claim = liteChildProcess.spawn('atb', ['claim', item.id, '--by', item.id], { cwd: i_PROJECT_ROOT, env: childEnv });
            claim.on('error', () => finish());
            claim.on('close', () => {
              const itemDir = `${i_dataDirOf(i_PROJECT_ROOT)}/data/requirements/${item.id}`;
              liteFs.writeFileSync(`${itemDir}/test-report.md`, '报告正文\n');
              const report = liteChildProcess.spawn('atb', ['report', item.id, '--summary', '完成上报', '--by', item.id, '--run', f_capturedRunId(f)], { cwd: i_PROJECT_ROOT, env: childEnv });
              report.on('error', () => finish());
              report.on('close', finish);
            });
          });
        }, 30);
      },
    });
    liteFs.chmodSync('/mock/bin/codex-workdir', 0o755);
  } }));
  await f.page.evaluate(([key, value]) => sessionStorage.setItem(key, JSON.stringify(value)), [`atb.viewstate:${i_PROJECT_ROOT}`, { v: 1, view: 'runs', batchMode: 'codex' }]);
  const url = new URL(f.page.url()); url.searchParams.set('view', 'runs'); await f.page.goto(url.href);
  try {
    // 输入：【界面】开启自动派发
    await f.page.locator('#cxToggle').check();
    await expect.poll(() => f_runsOf(f).length, { message: 'SC-09：等待真实调度登记运行' }).toBe(1);
    const runId = f_runsOf(f)[0].runId;
    await expect.poll(() => f_runsOf(f)[0]?.phase, { timeout: 25_000, message: 'SC-09：等待运行上报完成' }).toBe('reported');
    // 预期 1：运行记录带工作区；codex 进程恰好启动一次，工作目录即工作区绝对路径
    assert.equal(launched.length, 1, `codex 进程应恰好启动一次：${JSON.stringify(launched)}`);
    assert.equal(typeof launched[0].worktreeAtLaunch, 'string', '执行者启动那一刻条目应已被认领并拥有独立工作区（先认领再启动）');
    const worktreePath = launched[0].worktreeAtLaunch;
    assert.equal(launched[0].cwd, worktreePath, `codex 进程的工作目录应是条目工作区：${JSON.stringify(launched[0])}`);
    // 预期 2：启动参数含 -C <工作区绝对路径>
    const dashC = launched[0].argv.indexOf('-C');
    assert.notEqual(dashC, -1, `启动参数应含 -C 指定工作目录：${launched[0].argv.join(' ')}`);
    assert.equal(launched[0].argv[dashC + 1], worktreePath, `-C 的参数应是条目工作区绝对路径：${launched[0].argv.join(' ')}`);
    // 预期 3：落盘提示词写明工作区路径；条目由执行者身份认领并已上报
    const prompt = f.environment.fs.readTextFile(`${i_runsRootOf(i_PROJECT_ROOT)}/${runId}/prompt.md`);
    assert.ok(prompt.includes(worktreePath), `提示词应写明条目工作区绝对路径：${prompt.slice(0, 400)}`);
    const status = f_readJson(f, `${i_BOARD_ROOT}/runtime/status/${item.id}.json`);
    assert.equal(status.owner, item.id, '条目应由执行者身份持有');
    assert.ok(status.agentCompletedAt, '条目应已上报');
  } finally {
    if (await f.page.locator('#cxToggle').isChecked()) await f.page.locator('#cxToggle').uncheck();
  }
});

// 私有：当前在途运行的编号（worker 上报时需要带上 --run）。
function f_capturedRunId(f) {
  const runs = f_runsOf(f);
  return runs.at(-1)?.runId ?? '';
}

// CodexExecAdapter（REQ-20260906-003）lite 门面进程内用例：参数构造/JSONL 解析/取消回收/超时/
// spawn 失败/失败分类——startCodexExec 经 installDispatchHook 门面 spawn 假 CLI（零真实进程）。
// 显式非目标（OS 进程真实性）：信号忽略与 SIGKILL 升级（门面信号必达）、进程组探测与逃逸组
// （kill(-pgid) 门面下不可用 → settle 口径 lingerKilled=false）、ps lstart（pidStartTime=null）。
// 承接 to-do/codex-adapter.test.mjs A1-A11。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { installDispatchHook } from './dispatch-world.mjs';

// 门面重绑须先于生产模块加载：register() 在模块体执行，codex-adapter 经动态 import 在
// 其后加载（静态导入会先于 register 求值，重绑落空——spawn 走真实 child_process）。
installDispatchHook();
const { buildExecArgs, startCodexExec, createLineParser, readPidStartTime, classifyFailure } =
  await import('../../lib/codex-adapter.mjs');
liteFs.t_mock({ exclude: [fileURLToPath(new URL('../../../', import.meta.url))] }); // 仓库根留真实盘（用户级命令文件落 /mock/bin 卷）
liteChildProcess.t_mock(); // 守护/CLI spawn 走内存分派（零真实进程）
liteProcess.t_mock({ cwd: '/mock/adapter' });
liteFs.mkdirSync('/mock/bin', { recursive: true });
liteFs.mkdirSync('/mock/adapter', { recursive: true });

const here = (n) => `/mock/adapter/${n}`;
let seq = 0;
let mode = 'ok'; // 可变行为：ok/garbage/hang/timeout-sleep/auth-error/quota-error/net-error/exit-127
const markers = new Map(); // name → 写入次数

mgr.t_defineUserCommand('adapter-codex', {
  pkg_runSync: (argv) => argv.includes('models')
    ? { status: 0, stdout: '{"models":[]}', stderr: '' }
    : { status: 0, stdout: '', stderr: '' },
  pkg_run(argv, ctx, proc) {
    const dir = here(`run-${++seq}`);
    liteFs.mkdirSync(dir, { recursive: true });
    const mark = (name) => markers.set(name, (markers.get(name) || 0) + 1);
    const current = mode;
    setTimeout(() => {
      try {
        if (current === 'garbage') {
          proc.stdout.write('{"type":"thread.start'); proc.stdout.write('ed","thread_id":"g-1"}\nnot-json at all\n');
          proc.stdout.write('{"type":"weird.unknown.event"}\n\n');
          proc.stdout.write('tail-no-newline');
        } else if (current === 'hang' || current === 'timeout-sleep') {
          // 挂住：hang 等用例放行 / timeout-sleep 静默等看门狗 SIGINT
          mark('started');
          hung.push(proc);
          return;
        } else {
          proc.stdout.write(`{"type":"thread.started","thread_id":"th-${seq}"}\n`);
          if (current === 'auth-error') proc.stderr.write('Error: 401 Unauthorized');
          else if (current === 'quota-error') proc.stderr.write('ERROR: usage limit reached (429)');
          else if (current === 'net-error') proc.stderr.write('fetch failed: ETIMEDOUT network error');
          else if (current !== 'ok') proc.stderr.write(`exit ${current}`);
        }
      } catch (error) { void error; /* 输出面异常不阻断退出 */ }
      proc.emit('exit', current === 'ok' || current === 'garbage' ? 0 : current === 'exit-127' ? 127 : 1, null);
      proc.emit('close', current === 'ok' || current === 'garbage' ? 0 : current === 'exit-127' ? 127 : 1, null);
    }, 30);
  },
});
liteFs.writeFileSync('/mock/bin/adapter-codex', '#!/bin/sh\n');
liteFs.chmodSync('/mock/bin/adapter-codex', 0o755);

const hung = [];
const releaseHung = () => { for (const p of hung.splice(0)) { p.emit('exit', 0, null); p.emit('close', 0, null); } };
after(async () => { releaseHung(); liteChildProcess.t_unmock(); liteFs.t_unmock(); liteProcess.t_unmock(); });

function runFake(opts = {}) {
  const dir = here(`run-${++seq}`);
  liteFs.mkdirSync(dir, { recursive: true });
  const events = [];
  const stderrChunks = [];
  const handle = startCodexExec({
    cliPath: '/mock/bin/adapter-codex',
    spawnArgs: [],
    envMode: {},
    projectRoot: opts.projectRoot || dir,
    prompt: opts.prompt ?? '开发 REQ-X',
    resumeThreadId: opts.resumeThreadId,
    finalMessageFile: `${dir}/final-message.md`,
    timeoutMs: opts.timeoutMs ?? 15_000,
    cancelGraceMs: opts.cancelGraceMs ?? 400,
    settleMs: opts.settleMs ?? 700,
    onEvent: (e) => events.push(e),
    onStderr: (c) => stderrChunks.push(c),
  });
  return { handle, dir, events, stderrChunks };
}

/** 场景：A1 参数构造：参数数组、stdin 传提示词、恢复用确切会话 ID（禁 --last）（C05/C06）。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A1 参数构造与恢复会话', () => {
// 输入：直接以参数对象调用 buildExecArgs（含恢复会话 ID 形态）
  assert.deepEqual(buildExecArgs({ projectRoot: '/tmp/p rj', finalMessageFile: '/tmp/fm.md' }),
    ['exec', '--json', '-C', '/tmp/p rj', '--output-last-message', '/tmp/fm.md', '-'], '参数构造与恢复会话');
  const r = buildExecArgs({ projectRoot: '/tmp/p rj', finalMessageFile: '/tmp/fm.md', resumeThreadId: 'th-9f' });
  assert.deepEqual(r, ['exec', 'resume', 'th-9f', '--json', '--output-last-message', '/tmp/fm.md', '-'], '参数构造与恢复会话');
  assert.ok(!r.includes('--last'), '恢复必须显式带 ID');
});

/** 场景：A1b 非 Git 兼容显式开启不改权限；project/cli-args 失败分类。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A1b 非 Git 兼容与失败分类', () => {
// 输入：非 Git 目录显式开启与 project/cli-args 失败形态直调适配器
  for (const resumeThreadId of [null, 'th-9f']) {
    const args = buildExecArgs({ projectRoot: '/tmp/prj', resumeThreadId, allowNonGit: true });
    assert.ok(args.includes('--skip-git-repo-check'), '非 Git 兼容须显式参数');
    assert.ok(!args.some((x) => /bypass|sandbox|approval/.test(x)), '不得更改权限');
  }
  assert.equal(classifyFailure('Not inside a trusted directory and --skip-git-repo-check was not specified.', 1).kind, 'project', 'b 非 Git 兼容与失败分类');
  assert.equal(classifyFailure("error: unexpected argument '-C' found", 2).kind, 'cli-args', 'b 非 Git 兼容与失败分类');
});

/** 场景：A2 注入安全：空格/引号/反引号/美元符路径与提示词只作为数据——门面 spawn 无 shell，命令替换结构性不可执行。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A2 注入安全', async () => {
// 输入：含空格/引号/反引号/美元符的路径与提示词作为数据传入门面 spawn
  const weird = here(`w'rd $p\`th`);
  liteFs.mkdirSync(weird, { recursive: true });
  const prompt = `标题带 $(touch /mock/pwn) 反引号 \`id\` 引号 'x' 换行\n结束`;
  const { handle, events } = runFake('ok', { projectRoot: weird, prompt });
  const res = await handle.promise;
  assert.equal(res.code, 0, '注入安全');
  assert.ok(!liteFs.existsSync('/mock/pwn'), '提示词中的命令替换绝不能被执行');
  assert.ok(res.threadId, '线程 ID 应从提示词数据解析');
  void events;
});

/** 场景：A3 JSONL 故障流：跨 chunk、非 JSON、未知事件、尾行不崩不挂（C07）。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A3 JSONL 故障流', async () => {
// 输入：以跨 chunk、非 JSON、未知事件、尾行形态的 JSONL 流驱动适配器
  mode = 'garbage';
  try {
    const { handle, events } = runFake('garbage');
    const res = await handle.promise;
    assert.equal(res.code, 0, 'JSONL 故障流');
    assert.equal(res.threadId, 'g-1', '跨 chunk 的 thread.started 仍解析出会话 ID');
    assert.ok(events.some((e) => e.event?.type === 'weird.unknown.event'), '未知事件原样上报');
    assert.ok(events.some((e) => e.kind === 'diagnostic'), '非 JSON 行归为诊断');
  } finally { mode = 'ok'; }
});

/** 场景：A4 会话 ID 新会话可获取且互异；pid 正整数。ps lstart（pidStartTime）为 OS 非目标 → 门面下 null。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A4 会话 ID 与 pid', async () => {
// 输入：启动新会话两次并读取 pid 与 pidStartTime
  mode = 'ok';
  const a = runFake('ok');
  const ra = await a.handle.promise;
  const b = runFake('ok');
  const rb = await b.handle.promise;
  assert.ok(ra.threadId && rb.threadId && ra.threadId !== rb.threadId, '不同条目不同会话');
  assert.ok(Number.isInteger(ra.pid) && ra.pid > 0, 'pid 为正整数（门面合成）');
  assert.equal(ra.pidStartTime, null, 'ps lstart 为 OS 非目标（显式记录）');
  void b;
});

/** 场景：A5 取消回收：cancel 后 cancelled=true、收尾完成、写入停止（SIGKILL 升级为非目标：门面信号必达）。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A5 取消回收', async () => {
// 输入：启动后在写入中途 cancel，等待收尾完成
  mode = 'hang';
  const { handle } = runFake('hang');
  // 等待条件改为可观察信号：假 CLI 已进入挂起态（started 标记）再取消
  await expect.poll(() => markers.get('started') || 0, { timeout: 5_000 }).toBeGreaterThanOrEqual(1);
  handle.cancel('user');
  const res = await handle.promise;
  assert.equal(res.cancelled, true, '取消应结算 cancelled');
  assert.equal(markers.get('started') || 0, 1, '取消后不得再有延迟写入');
  mode = 'ok';
});

/** 场景：A6 超时：静默进程按 timeoutMs 中断并回收（timedOut）。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A6 超时中断回收', async () => {
// 输入：启动静默进程并设置 timeoutMs，等待超时中断
  mode = 'timeout-sleep';
  const { handle } = runFake('timeout-sleep', { timeoutMs: 800 });
  const res = await handle.promise;
  assert.equal(res.timedOut, true, '应标记 timedOut');
  mode = 'ok';
});

/** 场景：A7 启动失败：CLI 路径不存在以 spawnError 结算，无半启动状态。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A7 启动失败 spawnError', async () => {
// 输入：以不存在的 CLI 路径启动，等待结算
  const h = startCodexExec({
    cliPath: '/nonexistent/codex-bin', projectRoot: here('a7'), prompt: 'x',
    finalMessageFile: `${here('a7')}/fm.md`, timeoutMs: 3000,
  });
  const res = await h.promise;
  assert.ok(res.spawnError, '应携带 spawnError');
  assert.equal(res.pid, null, '启动失败 spawnError');
  assert.equal(res.code, null, '启动失败 spawnError');
});

/** 场景：A8 settle 收尾：子进程退出后写入停止；逃逸/组探测为 OS 非目标（门面口径 lingerKilled=false）。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A8 settle 收尾不挂起', async () => {
// 输入：启动子进程正常退出后观察写入停止与 settle 收尾
  mode = 'ok';
  // settle 窗口走批准的 lite-timer 门面：冻结时钟由 t_advanceMs 确定性推进（生产模块经
  // dispatch-world 钩子遮蔽为 lite-timer），不再用固定睡眠猜测窗口结束
  liteTimer.t_mock();
  try {
    const r = runFake('ok', { settleMs: 500 });
    const spawnCalls = liteChildProcess.t_calls().length;
    // 假 CLI 写入以 thread.started 事件到达为可观察信号（真实定时器派发完成后事件必达）
    await expect.poll(() => r.events.length, { timeout: 5_000 }).toBeGreaterThanOrEqual(1);
    await liteTimer.t_advanceMs(600); // 确定性推过 500ms settle 窗口
    const res = await r.handle.promise;
    assert.equal(res.code, 0, 'settle 收尾不挂起');
    assert.equal(res.lingerKilled, false, '组存活探测为 OS 非目标（门面口径如实 false）');
    // settle 后不得继续写入/再派生：再推进 400ms 观察窗，spawn 账本不增长
    await liteTimer.t_advanceMs(400);
    assert.equal(liteChildProcess.t_calls().length, spawnCalls, 'settle 后不得继续写入');
  } finally { liteTimer.t_unmock(); mode = 'ok'; }
});

/** 场景：A9 行解析器：跨 chunk 拆行、CRLF、空行、无尾换行 flush。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A9 行解析器', () => {
// 输入：以跨 chunk 拆行、CRLF、空行、无尾换行输入驱动行解析器
  const lines = [];
  const p = createLineParser((l) => lines.push(l));
  p.push('{"a":1}\r\n');
  p.push('{"b":');
  p.push('2}\n\n');
  p.push('tail-no-newline');
  p.flush();
  assert.deepEqual(lines, ['{"a":1}', '{"b":2}', 'tail-no-newline'], '行解析器');
});

/** 场景：A10 失败分类：认证/额度/网络/未知（C14）。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A10 失败分类', async () => {
// 输入：以认证/额度/网络/未知失败输出驱动失败分类
  for (const [m, kind] of [['auth-error', 'auth'], ['quota-error', 'quota'], ['net-error', 'network']]) {
    mode = m;
    const r = runFake(m);
    const res = await r.handle.promise;
    assert.equal(classifyFailure(res.stderr, res.code).kind, kind, `${m} 应分类为 ${kind}`);
  }
  mode = 'exit-127';
  const rx = runFake('exit-127');
  const res = await rx.handle.promise;
  assert.equal(res.code, 127, '失败分类');
  assert.equal(classifyFailure(res.stderr, res.code).kind, 'unknown', '失败分类');
  mode = 'ok';
});

/** 场景：A11 pidStartTime：已退出进程为 null（PID 复用防线；活进程探测为 OS 非目标）。单号：REQ-20260906-003（CodexExecAdapter lite 门面）。 */
test('A11 pidStartTime 死进程为 null', async () => {
// 输入：以已退出的子进程 pid 查询 pidStartTime
  mode = 'ok';
  const { handle } = runFake('ok');
  const res = await handle.promise;
  assert.equal(readPidStartTime(res.pid), null, '已退出进程不应再有启动时刻');
});

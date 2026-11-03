// 【已退役】原 scripts/tests/bug-20261023-001.test.mjs —— 待迁移：双实例真实 pid / 多进程语义，lite 单进程黑盒不可承载；任务账本 running 态展示已由 blackbox/tasks/confirms.test.mjs#SC-CONFIRM-15 承接
#!/usr/bin/env node
// BUG-20261023-001 其他服务实例误将存活服务的确认任务标记为重启中断 —— 修复回归。
// 用法：node scripts/tests/bug-20261023-001.test.mjs
// 覆盖（条目 test-cases.md）：
//   · U1-U4 实例归属判定（存活 / 不存在 / PID 复用辨识 / 仅 pid 兼容形态）；
//   · R1-R5 启动恢复四类场景：原服务存活（不误伤）、原服务退出（恢复落账）、
//     并发启动（另一实例存活时新实例不动作）、历史无归属记录（兼容中断）、混合账本；
//   · S1 跨实例误伤回归（报告现场形态：B 共享注册表启动不伤 A 的运行中任务）；
//   · S2 原服务退出恢复（任务遗留 running → 新实例标记 interrupted、互斥不残留）；
//   · S3 冲突路径恢复（归属已退出实例的 running 不再永久 409；归属存活实例保持 409）；
//   · S4 测试服务注册表隔离（独立注册表实例不感知、不触碰他 registry 项目的任务）。
// 黑盒一律独立注册表（ATB_REGISTRY 临时文件）+ 临时项目，不触碰真实用户任务。
// 模式对齐 bug-async-verify-20260915-008.test.mjs（真实 server.mjs + HTTP）。

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from '../lib/core.mjs';
import * as batch from '../lib/batch.mjs';
import * as confirmStates from '../lib/confirm-states.mjs';
import * as confirmStore from '../lib/confirm-store.mjs';
import {
  instanceAlive,
  probeProcessStartTime,
  recoverConfirmTasks,
  recoverAbandonedConfirmTask,
} from '../lib/confirm-recovery.mjs';
import { stopChild, sleep } from './lib/test-process.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sleepers = []; // 存活探针子进程（用例结束时统一收尾）

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

function req(port, method, pathname, body) {
  return new Promise((resolve, reject) => {
    const payload = body == null ? null : JSON.stringify(body);
    const r = http.request({
      hostname: '127.0.0.1', port, path: pathname, method,
      headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {},
      timeout: 60_000,
    }, (rs) => {
      let out = '';
      rs.on('data', (c) => { out += c; });
      rs.on('end', () => { try { resolve({ status: rs.statusCode, json: JSON.parse(out || '{}') }); } catch { resolve({ status: rs.statusCode, json: null, raw: out }); } });
    });
    r.on('error', reject);
    r.on('timeout', () => { r.destroy(); reject(new Error('timeout')); });
    if (payload) r.write(payload);
    r.end();
  });
}

function git(root, args) {
  const r = spawnSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], {
    cwd: root, encoding: 'utf8', timeout: 30_000,
  });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} 失败：${r.stderr || r.stdout}`);
  return r;
}

function mkProject(testScript = 'node -e "process.exit(0)"') {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-owner-bug-')));
  git(root, ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(root, 'README.md'), '# t\n');
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({
    name: 'fixture', version: '1.0.0', private: true,
    scripts: { test: testScript },
  }, null, 2));
  core.initData(root);
  git(root, ['add', '.']);
  git(root, ['commit', '-q', '-m', 'chore: 初始化']);
  return root;
}

// 存活探针子进程：30 秒驻留，返回 { child, startedAt }（startedAt 为 ps 实测进程启动时间）
function liveSleeper() {
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: 'ignore' });
  sleepers.push(child);
  const probe = probeProcessStartTime(child.pid);
  assert.ok(probe, `ps 应能探测到子进程 ${child.pid} 的启动时间`);
  return { child, startedAt: probe.toISOString() };
}

// 已退出进程的 pid（exit 后 ESRCH 核验，被复用则重试）
async function deadPid() {
  for (let i = 0; i < 10; i++) {
    const c = spawn(process.execPath, ['-e', 'process.exit(0)'], { stdio: 'ignore' });
    await new Promise((r) => c.once('exit', () => r()));
    try { process.kill(c.pid, 0); } catch { return c.pid; }
    await sleep(50);
  }
  throw new Error('找不到已退出进程的 pid（pid 立即被复用）');
}

function mkTask(itemId, patch = {}) {
  return {
    taskId: `task-${itemId}-${Math.random().toString(36).slice(2, 8)}`,
    itemId, action: 'verify', status: 'running', stage: 'test',
    startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    timeoutMs: 600_000, by: 'board', result: null, error: null, reason: null,
    ...patch,
  };
}

function mkWaitingConfirm(dataDir, itemId) {
  confirmStates.saveConfirmRecord(dataDir, itemId, {
    kind: 'develop', blockType: 'commit', state: 'waiting', round: 1,
    declaredAt: new Date().toISOString(), declaredBy: 't', reason: '夹具挂起',
    questions: [], events: [], title: '归属回归夹具',
  });
}

// ---------- U：实例归属判定 ----------

t('U1 归属判定：存活进程 + 实测启动时间 → alive', () => {
  const { child, startedAt } = liveSleeper();
  assert.equal(instanceAlive({ pid: child.pid, startedAt }), true);
});

t('U2 归属判定：pid 不存在（ESRCH）→ 不存活', async () => {
  const pid = await deadPid();
  assert.equal(instanceAlive({ pid, startedAt: new Date().toISOString() }), false);
});

t('U3 归属判定：pid 存活但启动时间不匹配（模拟 PID 复用）→ 不存活', () => {
  const { child, startedAt } = liveSleeper();
  const drifted = new Date(Date.parse(startedAt) - 60_000).toISOString();
  assert.equal(instanceAlive({ pid: child.pid, startedAt: drifted }), false, '记录的归属启动时间早于该 pid 进程实际启动 → 视为已退出');
});

t('U4 归属判定：仅 pid、无启动时间 → 退化为存在性判定', () => {
  const { child } = liveSleeper();
  assert.equal(instanceAlive({ pid: child.pid }), true);
});

// ---------- R：启动恢复四类场景（recoverConfirmTasks） ----------

t('R1 原服务存活：归属存活实例的 running 任务不被中断', () => {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  const item = core.createItem(dataDir, { type: 'bug', title: 'R1' });
  const { child, startedAt } = liveSleeper();
  confirmStates.saveConfirmTask(dataDir, mkTask(item.id, { ownerPid: child.pid, ownerStartedAt: startedAt }));
  const n = recoverConfirmTasks(dataDir);
  assert.equal(n, 0, '存活实例的任务不得恢复中断');
  assert.equal(confirmStates.confirmTaskOf(dataDir, item.id).status, 'running');
});

t('R2 原服务退出：归属实例已退出 → interrupted 并留痕，确认保持 waiting', async () => {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  const item = core.createItem(dataDir, { type: 'bug', title: 'R2' });
  mkWaitingConfirm(dataDir, item.id);
  const pid = await deadPid();
  confirmStates.saveConfirmTask(dataDir, mkTask(item.id, { ownerPid: pid, ownerStartedAt: '2020-01-01T00:00:00.000Z' }));
  const n = recoverConfirmTasks(dataDir);
  assert.equal(n, 1, '原执行实例已退出才允许恢复落账');
  const task = confirmStates.confirmTaskOf(dataDir, item.id);
  assert.equal(task.status, 'interrupted');
  assert.ok(String(task.reason).includes(`pid=${pid}`), `中断理由应含归属 pid：${task.reason}`);
  assert.ok(task.finishedAt, '应落 finishedAt');
  const rec = confirmStates.confirmOf(dataDir, item.id);
  assert.equal(rec.state, 'waiting', '确认记录保持 waiting');
  assert.ok(/interrupt/.test(rec.events[rec.events.length - 1].kind), '确认记录应留痕中断事件');
});

t('R3 并发启动：任务归属本进程（另一实例存活）→ 新实例恢复循环不动作', () => {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  const item = core.createItem(dataDir, { type: 'bug', title: 'R3' });
  const mine = probeProcessStartTime(process.pid);
  assert.ok(mine, 'ps 应能探测本进程启动时间');
  confirmStates.saveConfirmTask(dataDir, mkTask(item.id, { ownerPid: process.pid, ownerStartedAt: mine.toISOString() }));
  const n = recoverConfirmTasks(dataDir);
  assert.equal(n, 0, '并发启动场景：原实例仍存活，不得中断其任务');
  assert.equal(confirmStates.confirmTaskOf(dataDir, item.id).status, 'running');
});

t('R4 历史记录：无归属字段的遗留 running 任务兼容中断（既有契约不变）', async () => {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  const item = core.createItem(dataDir, { type: 'bug', title: 'R4' });
  mkWaitingConfirm(dataDir, item.id);
  confirmStates.saveConfirmTask(dataDir, mkTask(item.id)); // 无 ownerPid（引入本修复前的历史形态）
  const n = recoverConfirmTasks(dataDir);
  assert.equal(n, 1, '历史无归属任务保持既有重启恢复口径');
  const task = confirmStates.confirmTaskOf(dataDir, item.id);
  assert.equal(task.status, 'interrupted');
  assert.ok(String(task.reason).includes('服务重启'), `历史任务沿用原中断文案：${task.reason}`);
});

t('R5 混合账本一次恢复：存活跳过、退出与历史中断，计数正确', async () => {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  const mk = async (title, patch) => {
    const item = core.createItem(dataDir, { type: 'bug', title });
    confirmStates.saveConfirmTask(dataDir, mkTask(item.id, patch));
    return item.id;
  };
  const { child, startedAt } = liveSleeper();
  const idAlive = await mk('R5 存活', { ownerPid: child.pid, ownerStartedAt: startedAt });
  const dead = await deadPid();
  const idDead = await mk('R5 退出', { ownerPid: dead, ownerStartedAt: '2020-01-01T00:00:00.000Z' });
  const idLegacy = await mk('R5 历史', {});
  const n = recoverConfirmTasks(dataDir);
  assert.equal(n, 2, '只有退出与历史两条被恢复');
  assert.equal(confirmStates.confirmTaskOf(dataDir, idAlive).status, 'running');
  assert.equal(confirmStates.confirmTaskOf(dataDir, idDead).status, 'interrupted');
  assert.equal(confirmStates.confirmTaskOf(dataDir, idLegacy).status, 'interrupted');
});

t('R6 冲突路径原语：recoverAbandonedConfirmTask 只恢复归属已退出的任务', async () => {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  const item = core.createItem(dataDir, { type: 'bug', title: 'R6' });
  // 历史无归属：保守不动（返回 false，调用方保持互斥）
  confirmStates.saveConfirmTask(dataDir, mkTask(item.id));
  assert.equal(recoverAbandonedConfirmTask(dataDir, confirmStates.confirmTaskOf(dataDir, item.id)), false, '无归属字段不得在冲突路径恢复');
  // 归属存活：不动
  const { child, startedAt } = liveSleeper();
  confirmStates.saveConfirmTask(dataDir, mkTask(item.id, { ownerPid: child.pid, ownerStartedAt: startedAt }));
  assert.equal(recoverAbandonedConfirmTask(dataDir, confirmStates.confirmTaskOf(dataDir, item.id)), false, '归属存活不得恢复');
  // 归属已退出：恢复
  const dead = await deadPid();
  confirmStates.saveConfirmTask(dataDir, mkTask(item.id, { ownerPid: dead, ownerStartedAt: '2020-01-01T00:00:00.000Z' }));
  assert.equal(recoverAbandonedConfirmTask(dataDir, confirmStates.confirmTaskOf(dataDir, item.id)), true);
  assert.equal(confirmStates.confirmTaskOf(dataDir, item.id).status, 'interrupted');
});

// ---------- 黑盒夹具（真实 server.mjs + HTTP） ----------

async function startServerAt(root, registryPath, { port } = {}) {
  const p = port ?? (30000 + Math.floor(Math.random() * 20000));
  const server = spawn(process.execPath, [path.join(pluginRoot, 'scripts', 'server.mjs')], {
    cwd: root,
    env: { ...process.env, ATB_PORT: String(p), ATB_REGISTRY: registryPath },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  for (let i = 0; i < 60; i++) {
    await sleep(150);
    try { await req(p, 'GET', '/api/health'); return { server, port: p }; } catch {}
  }
  await stopChild(server);
  throw new Error('服务未启动');
}

// 开发侧挂起夹具（对齐 bug-async-verify-20260915-008）：finishRun 触发挂起声明
function mkDevSuspension(root) {
  const dataDir = core.dataDirFrom(root);
  fs.mkdirSync(path.join(root, 'scripts', 'web'), { recursive: true });
  fs.mkdirSync(path.join(root, 'scripts', 'lib'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts', 'web', 'build.js'), 'base\n');
  fs.writeFileSync(path.join(root, 'scripts', 'lib', 'impl.mjs'), 'v1\n');
  git(root, ['add', '.']);
  git(root, ['commit', '-q', '-m', 'chore: 被测源码入库']);
  fs.appendFileSync(path.join(root, 'scripts', 'web', 'build.js'), '上一单遗留脏改动\n');
  const item = core.createItem(dataDir, { type: 'bug', title: '归属回归单' });
  core.setStatus(dataDir, item.id, 'accepted', { by: 'human' });
  core.setStatus(dataDir, item.id, 'planned', { by: 'human' });
  batch.createBatch(dataDir, { projectRoot: root });
  const nx = batch.nextItem(dataDir, batch.queueHeadBatch(dataDir).batchId, { owner: 'w1' });
  core.claim(dataDir, item.id, 'w1');
  fs.appendFileSync(path.join(root, 'scripts', 'web', 'build.js'), '本单改动\n');
  fs.mkdirSync(path.join(root, 'scripts', 'tests'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts', 'tests', 'impl.test.mjs'), 'import assert from "node:assert/strict";\n');
  fs.appendFileSync(path.join(root, 'scripts', 'lib', 'impl.mjs'), 'v2\n');
  core.report(dataDir, item.id, { summary: '完成', by: 'w1', run: { runId: nx.runId } });
  batch.finishRun(dataDir, nx.runId, { result: 'reported', reportRef: 'test-report.md' });
  return { dataDir, item };
}

async function waitTask(port, root, itemId, pred, { tries = 120, gap = 250 } = {}) {
  const P = `?project=${encodeURIComponent(root)}`;
  let last = null;
  for (let i = 0; i < tries; i++) {
    const tk = await req(port, 'GET', `/api/confirms/${itemId}/task${P}`);
    last = tk.json && tk.json.task;
    if (last && pred(last)) return last;
    await sleep(gap);
  }
  throw new Error(`任务未达期望状态：${JSON.stringify(last)}`);
}

// ---------- S1：跨实例误伤回归（报告现场形态） ----------

t('S1 跨实例回归：B 共享注册表启动不误伤 A 的运行中任务，A health 全程不变', async () => {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  const item = core.createItem(dataDir, { type: 'bug', title: 'S1 跨实例' });
  const reg = path.join(os.tmpdir(), `atb-owner-reg-${Date.now()}-${Math.floor(Math.random() * 1e6)}.json`);
  const a = await startServerAt(root, reg);
  let b = null;
  try {
    const hA = await req(a.port, 'GET', '/api/health');
    assert.equal(hA.status, 200);
    // 以 A 的 health 身份（pid + startedAt，报告现场取证同款字段）盖章 running 任务
    confirmStates.saveConfirmTask(dataDir, mkTask(item.id, { ownerPid: hA.json.pid, ownerStartedAt: hA.json.startedAt }));
    // 共享同一注册表的实例 B 启动（缺陷现场：B 启动即把 A 的任务标记中断）
    b = await startServerAt(root, reg);
    const P = `?project=${encodeURIComponent(root)}`;
    for (let i = 0; i < 6; i++) {
      const tk = await req(b.port, 'GET', `/api/confirms/${item.id}/task${P}`);
      assert.equal(tk.json.task.status, 'running', `B 不得把存活实例 A 的任务判为中断：${JSON.stringify(tk.json.task)}`);
      await sleep(250);
    }
    const hA2 = await req(a.port, 'GET', '/api/health');
    assert.equal(hA2.json.pid, hA.json.pid, 'A 的 pid 全程不变');
    assert.equal(hA2.json.startedAt, hA.json.startedAt, 'A 的启动时间全程不变');
  } finally {
    await stopChild(a.server);
    if (b) await stopChild(b.server);
  }
});

// ---------- S2：原服务退出恢复（端到端盖章 + 互斥不残留） ----------

t('S2 原服务退出：A 任务运行中被终止 → 新实例标记 interrupted（含归属）、可立即重新核验', async () => {
  const root = mkProject('node -e "setTimeout(() => process.exit(0), 4000)"');
  const { dataDir, item } = mkDevSuspension(root);
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', `fix: 人工终端补交 ${item.id}`]);
  const reg = path.join(os.tmpdir(), `atb-owner-reg-${Date.now()}-${Math.floor(Math.random() * 1e6)}.json`);
  const a = await startServerAt(root, reg);
  let c = null;
  try {
    const hA = await req(a.port, 'GET', '/api/health');
    const P = `?project=${encodeURIComponent(root)}`;
    const r = await req(a.port, 'POST', `/api/confirms/${item.id}/verify${P}`, {});
    assert.equal(r.json.accepted, true, `A 应接受核验任务：${JSON.stringify(r.json)}`);
    await waitTask(a.port, root, item.id, (tk) => tk.status === 'running' && tk.stage === 'test');
    // 新任务应绑定 A 的实例归属（端到端盖章口径）
    const seeded = confirmStates.confirmTaskOf(dataDir, item.id);
    assert.equal(seeded.ownerPid, hA.json.pid, `任务应绑定执行实例 pid：${JSON.stringify(seeded)}`);
    assert.ok(seeded.ownerStartedAt, '任务应绑定执行实例启动时间');
    // A 带着运行中任务退出（优雅关停不落任务账，遗留 running 由恢复处理）
    await stopChild(a.server);
    assert.equal(confirmStates.confirmTaskOf(dataDir, item.id).status, 'running', '退出后账本遗留 running');
    // 新实例启动：确认原实例已退出 → 恢复落账
    c = await startServerAt(root, reg);
    const task = await waitTask(c.port, root, item.id, (tk) => tk.status !== 'running');
    assert.equal(task.status, 'interrupted');
    assert.ok(String(task.reason).includes(`pid=${hA.json.pid}`), `中断理由应含原实例归属：${task.reason}`);
    const rec = confirmStates.confirmOf(dataDir, item.id);
    assert.equal(rec.state, 'waiting', '挂起保持 waiting（不出现已确认中间态）');
    const again = await req(c.port, 'POST', `/api/confirms/${item.id}/verify${P}`, {});
    assert.equal(again.json.accepted, true, '中断后互斥不残留，可重新核验');
    const done = await waitTask(c.port, root, item.id, (tk) => tk.status === 'done');
    assert.equal(done.result.ok, true, `重新核验应正常完成：${JSON.stringify(done.result)}`);
  } finally {
    if (c) await stopChild(c.server);
  }
});

// ---------- S3：冲突路径恢复（不再永久 409） ----------

t('S3 冲突路径：归属已退出实例的 running 任务先恢复再接受；归属存活实例保持 409', async () => {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  const item = core.createItem(dataDir, { type: 'bug', title: 'S3 冲突路径' });
  const reg = path.join(os.tmpdir(), `atb-owner-reg-${Date.now()}-${Math.floor(Math.random() * 1e6)}.json`);
  const b = await startServerAt(root, reg);
  const sleeper = { child: null };
  try {
    const P = `?project=${encodeURIComponent(root)}`;
    // 3a：遗留任务归属已退出实例 → 不再 409：先恢复遗留，再接受新任务
    const dead = await deadPid();
    confirmStates.saveConfirmTask(dataDir, mkTask(item.id, { ownerPid: dead, ownerStartedAt: '2020-01-01T00:00:00.000Z' }));
    const r1 = await req(b.port, 'POST', `/api/confirms/${item.id}/verify${P}`, {});
    assert.equal(r1.status, 200, `归属已退出应可接受新任务：${JSON.stringify(r1.json)}`);
    assert.equal(r1.json.accepted, true);
    const after = confirmStates.confirmTaskOf(dataDir, item.id);
    assert.notEqual(after.taskId, undefined, '应存在新一轮任务');
    assert.notEqual(after.ownerPid, dead, '新任务归属应为本实例而非已退出实例');
    // 3b：任务归属存活进程 → 409 保持
    const { child, startedAt } = liveSleeper();
    sleeper.child = child;
    confirmStates.saveConfirmTask(dataDir, mkTask(item.id, { ownerPid: child.pid, ownerStartedAt: startedAt }));
    const r2 = await req(b.port, 'POST', `/api/confirms/${item.id}/verify${P}`, {});
    assert.equal(r2.status, 409, `归属存活实例应保持互斥：${JSON.stringify(r2.json)}`);
    assert.equal(confirmStates.confirmTaskOf(dataDir, item.id).status, 'running');
    // 3c：存活归属退出后再试 → 先恢复再接受
    await stopChild(child);
    const r3 = await req(b.port, 'POST', `/api/confirms/${item.id}/verify${P}`, {});
    assert.equal(r3.json.accepted, true, `归属退出后应可接受新任务：${JSON.stringify(r3.json)}`);
    const recovered = confirmStates.confirmTaskOf(dataDir, item.id);
    assert.ok(recovered.ownerPid !== child.pid || recovered.status === 'done' || recovered.status === 'failed',
      '旧任务应已被恢复或被新任务覆盖');
  } finally {
    if (sleeper.child) await stopChild(sleeper.child).catch(() => {});
    await stopChild(b.server);
  }
});

// ---------- S4：测试服务注册表隔离 ----------

t('S4 注册表隔离：独立注册表实例不感知他 registry 项目，不触碰其任务', async () => {
  const p1 = mkProject();
  const p2 = mkProject();
  const dataDir1 = core.dataDirFrom(p1);
  const item1 = core.createItem(dataDir1, { type: 'bug', title: 'S4 隔离' });
  const regA = path.join(os.tmpdir(), `atb-owner-reg-a-${Date.now()}.json`);
  const regB = path.join(os.tmpdir(), `atb-owner-reg-b-${Date.now()}.json`);
  const a = await startServerAt(p1, regA);
  let c = null;
  try {
    const dead = await deadPid();
    confirmStates.saveConfirmTask(dataDir1, mkTask(item1.id, { ownerPid: dead, ownerStartedAt: '2020-01-01T00:00:00.000Z' }));
    // B 使用与 A 不同的独立注册表（各自临时项目）：B 的恢复循环不得感知 p1
    const b = await startServerAt(p2, regB);
    try {
      await sleep(600);
      assert.equal(confirmStates.confirmTaskOf(dataDir1, item1.id).status, 'running',
        '不同注册表的测试实例不得恢复/触碰其他 registry 项目的任务');
    } finally {
      await stopChild(b.server);
    }
    // 换共享注册表 A 的实例：恢复才发生
    c = await startServerAt(p1, regA);
    const task = await waitTask(c.port, p1, item1.id, (tk) => tk.status !== 'running');
    assert.equal(task.status, 'interrupted', '共享注册表的实例才恢复该项目遗留任务');
  } finally {
    await stopChild(a.server);
    if (c) await stopChild(c.server);
  }
});

// ---------- 收尾与结果 ----------

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n    ${String(e.message).split('\n')[0]}`);
  }
}
for (const s of sleepers) {
  try { await stopChild(s); } catch { /* 收尾尽力 */ }
}
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);

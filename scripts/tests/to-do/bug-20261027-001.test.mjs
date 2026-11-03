// 【已退役】原 scripts/tests/bug-20261027-001.test.mjs —— 待迁移：I1 双实例真实 pid 语义 lite 不可承载；I2 为测试基建静态护栏（root 层 spawn server 场景退役后失效）
#!/usr/bin/env node
// BUG-20261027-001 主服务未重启时确认任务被误标为服务重启中断 —— 事故形态回归 + 触发通道隔离契约。
// 用法：node scripts/tests/bug-20261027-001.test.mjs
// 覆盖（条目 test-cases.md）：
//   · I1 事故形态回归：共享注册表第二实例启动不得中断存活属主的运行中确认任务
//     （任务带存活的 npm test 子进程，事故现场 86256/86279 形态）；A health 全程不变；
//   · I2 触发通道隔离契约：scripts/tests 下真实拉起 server.mjs 进程的测试必须使用
//     独立 ATB_REGISTRY（事故通道：shutdown-forced-exit.test.mjs 无隔离拉起真实 server，
//     启动恢复遍历真实注册表项目——属主核对修复（BUG-20261023-001）前即本次事故机制）。
// 黑盒一律独立注册表（ATB_REGISTRY 临时文件）+ 临时项目，不触碰真实用户任务。

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from '../lib/core.mjs';
import * as confirmStates from '../lib/confirm-states.mjs';
import { stopChild, sleep } from './lib/test-process.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const children = []; // 驻留子进程（用例结束时统一收尾）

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

function mkProject() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-incidentshape-')));
  git(root, ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(root, 'README.md'), '# t\n');
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({
    name: 'fixture', version: '1.0.0', private: true,
    scripts: { test: 'node -e "process.exit(0)"' },
  }, null, 2));
  core.initData(root);
  git(root, ['add', '.']);
  git(root, ['commit', '-q', '-m', 'chore: 初始化']);
  return root;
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

// 模拟任务执行中的 npm test 子进程：30 秒驻留（事故现场：任务标记中断时子进程仍存活）
function testChild() {
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: 'ignore' });
  children.push(child);
  return child;
}

function childAlive(child) {
  try { process.kill(child.pid, 0); return true; } catch { return false; }
}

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

// ---------- I1：事故形态回归（共享注册表第二实例启动不误伤存活属主任务） ----------

t('I1 事故形态回归：B 共享注册表启动，存活属主 A 的运行中任务（含存活测试子进程）不被中断', async () => {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  const item = core.createItem(dataDir, { type: 'bug', title: 'I1 事故形态' });
  const reg = path.join(os.tmpdir(), `atb-incident-reg-${Date.now()}-${Math.floor(Math.random() * 1e6)}.json`);
  const a = await startServerAt(root, reg);
  let b = null;
  let kid = null;
  try {
    const hA = await req(a.port, 'GET', '/api/health');
    assert.equal(hA.status, 200);
    // 以 A 的 health 身份（pid + startedAt）盖章 running 任务（修复后 startConfirmTask 落账同形态）
    confirmStates.saveConfirmTask(dataDir, mkTask(item.id, { ownerPid: hA.json.pid, ownerStartedAt: hA.json.startedAt }));
    // 任务执行中的 npm test 子进程（事故现场形态）：中断标记出现时子进程仍存活
    kid = testChild();
    // 共享同一注册表的实例 B 启动（事故机制：另一实例启动即触发启动恢复）
    b = await startServerAt(root, reg);
    for (let i = 0; i < 6; i++) {
      const tk = await req(b.port, 'GET', `/api/confirms/${item.id}/task?project=${encodeURIComponent(root)}`);
      assert.equal(tk.json.task.status, 'running', `B 不得把存活属主 A 的任务判为中断：${JSON.stringify(tk.json.task)}`);
      assert.ok(childAlive(kid), '任务的测试子进程应保持存活');
      await sleep(250);
    }
    assert.equal(confirmStates.confirmTaskOf(dataDir, item.id).status, 'running', '任务账本应保持 running');
    const hA2 = await req(a.port, 'GET', '/api/health');
    assert.equal(hA2.json.pid, hA.json.pid, 'A 的 pid 全程不变');
    assert.equal(hA2.json.startedAt, hA.json.startedAt, 'A 的启动时间全程不变');
    assert.ok(childAlive(kid), '子进程全程存活');
  } finally {
    if (kid) await stopChild(kid).catch(() => {});
    await stopChild(a.server);
    if (b) await stopChild(b.server);
  }
});

// ---------- I2：触发通道隔离契约（scripts/tests 拉起 server.mjs 必须独立 ATB_REGISTRY） ----------

// 判定「真实拉起 server.mjs 进程」：spawn(process.execPath|'node', ...) 与 server.mjs 字样
// 出现在同处近旁（≤140 字符窗口）；仅读取 server.mjs 源码做静态断言的文件不误报。
function serverSpawnersWithoutRegistry() {
  const hits = [];
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) { walk(p); continue; }
      if (!name.endsWith('.mjs') && !name.endsWith('.cjs')) continue;
      const src = fs.readFileSync(p, 'utf8');
      if (/spawn\((?:process\.execPath|['"]node['"])[\s\S]{0,140}server\.mjs/.test(src) && !src.includes('ATB_REGISTRY')) {
        hits.push(path.relative(pluginRoot, p));
      }
    }
  };
  walk(path.join(pluginRoot, 'scripts', 'tests'));
  return hits;
}

t('I2 隔离契约：scripts/tests 下真实拉起 server.mjs 的测试必须设置独立 ATB_REGISTRY', () => {
  const offenders = serverSpawnersWithoutRegistry();
  assert.deepEqual(offenders, [],
    `以下测试无隔离注册表拉起真实 server.mjs（启动恢复会遍历真实注册表项目，BUG-20261027-001 事故通道）：${offenders.join(', ')}`);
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
for (const c of children) {
  try { await stopChild(c); } catch { /* 收尾尽力 */ }
}
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);

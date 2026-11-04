#!/usr/bin/env node
// BUG-20261025-001 batch check 与 batch next 对「待人工确认提交」挂起的判定不一致 —— 修复回归。
// 用法：node scripts/tests/bug-20261025-001.test.mjs
// 覆盖（README 验收 / design 方案）：
//   · C1 核心口径对齐：人工「暂停→恢复」清掉 pauseRequested 但确认账本记录仍 waiting 时，
//     checkBatch 不得误报 nextAction=continue——返回 stop，notice 与 nextItem 挂起分支逐字一致；
//   · C2 挂起先于「队列取空」判定：waiting + 剩余 0 时不得就地置 finished、不得给
//     「可启动新一轮」误导（与 next 一致只报挂起）；
//   · C3 确认闭环重算：记录 resolved 后 check 恢复 continue，next 可正常派发后续项
//     （不误放行也不遗留永久阻塞）；
//   · C4 真实挂起声明现场（finishRun 挂起：pauseRequested=true + waiting 记录）：check 与
//     next 同报挂起文案（不再落入 pauseRequested 分支旧双文案）；
//   · C5 纯人工暂停（pauseRequested=true 且无 waiting 记录）保持单一人工暂停文案，
//     恢复后放行（check/next 一致）；
//   · C6 优先级回归：在途执行 > 挂起（needs_attention）；abortRequested > 挂起（终止文案）；
//     status=needs_attention > 挂起（核对文案）——原有状态语义不变、不误报可继续领取。
// 黑盒一律临时 git 项目 + 独立账本，不触碰真实用户数据。模式对齐 to-do/bug-20260922-004.test.mjs。

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as core from '../lib/core.mjs';
import * as batch from '../lib/batch.mjs';
import * as confirmStates from '../lib/confirm-states.mjs';

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

const W1 = 'zcode-batch-fake-w1';
const SUSPEND_REASON = '自动提交不完整：存在归属不明或暂扣待人工路径';

// ---------- 脚手架 ----------

function git(root, args) {
  const r = spawnSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], {
    cwd: root, encoding: 'utf8', timeout: 30_000,
  });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} 失败：${r.stderr || r.stdout}`);
  return r;
}

function mkProject() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bug-20261025-')));
  git(root, ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(root, 'README.md'), '# t\n');
  core.initData(root);
  git(root, ['add', '.']);
  git(root, ['commit', '-q', '-m', 'chore: 初始化']);
  return root;
}

function cleanup(root) {
  try { fs.rmSync(root, { recursive: true, force: true }); } catch {}
}

function mkItem(dataDir, title) {
  const st = core.createItem(dataDir, { type: 'bug', title, description: 'x', by: 'tester' });
  core.setStatus(dataDir, st.id, 'accepted', { by: 'tester' });
  core.setStatus(dataDir, st.id, 'planned', { by: 'tester' });
  return st.id;
}

// 干净收口：预留 → 认领 → 上报 → reported 回执（无本单改动，自动提交跳过不挂起）
function cleanReceipt(p, itemId) {
  const nx = batch.nextItem(p.dataDir, p.batchId, { owner: W1 });
  assert.equal(nx.itemId, itemId, `应派发 ${itemId}`);
  core.claim(p.dataDir, itemId, W1);
  core.report(p.dataDir, itemId, { summary: '完成', by: W1, run: { runId: nx.runId } });
  batch.finishRun(p.dataDir, nx.runId, { result: 'reported', reportRef: 'test-report.md' });
  return nx;
}

// 声明一条活动「待人工确认提交」账本记录（等价 finishRun 挂起声明的记录形态）
function declareWaiting(p, itemId, runId) {
  confirmStates.saveConfirmRecord(p.dataDir, itemId, {
    state: 'waiting',
    round: 1,
    kind: 'develop',
    blockType: 'commit',
    itemId,
    title: itemId,
    runId: runId || null,
    batchId: p.batchId,
    owner: W1,
    declaredAt: new Date().toISOString(),
    declaredBy: 'test',
    reason: SUSPEND_REASON,
    legacy: false,
    projectRoot: p.root,
    fingerprint: { version: 1, files: {} },
    committedGroups: [],
    pendingManual: [],
    heldGroups: null,
    supplement: null,
    verify: null,
    keepNote: null,
    resolvedAt: null,
    events: [],
  });
}

function confirmOf(p, itemId) {
  return confirmStates.confirmOf(p.dataDir, itemId);
}

function patchBatch(p, patch) {
  const file = path.join(p.dataDir, 'runtime', 'dispatch', 'batches', p.batchId, 'batch.json');
  const b = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify({ ...b, ...patch }, null, 2) + '\n');
}

// 基础流项目：两个 planned 条目 + 批次；首条目已干净收口（pauseRequested=false、无记录），
// 次条目保持可领取
function mkFlowProject() {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  const id1 = mkItem(dataDir, '首单已收口');
  const id2 = mkItem(dataDir, '次单排队中');
  const { batch: bt } = batch.createBatch(dataDir, { projectRoot: root });
  const p = { root, dataDir, batchId: bt.batchId, id1, id2 };
  cleanReceipt(p, id1);
  return p;
}

// 真实挂起现场：预留前已脏的同码文件被本单再动（dirtyTouched → pendingManual），
// finishRun(reported) 触发挂起声明（pauseRequested=true + waiting 记录），与
// batch-20261025-120 报告现场（自动提交不完整）同构
function mkSuspensionProject() {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  fs.mkdirSync(path.join(root, 'scripts', 'web'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts', 'web', 'build.js'), 'base\n');
  git(root, ['add', '.']);
  git(root, ['commit', '-q', '-m', 'chore: 被测源码入库']);
  fs.appendFileSync(path.join(root, 'scripts', 'web', 'build.js'), '上一单遗留脏改动\n');
  const id1 = mkItem(dataDir, '挂起首单');
  const id2 = mkItem(dataDir, '挂起批次排队项');
  const { batch: bt } = batch.createBatch(dataDir, { projectRoot: root });
  const p = { root, dataDir, batchId: bt.batchId, id1, id2 };
  const nx = batch.nextItem(p.dataDir, p.batchId, { owner: W1 });
  core.claim(p.dataDir, id1, W1);
  fs.appendFileSync(path.join(root, 'scripts', 'web', 'build.js'), '本单改动\n');
  core.report(p.dataDir, id1, { summary: '完成', by: W1, run: { runId: nx.runId } });
  batch.finishRun(p.dataDir, nx.runId, { result: 'reported', reportRef: 'test-report.md' });
  assert.ok(confirmStates.waitingDevelopConfirm(p.dataDir), '夹具应已声明 waiting 挂起记录');
  assert.equal(bt && batch.getBatch(p.dataDir, p.batchId).pauseRequested, true, '夹具应已持久化暂停标志');
  return p;
}

// ---------- C1 核心口径对齐（红：修复前 check 误报 continue） ----------

t('C1 挂起记录 waiting 而暂停标志已被人工恢复清掉：check 不得误报 continue，notice 与 next 挂起分支逐字一致', () => {
  const p = mkFlowProject();
  try {
    // 现场复现：人工在确认未闭环时「暂停→恢复」，标志被清、账本记录仍 waiting
    batch.pauseBatch(p.dataDir, p.batchId, true);
    batch.pauseBatch(p.dataDir, p.batchId, false);
    assert.equal(batch.getBatch(p.dataDir, p.batchId).pauseRequested, false, '恢复后标志应已清掉');
    declareWaiting(p, p.id1, null);
    assert.ok(confirmStates.waitingDevelopConfirm(p.dataDir), '前置：挂起记录应仍 waiting');

    const nx = batch.nextItem(p.dataDir, p.batchId, { owner: W1 });
    assert.equal(nx.stop, 'paused', 'next 应挂起拦截（基线口径）');
    const chk = batch.checkBatch(p.dataDir, p.batchId);
    assert.equal(chk.nextAction, 'stop', 'check 不得放行 continue');
    assert.equal(chk.notice, nx.notice, 'check 与 next 挂起提示应逐字一致');
    assert.ok(String(chk.notice).startsWith('队列挂起：'), '提示应直达挂起原因');
    assert.ok(String(chk.notice).includes(p.id1), '提示应指明阻塞条目');
    assert.ok(String(chk.notice).includes('待人工确认'), '提示应指向确认入口');
    const after = batch.getBatch(p.dataDir, p.batchId);
    assert.equal(after.status, 'running', '挂起期间 check 不得改写批次状态');
  } finally { cleanup(p.root); }
});

// ---------- C2 挂起先于「队列取空」（红：修复前给「可启动新一轮」误导） ----------

t('C2 挂起期间队列取空：check 不得就地收尾为 finished、不得提示可启动新一轮', () => {
  const root = mkProject();
  const dataDir = core.dataDirFrom(root);
  const id1 = mkItem(dataDir, '唯一单已收口');
  const { batch: bt } = batch.createBatch(dataDir, { projectRoot: root });
  const p = { root, dataDir, batchId: bt.batchId, id1 };
  try {
    cleanReceipt(p, id1);
    const done = batch.getBatch(p.dataDir, p.batchId);
    assert.equal(done.status, 'finished', '前置：唯一单收口后批次应已 finished');
    declareWaiting(p, id1, null);

    const nx = batch.nextItem(p.dataDir, p.batchId, { owner: W1 });
    assert.equal(nx.stop, 'paused', 'next 应挂起拦截（基线口径）');
    const chk = batch.checkBatch(p.dataDir, p.batchId);
    assert.equal(chk.nextAction, 'stop', '挂起期间不得放行');
    assert.ok(!String(chk.notice || '').includes('可启动新一轮'), '不得误导调度员启动新一轮');
    assert.equal(chk.notice, nx.notice, 'check 与 next 挂起提示应逐字一致');
    assert.equal(batch.getBatch(p.dataDir, p.batchId).status, 'finished', 'check 不改写既有终态');
  } finally { cleanup(root); }
});

// ---------- C3 确认闭环重算（不误放行也不遗留永久阻塞） ----------

t('C3 挂起记录 resolved 后：check 恢复 continue，next 可正常派发后续项', () => {
  const p = mkFlowProject();
  try {
    declareWaiting(p, p.id1, null);
    assert.equal(batch.checkBatch(p.dataDir, p.batchId).nextAction, 'stop', '前置：挂起期间应拦截');
    // 人工确认并继续：记录闭环（resolved）后不再是活动挂起
    const rec = confirmOf(p, p.id1);
    confirmStates.saveConfirmRecord(p.dataDir, p.id1, { ...rec, state: 'resolved', resolvedAt: new Date().toISOString() });
    assert.equal(confirmStates.waitingDevelopConfirm(p.dataDir), null, '闭环后不应再视为活动挂起');

    const chk = batch.checkBatch(p.dataDir, p.batchId);
    assert.equal(chk.nextAction, 'continue', '闭环后按真实状态重算，恢复可领取');
    assert.ok(!chk.notice, '闭环后不应残留挂起提示');
    const nx = batch.nextItem(p.dataDir, p.batchId, { owner: W1 });
    assert.equal(nx.itemId, p.id2, '闭环后 next 应正常派发后续项');
  } finally { cleanup(p.root); }
});

// ---------- C4 真实挂起声明现场（红：修复前报旧双文案「队列已暂停：…核对差异并确认后继续」） ----------

t('C4 finishRun 挂起现场（标志与记录同时在）：check 与 next 同报挂起文案，直达确认入口', () => {
  const p = mkSuspensionProject();
  try {
    const waiting = confirmStates.waitingDevelopConfirm(p.dataDir);
    const nx = batch.nextItem(p.dataDir, p.batchId, { owner: W1 });
    assert.equal(nx.stop, 'paused', 'next 应挂起拦截（基线口径）');
    const chk = batch.checkBatch(p.dataDir, p.batchId);
    assert.equal(chk.nextAction, 'stop', '挂起期间不得放行');
    assert.ok(String(chk.notice).startsWith('队列挂起：'), '应报挂起文案而非旧「队列已暂停」双文案');
    assert.ok(String(chk.notice).includes(waiting.itemId), '提示应指明阻塞条目');
    assert.equal(chk.notice, nx.notice, 'check 与 next 挂起提示应逐字一致');
    assert.equal(batch.getBatch(p.dataDir, p.batchId).status, 'paused', '挂起期间批次保持 paused');
  } finally { cleanup(p.root); }
});

// ---------- C5 纯人工暂停（无挂起记录）语义不变 ----------

t('C5 纯人工暂停：check/next 同报单一人工暂停文案；恢复后放行', () => {
  const p = mkFlowProject();
  try {
    batch.pauseBatch(p.dataDir, p.batchId, true);
    assert.equal(confirmStates.waitingDevelopConfirm(p.dataDir), null, '前置：无挂起记录');
    const chk = batch.checkBatch(p.dataDir, p.batchId);
    assert.equal(chk.nextAction, 'stop', '人工暂停期间不得放行');
    assert.equal(chk.notice, '已暂停后续领取（在途执行不受影响；立即停止请到 Zcode 原生任务界面操作）', '纯人工暂停单一文案（不再随挂起记录切换双文案）');
    const nx = batch.nextItem(p.dataDir, p.batchId, { owner: W1 });
    assert.equal(nx.stop, 'paused', 'next 同步拦截');

    batch.pauseBatch(p.dataDir, p.batchId, false);
    const chk2 = batch.checkBatch(p.dataDir, p.batchId);
    assert.equal(chk2.nextAction, 'continue', '无挂起时恢复即放行');
  } finally { cleanup(p.root); }
});

// ---------- C6 优先级回归：原有状态语义不变 ----------

t('C6a 在途执行优先于挂起：check 仍报 needs_attention，不误报可继续领取', () => {
  const p = mkFlowProject();
  try {
    // 先派发次单（形成在途运行），再声明挂起——在途占用必须如实核对
    const nx2 = batch.nextItem(p.dataDir, p.batchId, { owner: W1 });
    assert.equal(nx2.itemId, p.id2, '前置：挂起前次单应可派发');
    declareWaiting(p, p.id1, null);
    const chk = batch.checkBatch(p.dataDir, p.batchId);
    assert.equal(chk.nextAction, 'needs_attention', '在途执行优先，不得报 continue');
    assert.ok(String(chk.notice).includes('当前执行未收尾'), '应提示核对在途执行');
  } finally { cleanup(p.root); }
});

t('C6b 人工终止优先于挂起：check 报终止文案，不落入挂起提示', () => {
  const p = mkFlowProject();
  try {
    declareWaiting(p, p.id1, null);
    patchBatch(p, { abortRequested: true });
    const chk = batch.checkBatch(p.dataDir, p.batchId);
    assert.equal(chk.nextAction, 'stop', '终止态不得放行');
    assert.ok(String(chk.notice).includes('任务已人工终止'), '应报终止文案');
    assert.ok(!String(chk.notice).startsWith('队列挂起：'), '不得落入挂起提示');
  } finally { cleanup(p.root); }
});

t('C6c 任务待核对优先于挂起：check 仍报 needs_attention 核对文案', () => {
  const p = mkFlowProject();
  try {
    declareWaiting(p, p.id1, null);
    patchBatch(p, { status: 'needs_attention' });
    const chk = batch.checkBatch(p.dataDir, p.batchId);
    assert.equal(chk.nextAction, 'needs_attention', '待人工核对优先');
    assert.ok(String(chk.notice).includes('任务待人工核对'), '应报核对文案');
  } finally { cleanup(p.root); }
});

// ---------- 执行 ----------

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
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);

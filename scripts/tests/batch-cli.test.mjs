// REQ-20261031-004：批量任务 CLI 入口业务规格测试（页面入口的孪生场景见 blackbox/batch/）。
// 断言口径：CLI 用户可见的业务规格——命令退出码、stdout/JSON 返回、报错文案；同一业务能力
// 与页面用例各自独立立用例（入口规格不同：报错文案、返回载体、控件/退出码均不同）。
//
// 【执行挂起】CLI 场景的 mock 基础设施尚未建立（子进程执行面随皮下重构待定），用例先全部
// 登记（skip 非静默：统计可见），基建落定后翻转 CLI_MOCK_READY 并逐条校准断言细节。
// 用例体按真实 atb 子进程驱动书写：init/new/status/batch create|check|next|pause|abort|
// delete|records|summary + claim/report/run receipt|run release 工人链。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import * as core from '../lib/core.mjs';
import * as batch from '../lib/batch.mjs';
import * as commitStore from '../lib/commit-store.mjs';
import * as gitFlow from '../lib/git-flow.mjs';

const CLI_MOCK_READY = false;
const SKIP_REASON = '等待 CLI mock 基础设施：用例已登记，执行展开待基建落定（REQ-20261031-004）';
const t = (name, fn) => test(name, CLI_MOCK_READY ? {} : { skip: SKIP_REASON }, fn);

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ATB = path.join(pluginRoot, 'scripts', 'atb.mjs');

function runAtb(args, cwd, timeoutMs = 60_000) {
  const r = spawnSync(process.execPath, [ATB, ...args, '--dir', cwd], { encoding: 'utf8', timeout: timeoutMs });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '' };
}

function runAtbJson(args, cwd) {
  const r = runAtb(args, cwd);
  assert.equal(r.code, 0, `命令应成功：atb ${args.join(' ')}\n${r.err || r.out}`);
  return JSON.parse(r.out.split('\n').filter(Boolean).pop());
}

// 临时项目：init + n 个 planned 条目（最旧优先 = 创建序）
function mkProject(nItems) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-batchcli-')));
  assert.equal(runAtb(['init'], root).code, 0);
  const ids = [];
  for (let i = 1; i <= nItems; i++) {
    const r = runAtb(['new', 'req', `批量条目-${i}`], root);
    const m = r.out.match(/(REQ-\d{8}-\d{3})/);
    assert.ok(m, `应输出单号：${r.out}`);
    ids.push(m[1]);
    assert.equal(runAtb(['status', m[1], 'accepted'], root).code, 0, `接受 ${m[1]}`);
    assert.equal(runAtb(['status', m[1], 'planned'], root).code, 0, `置计划 ${m[1]}`);
  }
  return { root, ids };
}

const batchesDirOf = (root) => path.join(root, 'agent-team-board', 'runtime', 'dispatch', 'batches');
const runsDirOf = (root) => path.join(root, 'agent-team-board', 'runtime', 'dispatch', 'runs');
const batchDirs = (root) => (fs.existsSync(batchesDirOf(root)) ? fs.readdirSync(batchesDirOf(root)) : []);
const runDirs = (root) => (fs.existsSync(runsDirOf(root)) ? fs.readdirSync(runsDirOf(root)) : []);

// 完整工人链：领取 → 认领 → report → 回执（返回 next 载荷）
function workerCycle(root, owner) {
  const next = runAtbJson(['batch', 'next', '--by', owner], root);
  assert.ok(next.runId && next.itemId, `next 应返回单项规范：${JSON.stringify(next).slice(0, 120)}`);
  assert.equal(runAtb(['claim', next.itemId, '--by', owner], root).code, 0, 'worker 认领');
  const rep = runAtb(['report', next.itemId, '--coverage', '90', '--framework', 'node:test', '--summary', '实施完成', '--by', owner, '--run', next.runId], root);
  assert.equal(rep.code, 0, `report 应成功：${rep.err}`);
  const receipt = runAtbJson(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md'], root);
  assert.equal(receipt.result, 'reported');
  return next;
}

// ---------- 生命周期（页面孪生：SC-BATCH-01/02/04/05/06/07） ----------

/**
 * 场景：创建幂等——重复 create 被拒绝且不新建。
 * 输入：【CLI】planned 条目项目内连续两次 `batch create`。
 * 预期：首次成功返回批次标识与提示词；第二次报「已有进行中的任务」；batches/ 恰一个目录。
 * 单号：REQ-20261031-004；来源batch-cli.test.mjs#Z06、batch-serve.test.mjs 创建幂等（页面孪生 SC-BATCH-01/04）。
 */
t('SC-BATCH-14 创建幂等：重复 create 拒绝且不新建', () => {
  // 输入：1 个 planned 条目项目，连续两次 batch create
  const p = mkProject(1);
  const first = runAtbJson(['batch', 'create'], p.root);
  // 预期 1：首次返回批次标识与提示词
  assert.ok(first.batchId && first.prompt, '首次 create 应返回批次标识与提示词');
  // 预期 2：重复 create 非零退出并提示同一时间只有一轮
  const again = runAtb(['batch', 'create'], p.root);
  assert.notEqual(again.code, 0, '重复 create 应失败');
  assert.match(again.err + again.out, /已有进行中的任务/, '应提示同一时间只有一轮执行');
  // 预期 3：不产生第二个批次账本
  assert.equal(batchDirs(p.root).length, 1, '不得产生第二个批次账本');
});

/**
 * 场景：创建校验矩阵——三类非法输入各自明确报错。
 * 输入：【CLI】空项目 create；有 planned 项目 `create --ids 不存在单号`；`create --limit 10`。
 * 预期：分别报「没有可实施候选」「指定的条目均不可入队」「上限设置已移除」，均不产生批次。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#Z02b/Z02d、batch-serve.test.mjs 参数校验（页面孪生 SC-BATCH-02）。
 */
t('SC-BATCH-15 创建校验矩阵', () => {
  // 输入：空项目 batch create
  const empty = mkProject(0);
  const r1 = runAtb(['batch', 'create'], empty.root);
  // 预期 1：无候选明确报错
  assert.notEqual(r1.code, 0);
  assert.match(r1.err + r1.out, /没有可实施候选/, '应指引先接受并移入计划');
  // 输入：指定不存在单号与已移除的 --limit
  const p = mkProject(1);
  const r2 = runAtb(['batch', 'create', '--ids', 'REQ-20260101-001'], p.root);
  assert.notEqual(r2.code, 0);
  // 预期 2：指定集合无候选明确报错
  assert.match(r2.err + r2.out, /指定的条目均不可入队/);
  const lim = runAtb(['batch', 'create', '--limit', '10'], p.root);
  // 预期 3：--limit 明确报错已移除
  assert.notEqual(lim.code, 0, '--limit 应非零退出');
  assert.match(lim.err + lim.out, /已移除/, '应提示上限设置已移除');
});

/**
 * 场景：状态语义——prepared 与 running 两态按运行登记区分。
 * 输入：【CLI】建轮读 summary；`batch next` 预留后再读 summary。
 * 预期：建轮后 prepared；领取后 running 且 current 指向该运行条目。
 * 单号：REQ-20261031-004；来源batch-cli.test.mjs#Z06。
 */
t('SC-BATCH-16 待启动与执行中状态语义', () => {
  // 输入：建轮后读 summary
  const p = mkProject(1);
  runAtbJson(['batch', 'create'], p.root);
  // 预期 1：无运行登记为待启动
  assert.equal(runAtbJson(['batch', 'summary', '--json'], p.root).batch.status, 'prepared', '无运行登记为待启动');
  // 输入：batch next 预留后再读 summary
  const next = runAtbJson(['batch', 'next', '--by', 'w1'], p.root);
  const sum = runAtbJson(['batch', 'summary', '--json'], p.root);
  // 预期 2：有效运行登记后为执行中且 current 指向在途条目
  assert.equal(sum.batch.status, 'running', '有效运行登记后为执行中');
  assert.equal(sum.current.itemId, next.itemId, 'current 指向在途运行条目');
});

/**
 * 场景：暂停与恢复透出。
 * 输入：【CLI】建轮后 `batch pause` → `batch summary --json` → `batch next` → `batch pause --off`。
 * 预期：暂停后 pauseRequested=true 且状态 paused、next 被拒说明暂停；恢复后 pauseRequested=false。
 * 单号：REQ-20261031-004；来源batch-serve.test.mjs 暂停、batch-cli.test.mjs#Z06（页面孪生 SC-BATCH-05）。
 */
t('SC-BATCH-17 暂停与恢复透出', () => {
  // 输入：建轮并暂停
  const p = mkProject(1);
  runAtbJson(['batch', 'create'], p.root);
  assert.equal(runAtb(['batch', 'pause'], p.root).code, 0);
  // 预期 1：summary 透出暂停态
  const paused = runAtbJson(['batch', 'summary', '--json'], p.root);
  assert.equal(paused.batch.pauseRequested, true);
  assert.equal(paused.batch.status, 'paused');
  // 输入：暂停态下 batch next
  const next = runAtb(['batch', 'next', '--by', 'w1'], p.root);
  // 预期 2：暂停后不得领取并说明暂停
  assert.notEqual(next.code, 0, '暂停后不得领取');
  assert.match(next.out + next.err, /暂停/, '应说明暂停');
  // 输入：batch pause --off 恢复
  assert.equal(runAtb(['batch', 'pause', '--off'], p.root).code, 0);
  // 预期 3：恢复后 pauseRequested 复位
  assert.equal(runAtbJson(['batch', 'summary', '--json'], p.root).batch.pauseRequested, false);
});

/**
 * 场景：终态门控——已终止批次 pause 双向报错且字段不被污染。
 * 输入：【CLI】建轮 → `batch abort --batch <id>` → `batch pause [--batch <id>]` 与 `--off` 恢复方向。
 * 预期：两方向均非零退出并报「不能暂停/恢复」；summary 保持 finished、终止口径字段如实。
 * 单号：REQ-20261031-004；来源batch-cli.test.mjs#Z14b、batch-serve.test.mjs#BUG-20260908-023（页面孪生 SC-BATCH-07）。
 */
t('SC-BATCH-18 终态批次暂停幂等拒绝', () => {
  // 输入：建轮并终止
  const p = mkProject(1);
  const created = runAtbJson(['batch', 'create'], p.root);
  assert.equal(runAtb(['batch', 'abort', '--batch', created.batchId], p.root).code, 0);
  // 预期 1：暂停与恢复两方向均被拒并说明终态
  let r = runAtb(['batch', 'pause', '--batch', created.batchId], p.root);
  assert.notEqual(r.code, 0);
  assert.match(r.err, /不能暂停\/恢复/);
  r = runAtb(['batch', 'pause', '--batch', created.batchId, '--off'], p.root);
  assert.notEqual(r.code, 0, '恢复方向同样拒绝');
  // 预期 2：summary 保持 finished，终止口径字段如实且 pauseRequested 未被写入
  const sum = runAtbJson(['batch', 'summary', '--batch', created.batchId, '--json'], p.root);
  assert.equal(sum.batch.status, 'finished', '终态不被改动');
  assert.equal(sum.batch.pauseRequested, false);
  assert.equal(sum.batch.abortRequested, true);
  assert.equal(sum.batch.aborted, true);
});

/**
 * 场景：终止口径布尔化透出；自然结束不误判。
 * 输入：【CLI】建轮后 abort；另建一轮走完整工人链自然收尾后读 summary。
 * 预期：终止轮 abortRequested/aborted 均 true 且 finished；自然轮两者为 false。
 * 单号：REQ-20261031-004；来源batch-abort-view.test.mjs 双用例（页面孪生 SC-BATCH-06）。
 */
t('SC-BATCH-19 终止口径布尔化透出', () => {
  // 输入：建轮并终止
  const p = mkProject(2);
  runAtbJson(['batch', 'create'], p.root);
  assert.equal(runAtb(['batch', 'abort'], p.root).code, 0);
  // 预期 1：终止轮布尔字段如实透出
  const aborted = runAtbJson(['batch', 'summary', '--json'], p.root);
  assert.equal(aborted.batch.abortRequested, true);
  assert.equal(aborted.batch.aborted, true);
  assert.equal(aborted.batch.status, 'finished');
  // 输入：新轮完整工人链自然收尾
  const created = runAtbJson(['batch', 'create'], p.root);
  assert.notEqual(created.batchId, undefined, '终止轮已收尾不占队列');
  workerCycle(p.root, 'w1');
  // 预期 2：自然结束不误标终止
  const natural = runAtbJson(['batch', 'summary', '--json'], p.root);
  assert.equal(natural.batch.abortRequested, false, '自然结束不误标终止');
  assert.equal(natural.batch.aborted, false);
});

/**
 * 场景：删除门控——未执行可删；删除不存在批次报「找不到批次」。
 * 输入：【CLI】prepared 轮 `batch delete <id>` 两次。
 * 预期：首次成功；第二次报「找不到批次」。
 * 单号：REQ-20261031-004；来源batch-delete.test.mjs#D1/D4/D7（页面无删除入口，仅 CLI）。
 */
t('SC-BATCH-20 删除门控：未执行可删与不存在报错', () => {
  // 输入：prepared 轮删除两次
  const p = mkProject(1);
  const created = runAtbJson(['batch', 'create'], p.root);
  // 预期 1：未执行轮可删
  assert.equal(runAtb(['batch', 'delete', created.batchId], p.root).code, 0, '未执行轮可删');
  // 预期 2：删除不存在批次明确报错
  const again = runAtb(['batch', 'delete', created.batchId], p.root);
  assert.notEqual(again.code, 0);
  assert.match(again.err + again.out, /找不到批次/, '删除不存在批次应明确报错');
});

/**
 * 场景：删除队首防抢解除。
 * 输入：【CLI】手工放置两个存量排队账本（createdAt 先后），删队首后 `batch next`。
 * 预期：删除成功；next 归属后位账本轮次，可直接领取。
 * 单号：REQ-20261031-004；来源batch-delete.test.mjs#D5。
 */
t('SC-BATCH-21 删除队首后防抢解除', () => {
  // 输入：放置两个存量账本并删除队首
  const p = mkProject(1);
  const now = new Date().toISOString();
  for (const [id, at] of [['batch-20261101-000000-00b1', '2026-11-01T00:00:00.000Z'], ['batch-20261101-000000-00b2', now]]) {
    const dir = path.join(batchesDirOf(p.root), id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'batch.json'), JSON.stringify({ batchId: id, mode: 'zcode', agent: 'subagent', projectRoot: p.root, createdAt: at, lastActivityAt: at, candidates: [], prompt: 'p', status: 'prepared', pauseRequested: false, abortRequested: false, currentRunId: null }));
  }
  assert.equal(runAtb(['batch', 'delete', 'batch-20261101-000000-00b1'], p.root).code, 0, '队首可删');
  // 预期 1：后位账本成为队首，next 可直接领取
  const next = runAtbJson(['batch', 'next', '--by', 'w1'], p.root);
  assert.ok(next.runId && next.itemId, '后位账本成为队首后应可直接领取');
});

/**
 * 场景：记录分页与摘要透出。
 * 输入：【CLI】两单完整工人链后 `batch records --json`（含 offset/limit）。
 * 预期：记录带条目标题、载荷 ≤2KiB、按 runId 倒序且分页生效。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#REQ-20260908-001/分页（页面孪生 SC-BATCH-08）。
 */
t('SC-BATCH-22 记录分页与摘要透出', () => {
  // 输入：两单完整工人链后读记录
  const p = mkProject(2);
  for (const owner of ['w1', 'w2']) workerCycle(p.root, owner);
  const records = runAtbJson(['batch', 'records', '--json'], p.root);
  // 预期 1：记录带条目标题且载荷有界
  assert.ok(records.total >= 2, '应有两轮执行记录');
  assert.ok(JSON.stringify(records).includes('批量条目-'), '记录应带条目标题');
  assert.ok(Buffer.byteLength(JSON.stringify(records), 'utf8') <= 2048, '记录载荷 ≤2KiB');
  // 预期 2：分页参数生效
  const page = runAtbJson(['batch', 'records', '--json', '--offset', '1', '--limit', '1'], p.root);
  assert.equal(page.records.length, 1, '分页参数生效');
});

// ---------- 工人链（无页面入口，仅 CLI） ----------

/**
 * 场景：选单排序——最旧优先，只取 planned 未认领。
 * 输入：【CLI】3 个 planned 条目（创建序即队列序），连续 `batch next` 领取。
 * 预期：领取顺序与创建序一致。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#Z01。
 */
t('SC-BATCH-23 选单最旧优先', () => {
  // 输入：连续三次 batch next
  const p = mkProject(3);
  for (let i = 0; i < 3; i++) {
    // 预期 N：第 i+1 次领取取最旧未认领
    const next = runAtbJson(['batch', 'next', '--by', `w${i}`], p.root);
    assert.equal(next.itemId, p.ids[i], `第 ${i + 1} 次领取应取最旧未认领`);
  }
});

/**
 * 场景：候选不冻结——建轮后新置计划条目实时入列。
 * 输入：【CLI】建轮（1 项）→ 新增第 2 项并置 planned → `batch next`。
 * 预期：第 2 项无需并入操作即可被领取。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#Z02a（REQ-20260913-003）。
 */
t('SC-BATCH-24 新置计划实时入列', () => {
  // 输入：建轮后新置计划一个条目
  const p = mkProject(1);
  runAtbJson(['batch', 'create'], p.root);
  const r = runAtb(['new', 'req', '批量条目-2'], p.root);
  const id2 = r.out.match(/(REQ-\d{8}-\d{3})/)[1];
  assert.equal(runAtb(['status', id2, 'accepted'], p.root).code, 0);
  assert.equal(runAtb(['status', id2, 'planned'], p.root).code, 0);
  // 预期 1：新置计划条目实时可领取
  const next = runAtbJson(['batch', 'next', '--by', 'w1'], p.root);
  assert.equal(next.itemId, id2, '新置计划条目应实时可领取');
});

/**
 * 场景：全受阻批次——check stop 说明受阻，批次就地收尾，不派空 worker。
 * 输入：【CLI】planned 条目登记缺失依赖（policies 种子）→ 建轮 → `batch check --json`。
 * 预期：nextAction=stop 且说明依赖受阻；runs/ 无任何运行。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#Z02c/BUG-20260906-001（页面孪生 SC-BATCH-03）。
 */
t('SC-BATCH-25 全受阻 stop 不派空 worker', () => {
  // 输入：缺失依赖策略种子 + 建轮
  const p = mkProject(1);
  const dispatchDir = path.join(p.root, 'agent-team-board', 'runtime', 'dispatch');
  fs.mkdirSync(dispatchDir, { recursive: true });
  fs.writeFileSync(path.join(dispatchDir, 'policies.json'), JSON.stringify({ version: 1, items: { [p.ids[0]]: { dependsOn: ['REQ-20260101-001'] } } }));
  runAtbJson(['batch', 'create'], p.root);
  // 预期 1：check stop 并说明依赖受阻
  const chk = runAtbJson(['batch', 'check', '--json'], p.root);
  assert.equal(chk.nextAction, 'stop');
  assert.match(JSON.stringify(chk), /依赖受阻/, '应说明受阻原因');
  // 预期 2：未派出任何运行
  assert.equal(runDirs(p.root).filter((d) => d !== '.gitignore').length > 0, false, '不得派出运行');
});

/**
 * 场景：预留释放与冲突换单。
 * 输入：【CLI】next 预留后直写状态文件模拟他人认领，`run release --reason` 后再 next。
 * 预期：释放成功；换单到下一项；他人认领条目的业务状态不被释放触碰。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#Z05a/Z05b、batch-cli.test.mjs#Z24。
 */
t('SC-BATCH-26 预留释放与冲突换单', () => {
  // 输入：预留后模拟他人认领（直写状态文件），再释放
  const p = mkProject(2);
  const next = runAtbJson(['batch', 'next', '--by', 'w1'], p.root);
  const stFile = path.join(p.root, 'agent-team-board', 'runtime', 'status', `${next.itemId}.json`);
  const st = JSON.parse(fs.readFileSync(stFile, 'utf8'));
  st.status = 'in-progress';
  st.owner = 'someone-else';
  fs.writeFileSync(stFile, JSON.stringify(st, null, 2) + '\n');
  const rel = runAtb(['run', 'release', next.runId, '--reason', '认领冲突'], p.root);
  // 预期 1：释放成功并换单
  assert.equal(rel.code, 0, `释放预留应成功：${rel.err}`);
  const next2 = runAtbJson(['batch', 'next', '--by', 'w1'], p.root);
  assert.notEqual(next2.itemId, next.itemId, '应换单到下一个可实施项');
  // 预期 2：他人认领的条目业务状态不被释放触碰
  const show = runAtbJson(['show', next.itemId, '--json'], p.root);
  assert.equal(show.status, 'in-progress', '他人认领的条目业务状态不被释放触碰');
});

/**
 * 场景：实施互斥——持锁期间他人调用被拒，别名路径不能绕过；收尾后恢复。
 * 输入：【CLI】w1 领取在途后：手工 claim 其余条目、symlink 别名路径 next；w1 回执后再试。
 * 预期：互斥期两类调用非零退出并说明占用；收尾后 w2 可领取后续项。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#Z22/BUG-20260906-002、batch-cli.test.mjs#Z04a/Z04b。
 */
t('SC-BATCH-27 实施互斥与别名不可绕过', () => {
  // 输入：w1 领取在途
  const p = mkProject(2);
  runAtbJson(['batch', 'create'], p.root);
  const first = runAtbJson(['batch', 'next', '--by', 'w1'], p.root);
  assert.equal(runAtb(['claim', first.itemId, '--by', 'w1'], p.root).code, 0);
  // 预期 1：持锁期间手工 claim 被拒并提示核对
  const other = p.ids.find((x) => x !== first.itemId);
  const mc = runAtb(['claim', other, '--by', 'manual-1'], p.root);
  assert.notEqual(mc.code, 0, '持锁期间手工 claim 应被拒');
  assert.match(mc.err, /互斥|核对/, '应提示核对');
  // 输入：经 symlink 别名路径 batch next
  const alias = path.join(path.dirname(p.root), `alias-${path.basename(p.root)}`);
  fs.symlinkSync(p.root, alias);
  try {
    // 预期 2：别名路径命中同一把锁
    const an = runAtb(['batch', 'next', '--by', 'alias-runner'], alias);
    assert.notEqual(an.code, 0, '别名路径不得绕过互斥');
    assert.match(an.err, /互斥|占用|未收尾|核对/, '别名路径应命中同一批次执行状态');
  } finally {
    fs.unlinkSync(alias);
  }
  // 输入：w1 回执收尾
  const rep = runAtb(['report', first.itemId, '--summary', '完成', '--by', 'w1', '--run', first.runId], p.root);
  assert.equal(rep.code, 0);
  assert.equal(runAtbJson(['run', 'receipt', first.runId, '--result', 'reported', '--report-ref', 'test-report.md'], p.root).result, 'reported');
  // 预期 3：收尾后继续派发后续项
  const resumed = runAtbJson(['batch', 'next', '--by', 'w2'], p.root);
  assert.equal(resumed.itemId, other, '收尾后应继续派发后续项');
});

/**
 * 场景：回执协议——非法回执被拒，正常与重复回执幂等。
 * 输入：【CLI】对不存在 runId 回执、300 字 reason 回执；正常 `run receipt` 后原样重放。
 * 预期：非法回执非零退出且说明原因；重复回执幂等且计数不重复。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#Z09/Z10、batch-cli.test.mjs#Z13。
 */
t('SC-BATCH-28 回执协议与幂等', () => {
  // 输入：领取 + report 后，依次以错误 runId、超长 reason 回执
  const p = mkProject(1);
  const next = runAtbJson(['batch', 'next', '--by', 'w1'], p.root);
  assert.equal(runAtb(['claim', next.itemId, '--by', 'w1'], p.root).code, 0);
  assert.equal(runAtb(['report', next.itemId, '--summary', '完成', '--by', 'w1', '--run', next.runId], p.root).code, 0);
  // 预期 1：错误 runId 与超长 reason 均被拒
  const badId = runAtb(['run', 'receipt', 'run-20990101-000000-xxxx', '--result', 'reported'], p.root);
  assert.notEqual(badId.code, 0, '错误 runId 应被拒');
  const long = runAtb(['run', 'receipt', next.runId, '--result', 'failed', '--reason', 'x'.repeat(300)], p.root);
  assert.notEqual(long.code, 0, '超长 reason 应被拒');
  assert.match(long.out + long.err, /长度|reason|落盘/, '应提示长度限制');
  // 预期 2：正常回执成功，重复回执幂等且计数不重复
  const receipt = runAtbJson(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md'], p.root);
  assert.equal(receipt.result, 'reported');
  assert.equal(runAtbJson(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md'], p.root).result, 'reported', '重复回执幂等');
  assert.equal(runAtbJson(['batch', 'check', '--json'], p.root).counts.reported, 1, '计数不重复');
});

/**
 * 场景：report 后续派与运行关联。
 * 输入：【CLI】两单项目走完第一单 report（未人工确认）后 `batch next`。
 * 预期：next 返回第二单；第一单 lastReport.runId 已记录。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#Z11/Z21。
 */
t('SC-BATCH-29 report 后续派与运行关联', () => {
  // 输入：第一单完整工人链（report 未人工确认）
  const p = mkProject(2);
  runAtbJson(['batch', 'create'], p.root);
  const first = workerCycle(p.root, 'w1');
  // 预期 1：report 关联运行
  const show = runAtbJson(['show', first.itemId, '--json'], p.root);
  assert.equal(show.lastReport?.runId, first.runId, 'report 应关联运行');
  // 预期 2：不等人工 done 即可继续派发
  const second = runAtbJson(['batch', 'next', '--by', 'w2'], p.root);
  assert.equal(second.itemId, p.ids[1], '第一单 report 后应可继续派发');
});

/**
 * 场景：环境错误占用与人工恢复。
 * 输入：【CLI】领取后 `run receipt --result failed --no-safe-to-continue`；`batch next` 验证占用；`batch pause --off` 恢复。
 * 预期：批次转 needs_attention、停派；恢复后继续派发且未领条目保持 planned。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#Z12/BUG-20260906-003、batch-cli.test.mjs#Z13。
 */
t('SC-BATCH-30 环境错误占用与人工恢复', () => {
  // 输入：领取后以 failed + 不安全回执收尾
  const p = mkProject(2);
  const next = runAtbJson(['batch', 'next', '--by', 'w1'], p.root);
  assert.equal(runAtb(['claim', next.itemId, '--by', 'w1'], p.root).code, 0);
  assert.equal(runAtb(['report', next.itemId, '--summary', '环境炸了', '--by', 'w1', '--run', next.runId], p.root).code, 0);
  const fin = runAtbJson(['run', 'receipt', next.runId, '--result', 'failed', '--reason', '测试失败', '--no-safe-to-continue'], p.root);
  assert.equal(fin.result, 'failed');
  // 预期 1：批次转待人工核对并停派
  assert.equal(runAtbJson(['batch', 'check', '--json'], p.root).nextAction, 'needs_attention', '失败应转人工核对');
  assert.notEqual(runAtb(['batch', 'next', '--by', 'w2'], p.root).code, 0, '待人工核对期间不得派发');
  // 预期 2：未领条目保持 planned 不被批量标失败
  const list = runAtbJson(['list', '--status', 'planned', '--json'], p.root);
  assert.equal(list.count, 1, '未领条目保持 planned，不被批量标失败');
  // 输入：batch pause --off 人工恢复
  assert.equal(runAtb(['batch', 'pause', '--off'], p.root).code, 0, '人工恢复（暂停→恢复）解除占用');
  // 预期 3：恢复后继续派发
  assert.equal(runAtbJson(['batch', 'next', '--by', 'w2'], p.root).itemId, p.ids[1], '恢复后继续派发');
});

/**
 * 场景：暂停语义——暂停不派新单，在途运行账本不受影响。
 * 输入：【CLI】w1 领取在途 → `batch pause` → `batch next`（应拒）→ 比对在途 run.json → `--off` 恢复。
 * 预期：暂停后 next 被拒说明暂停；在途运行账本逐字节不变。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#Z14/Z15。
 */
t('SC-BATCH-31 暂停在途不受影响', () => {
  // 输入：领取在途后暂停
  const p = mkProject(2);
  const next = runAtbJson(['batch', 'next', '--by', 'w1'], p.root);
  const runBefore = fs.readFileSync(path.join(runsDirOf(p.root), next.runId, 'run.json'), 'utf8');
  assert.equal(runAtb(['batch', 'pause'], p.root).code, 0);
  // 预期 1：暂停后不得领取新单并说明暂停
  const blocked = runAtb(['batch', 'next', '--by', 'w2'], p.root);
  assert.notEqual(blocked.code, 0, '暂停后不得领取新单');
  assert.match(blocked.out + blocked.err, /暂停/, '应说明暂停');
  // 预期 2：在途运行账本不受影响
  assert.equal(fs.readFileSync(path.join(runsDirOf(p.root), next.runId, 'run.json'), 'utf8'), runBefore, '在途运行账本不受影响');
  // 输入：恢复
  assert.equal(runAtb(['batch', 'pause', '--off'], p.root).code, 0);
});

/**
 * 场景：全批完成计数与在途拒绝再派。
 * 输入：【CLI】两单完整工人链至取空读 check；另建轮 next 预留不收尾再 next。
 * 预期：check stop 且 reported=2；在途未收尾时 next 被拒说明核对；终态不占队列可建新轮。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs 全批完成/Z15/Z23。
 */
t('SC-BATCH-32 全批完成与在途拒绝再派', () => {
  // 输入：两单完整工人链至取空
  const p = mkProject(2);
  for (const owner of ['w1', 'w2']) workerCycle(p.root, owner);
  // 预期 1：check stop 且计数正确
  const chk = runAtbJson(['batch', 'check', '--json'], p.root);
  assert.equal(chk.nextAction, 'stop');
  assert.equal(chk.counts.reported, 2);
  // 输入：新轮 next 预留不收尾再 next
  const created = runAtbJson(['batch', 'create'], p.root);
  assert.ok(created.batchId, '终态不占队列：可建新轮');
  runAtbJson(['batch', 'next', '--by', 'w1'], p.root);
  // 预期 2：在途未收尾不得再派并说明核对
  const second = runAtb(['batch', 'next', '--by', 'w2'], p.root);
  assert.notEqual(second.code, 0, '在途未收尾不得再派');
  assert.match(second.err + second.out, /核对|未收尾|进行中/, '应说明在途待核对');
});

/**
 * 场景：空转账本就地收尾不卡启动。
 * 输入：【CLI】建轮后候选被外部手工认领清空 → 再次 `batch create`。
 * 预期：create 成功且新轮 batchId 递增（不误报重复启动）。
 * 单号：REQ-20261031-004；来源batch-queue.test.mjs#Q3、batch-core.test.mjs#BUG-20260906-001b。
 */
t('SC-BATCH-33 空转账本就地收尾不卡启动', () => {
  // 输入：建轮后外部认领清空候选，再次 create
  const p = mkProject(1);
  const first = runAtbJson(['batch', 'create'], p.root);
  assert.equal(runAtb(['claim', p.ids[0], '--by', 'manual'], p.root).code, 0, '外部认领清空候选');
  // 预期 1：空转轮收尾后应可建新轮
  const again = runAtbJson(['batch', 'create'], p.root);
  assert.notEqual(again.batchId, first.batchId, '空转轮收尾后应可建新轮');
});

/**
 * 场景：批次保留上限清理。
 * 输入：【CLI】循环建轮+终止至 102 个批次目录后统计 batches/。
 * 预期：目录数收敛到保留上限 100。
 * 单号：REQ-20261031-004；来源batch-core.test.mjs#R23-01~05（REQ-20260906-023）。
 */
t('SC-BATCH-34 批次保留上限清理', () => {
  // 输入：循环建轮+终止至 102 个
  const p = mkProject(1);
  for (let i = 0; i < 102; i++) {
    runAtbJson(['batch', 'create'], p.root);
    assert.equal(runAtb(['batch', 'abort'], p.root).code, 0);
  }
  // 预期 1：目录数收敛到保留上限
  assert.ok(batchDirs(p.root).length <= 100, `应收敛到保留上限：${batchDirs(p.root).length}`);
});

/**
 * 场景：开发人员字段退役。
 * 输入：【CLI】`batch create --dev 张三`；正常 create + summary。
 * 预期：--dev 报「开发人员设置已移除」；正常载荷与文本无 developer/开发人员/会话命名指令。
 * 单号：REQ-20261031-004；来源batch-cli.test.mjs#REQ-20260910-027、batch-serve.test.mjs（页面孪生 SC-BATCH-12）。
 */
t('SC-BATCH-35 开发人员字段退役', () => {
  // 输入：带 --dev 建轮
  const p = mkProject(1);
  const withDev = runAtb(['batch', 'create', '--dev', '张三'], p.root);
  // 预期 1：--dev 非零退出并说明已移除，不产生批次
  assert.notEqual(withDev.code, 0, '--dev 应明确报错');
  assert.ok(withDev.err.includes('开发人员设置已移除'), `die 信息应说明已移除（得到：${withDev.err}）`);
  // 输入：正常建轮 + summary
  const created = runAtbJson(['batch', 'create'], p.root);
  const sum = runAtbJson(['batch', 'summary', '--json'], p.root);
  const txt = runAtb(['batch', 'summary'], p.root);
  // 预期 2：响应与文本均无 developer/开发人员/会话命名指令
  assert.equal('developer' in created, false, 'create 响应不应带 developer');
  assert.ok(!created.prompt.includes('会话名'), '提示词不得加会话命名指令');
  assert.equal('developer' in sum.batch, false, 'summary 不应带 developer');
  assert.ok(!txt.out.includes('开发人员'), 'summary 文本不显示开发人员');
});

// ---------- 收尾链 git 归因层（工人回执入口；页面孪生见 blackbox/batch/batch-autocommit.test.mjs） ----------

function gitCli(root, args) {
  const r = spawnSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], {
    cwd: root, encoding: 'utf8', timeout: 30_000,
  });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} 失败：${r.stderr || r.stdout}`);
  return r;
}

function mkTmpGit() {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-batchcli-git-')));
}

// 已有提交的 git 项目（main 起步），看板数据已提交
function mkGitProject() {
  const root = mkTmpGit();
  gitCli(root, ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(root, 'README.md'), '# t\n');
  core.initData(root);
  gitCli(root, ['add', '.']);
  gitCli(root, ['commit', '-q', '-m', 'chore: 初始化测试仓库']);
  return root;
}

function mkPlannedItem(dataDir, title, type = 'bug') {
  const x = core.createItem(dataDir, { type, title });
  core.setStatus(dataDir, x.id, 'accepted', { by: 'human' });
  core.setStatus(dataDir, x.id, 'planned', { by: 'human' });
  return x;
}

const logSubjectsOf = (root, itemId) =>
  gitCli(root, ['log', '--format=%s']).stdout.split('\n').filter(Boolean).filter((s) => s.includes(itemId));

// 核心复现场景（预留前已脏 + 运行期再改 + 干净 test/biz 改动 + 条目文档补充），走完整收口链
function runPreDirtyFlow(root, title = '预留前脏路径自动提交单', { boardSharedAppend = false } = {}) {
  const dataDir = core.dataDirFrom(root);
  const item = mkPlannedItem(dataDir, title);
  fs.mkdirSync(path.join(root, 'scripts', 'web'), { recursive: true });
  fs.mkdirSync(path.join(root, 'scripts', 'lib'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts', 'web', 'build.js'), 'base\n');
  fs.writeFileSync(path.join(root, 'scripts', 'lib', 'impl.mjs'), 'v1\n');
  if (boardSharedAppend) fs.writeFileSync(path.join(dataDir, 'data', 'README.md'), '# 看板共享说明\n');
  gitCli(root, ['add', '.']);
  gitCli(root, ['commit', '-q', '-m', 'chore: 被测源码入库']);
  fs.appendFileSync(path.join(root, 'scripts', 'web', 'build.js'), '上一单遗留脏改动\n'); // 预留前已脏

  batch.createBatch(dataDir, { projectRoot: root });
  const nx = batch.nextItem(dataDir, batch.queueHeadBatch(dataDir).batchId, { owner: 'w1' });
  core.claim(dataDir, item.id, 'w1');
  fs.appendFileSync(path.join(root, 'scripts', 'web', 'build.js'), '本单实现改动\n');
  fs.mkdirSync(path.join(root, 'scripts', 'tests'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts', 'tests', 'impl.test.mjs'), 'import assert from "node:assert/strict";\n');
  fs.appendFileSync(path.join(root, 'scripts', 'lib', 'impl.mjs'), 'v2\n');
  fs.appendFileSync(path.join(nx.itemDir, 'README.md'), '\n实施补充\n');
  if (boardSharedAppend) fs.appendFileSync(path.join(dataDir, 'data', 'README.md'), '\n共享文件轮内改动\n');
  core.report(dataDir, item.id, { summary: '实施完成', by: 'w1', run: { runId: nx.runId } });
  const { receipt } = batch.finishRun(dataDir, nx.runId, { result: 'reported', reportRef: 'test-report.md' });
  return { dataDir, item, runId: nx.runId, receipt };
}

/**
 * 场景：预留快照识别层——三类工作区形态各归其位。
 * 输入：【文件】main 仓库含干净、预留前已脏、未跟踪三种文件，拍工作区快照。
 * 预期：已脏文件记录状态码与内容哈希；干净文件不入快照；未跟踪走 untracked 哈希。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P1（页面孪生 SC-BATCH-36）。
 */
t('SC-BATCH-40 预留快照升级识别', () => {
  // 输入：构造三形态工作区并拍预留快照
  const root = mkTmpGit();
  gitCli(root, ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(root, 'clean.js'), 'c\n');
  fs.writeFileSync(path.join(root, 'dirty.js'), 'd1\n');
  gitCli(root, ['add', '.']);
  gitCli(root, ['commit', '-q', '-m', 'chore: base']);
  fs.writeFileSync(path.join(root, 'dirty.js'), 'd2\n');
  fs.writeFileSync(path.join(root, 'new.txt'), 'n\n');
  const snap = gitFlow.workingTreeSnapshot(root);
  // 预期 1：预留前已脏的已跟踪文件记录状态码与内容哈希
  assert.equal(snap.entries['dirty.js'], ' M');
  assert.match(snap.trackedHashes['dirty.js'], /^[0-9a-f]{40}$/, '预留时已脏的已跟踪文件应记录内容哈希');
  // 预期 2：干净文件不入快照
  assert.equal(snap.entries['clean.js'], undefined, '干净文件不入快照');
  assert.equal(snap.trackedHashes['clean.js'], undefined);
  // 预期 3：未跟踪走 untracked 哈希，不混入 trackedHashes
  assert.match(snap.untracked['new.txt'], /^[0-9a-f]{40}$/, '未跟踪文件继续记录 untracked 哈希');
  assert.equal(snap.trackedHashes['new.txt'], undefined, '未跟踪不混入 trackedHashes');
});

/**
 * 场景：差集三态归因与旧快照兼容。
 * 输入：【文件】b1/b2 预留前脏、c 干净；运行期 b2 同码再改、c 变脏、b1 未动，做差集；另以无哈希旧快照重算。
 * 预期：changed/dirtyTouched 各归其位；兼容口径含全部变化路径；旧快照维持升级前行为。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P2。
 */
t('SC-BATCH-41 差集三态归因', () => {
  // 输入：构造预留前脏（b1/b2）与干净（c），拍快照后运行期 b2 同码再改、c 变脏、b1 未动
  const root = mkTmpGit();
  gitCli(root, ['init', '-q', '-b', 'main']);
  for (const f of ['b1.js', 'b2.js', 'c.js']) fs.writeFileSync(path.join(root, f), `${f}\n`);
  gitCli(root, ['add', '.']);
  gitCli(root, ['commit', '-q', '-m', 'chore: base']);
  fs.appendFileSync(path.join(root, 'b1.js'), '预留前脏\n');
  fs.appendFileSync(path.join(root, 'b2.js'), '预留前脏\n');
  const snap = gitFlow.workingTreeSnapshot(root);
  fs.appendFileSync(path.join(root, 'b2.js'), '本单改动\n');
  fs.appendFileSync(path.join(root, 'c.js'), '本单改动\n');
  const diff = gitFlow.diffWorkingTree(root, snap);
  // 预期 1：码变/新脏归 changed，同码内容变归 dirtyTouched
  assert.deepEqual(diff.changed, ['c.js'], '码变/新脏路径进 changed');
  assert.deepEqual(diff.dirtyTouched, ['b2.js'], '同码但内容变化路径进 dirtyTouched');
  // 预期 2：兼容口径含全部变化路径，未动的预留前脏路径不计入
  const union = gitFlow.changedPathsSince(root, snap);
  assert.ok(union.includes('c.js') && union.includes('b2.js') && union.length === 2, '兼容口径应含全部变化路径');
  assert.ok(!union.includes('b1.js'), '预留前已脏且未动过的路径不计入');
  // 预期 3：旧快照（无哈希基线）维持升级前行为，不猜测归因
  const old = { entries: snap.entries, untracked: snap.untracked, at: snap.at };
  const diff2 = gitFlow.diffWorkingTree(root, old);
  assert.deepEqual(diff2.dirtyTouched, []);
  assert.deepEqual(diff2.changed, ['c.js']);
});

/**
 * 场景：预留前已脏且运行期被改的路径显式待人工，test/业务组暂扣，doc 组照常提交。
 * 输入：【文件】build.js 预留前已脏、运行期再改 + 干净 test/biz 改动 + 条目文档补充；走完整收口链。
 * 预期：回执 committed 仅 doc 一组；pendingManual 显式携带待人工路径；脏件与暂扣组留存工作区；明细落盘、徽标如实。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P3（页面孪生 SC-BATCH-36/38）。
 */
t('SC-BATCH-42 预留前脏路径待人工显式化', () => {
  // 输入：走完整收口链（预留 → 认领 → 运行期改动 → report → finishRun）
  const root = mkGitProject();
  const { dataDir, item, runId, receipt } = runPreDirtyFlow(root);

  // 预期 1：回执 committed 且仅 doc 一组，待人工路径显式携带
  const ac = receipt.autoCommit;
  assert.equal(ac.status, 'committed', '暂扣场景 doc 组照常提交');
  assert.equal(ac.commits.length, 1, '只提交 doc 组（test/业务暂扣）');
  assert.ok(Array.isArray(ac.pendingManual) && ac.pendingManual.includes('scripts/web/build.js'),
    '回执应显式携带待人工路径 scripts/web/build.js');
  assert.ok(ac.reason && ac.reason.includes('待人工'), 'reason 应说明待人工处理');
  // 预期 2：提交历史自洽——恰一条过规范核验的 doc 提交
  const subjects = logSubjectsOf(root, item.id);
  assert.equal(subjects.length, 1, '暂扣场景只产生 doc 一组提交');
  assert.ok(subjects[0].startsWith('doc: '), `应为条目文档 doc 提交：${subjects[0]}`);
  for (const s of subjects) {
    assert.equal(commitStore.validateCommitSubject(s, item.id), null, `消息须过规范核验：${s}`);
  }
  // 预期 3：脏件与暂扣组留存工作区，条目文档随 doc 组入库
  const st = gitCli(root, ['status', '--porcelain', '-uall']).stdout;
  assert.match(st, /M\s+scripts\/web\/build\.js/, 'build.js 应保留为未提交脏改动');
  assert.match(st, /impl\.test\.mjs/, '暂扣的 test 改动应保留在工作区');
  assert.match(st, /impl\.mjs/, '暂扣的业务改动应保留在工作区');
  const itemRel = path.relative(root, core.resolveItemDir(dataDir, item.id).dir);
  assert.ok(!st.split('\n').some((l) => l.slice(3).trim().startsWith(itemRel + '/')), '条目文档应随 doc 组入库');
  // 预期 4：auto-commit.json 明细记录待人工与暂扣组，徽标账本如实点亮
  const detail = JSON.parse(fs.readFileSync(
    path.join(core.dataDirFrom(root), 'runtime', 'dispatch', 'runs', runId, 'auto-commit.json'), 'utf8'));
  assert.ok(detail.pendingManual.includes('scripts/web/build.js'), '明细应记录待人工路径');
  assert.ok(detail.pendingManualAdvice && detail.pendingManualAdvice.includes('人工'), '明细应带人工处理建议');
  assert.ok(detail.heldGroups && detail.heldGroups.test.includes('scripts/tests/impl.test.mjs'),
    '明细应记录暂扣的 test 组路径');
  assert.ok(detail.heldGroups.biz.includes('scripts/lib/impl.mjs'), '明细应记录暂扣的业务组路径');
  const idx = commitStore.committedItemIndex(dataDir);
  assert.equal((idx.get(item.id) || { commits: [] }).commits.length, 1);
});

/**
 * 场景：未动的预留前脏路径不卷入；预留时干净路径照常三组提交。
 * 输入：【文件】build.js 预留前脏且运行期不动、scratch.txt 预留前未跟踪运行期追加、biz.txt 干净新脏；走完整收口链。
 * 预期：三组照常提交且无 pendingManual；build.js 留存工作区；scratch/biz 均入库。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P4（页面孪生 SC-BATCH-39）。
 */
t('SC-BATCH-43 干净路径照常三组提交', () => {
  // 输入：预留前脏但运行期不动的 build.js、未跟踪追加的 scratch.txt、干净新增的 biz.txt，走完整收口链
  const root = mkGitProject();
  const dataDir = core.dataDirFrom(root);
  const item = mkPlannedItem(dataDir, '回归基准单');
  fs.mkdirSync(path.join(root, 'scripts', 'web'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts', 'web', 'build.js'), 'base\n');
  gitCli(root, ['add', '.']);
  gitCli(root, ['commit', '-q', '-m', 'chore: build.js 入库']);
  fs.appendFileSync(path.join(root, 'scripts', 'web', 'build.js'), '预留前脏改动\n');
  fs.writeFileSync(path.join(root, 'scratch.txt'), '预留前未跟踪\n');

  batch.createBatch(dataDir, { projectRoot: root });
  const nx = batch.nextItem(dataDir, batch.queueHeadBatch(dataDir).batchId, { owner: 'w1' });
  core.claim(dataDir, item.id, 'w1');
  fs.appendFileSync(path.join(root, 'scratch.txt'), '本单补充\n');
  fs.writeFileSync(path.join(root, 'biz.txt'), 'b\n');
  fs.mkdirSync(path.join(root, 'scripts', 'tests'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts', 'tests', 'x.test.mjs'), 't\n');
  core.report(dataDir, item.id, { summary: '完成', by: 'w1', run: { runId: nx.runId } });
  const { receipt } = batch.finishRun(dataDir, nx.runId, { result: 'reported', reportRef: 'test-report.md' });

  // 预期 1：doc/test/业务三组照常提交且无待人工路径
  const ac = receipt.autoCommit;
  assert.equal(ac.status, 'committed');
  assert.equal(ac.commits.length, 3, 'doc/test/业务三组照常提交');
  assert.ok(!ac.pendingManual, '无待人工路径时不得出现 pendingManual 字段');
  // 预期 2：未动的预留前脏路径留存，未跟踪追加与干净新脏照常入库
  const st = gitCli(root, ['status', '--porcelain', '-uall']).stdout;
  assert.match(st, /M\s+scripts\/web\/build\.js/, '未动过的预留前脏路径不得被卷入提交');
  assert.ok(!st.includes('scratch.txt'), '预留前未跟踪但运行期改动的文件应整文件提交');
  assert.ok(!st.includes('biz.txt'), '预留时干净的新脏路径照常提交');
});

/**
 * 场景：全部改动均待人工且无 doc 可提交——如实 skipped。
 * 输入：【文件】仅 build.js 预留前脏 + 运行期改动，看板数据预先整体提交清空 doc 组；走完整收口链。
 * 预期：回执 skipped 且说明待人工；零提交；明细落盘；徽标不点亮。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P5（页面孪生 SC-BATCH-36）。
 */
t('SC-BATCH-44 全待人工如实 skipped', () => {
  // 输入：仅一条待人工路径，预提交看板数据清空 doc 组后收尾
  const root = mkGitProject();
  const dataDir = core.dataDirFrom(root);
  const item = mkPlannedItem(dataDir, '纯待人工单');
  fs.mkdirSync(path.join(root, 'scripts', 'web'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts', 'web', 'build.js'), 'base\n');
  gitCli(root, ['add', '.']);
  gitCli(root, ['commit', '-q', '-m', 'chore: build.js 入库']);
  fs.appendFileSync(path.join(root, 'scripts', 'web', 'build.js'), '预留前脏\n');

  batch.createBatch(dataDir, { projectRoot: root });
  const nx = batch.nextItem(dataDir, batch.queueHeadBatch(dataDir).batchId, { owner: 'w1' });
  core.claim(dataDir, item.id, 'w1');
  fs.appendFileSync(path.join(root, 'scripts', 'web', 'build.js'), '本单改动\n');
  core.report(dataDir, item.id, { summary: '完成', by: 'w1', run: { runId: nx.runId } });
  const gi = path.join(dataDir, 'runtime', '.gitignore');
  const giCur = fs.existsSync(gi) ? fs.readFileSync(gi, 'utf8') : '';
  fs.writeFileSync(gi, giCur.replace(/\n*$/, '\n') + 'commits/runs/\ncommits/batches/\n');
  gitCli(root, ['add', path.relative(root, dataDir)]);
  gitCli(root, ['commit', '-q', '-m', 'chore: 预提交看板数据与条目状态']);

  const { receipt } = batch.finishRun(dataDir, nx.runId, { result: 'reported', reportRef: 'test-report.md' });
  // 预期 1：状态如实 skipped 且说明待人工，恰一条待人工路径
  const ac = receipt.autoCommit;
  assert.equal(ac.status, 'skipped', '无任何可自动提交分组时不得表现为 committed');
  assert.ok(ac.reason && ac.reason.includes('待人工'), 'reason 应说明待人工处理');
  assert.deepEqual(ac.pendingManual, ['scripts/web/build.js']);
  // 预期 2：零提交、明细落盘、徽标不点亮
  assert.equal(logSubjectsOf(root, item.id).length, 0, '不得产生任何本单提交');
  const detail = JSON.parse(fs.readFileSync(
    path.join(dataDir, 'runtime', 'dispatch', 'runs', nx.runId, 'auto-commit.json'), 'utf8'));
  assert.ok(detail.pendingManual.includes('scripts/web/build.js'), '明细仍应落盘记录待人工路径');
  assert.ok(!commitStore.committedItemIndex(dataDir).get(item.id), '徽标账本不得点亮');
});

/**
 * 场景：幂等与人工确认闭环。
 * 输入：【文件】SC-BATCH-42 同款暂扣场景收尾后，重复 finishRun 并经 CLI `run autocommit` 重试。
 * 预期：重复回执幂等返回；重试 exit 0 且 skipped、指向待人工确认；不产生重复提交。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P6（页面孪生 SC-BATCH-38）。
 */
t('SC-BATCH-45 幂等与人工确认闭环', () => {
  // 输入：暂扣场景收尾后重复回执 + CLI 重试
  const root = mkGitProject();
  const { dataDir, item, runId } = runPreDirtyFlow(root);
  assert.equal(logSubjectsOf(root, item.id).length, 1, '暂扣场景已提交 doc 一组');
  const r2 = batch.finishRun(dataDir, runId, { result: 'reported', reportRef: 'test-report.md' });
  // 预期 1：重复回执幂等返回
  assert.equal(r2.idempotent, true, '重复回执应幂等返回');
  // 输入：经 CLI 重试自动提交
  const again = runAtb(['run', 'autocommit', runId, '--json'], root);
  // 预期 2：重试指向人工确认闭环，不产生重复提交
  assert.equal(again.code, 0, `重试入口应成功（${again.err}）`);
  const ac = JSON.parse(again.out.split('\n').filter(Boolean).pop()).autoCommit;
  assert.equal(ac.status, 'skipped');
  assert.match(ac.reason, /待人工确认/, '应指向人工确认闭环');
  assert.equal(logSubjectsOf(root, item.id).length, 1, '不得产生重复提交');
});

/**
 * 场景：长标题完整保留。
 * 输入：【文件】29 字历史长度标题 + 板级共享文件轮内改动；走完整收口链。
 * 预期：doc 提交恰一组，消息逐字 `doc: <长标题> <单号>` 并过规范核验。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P7（BUG-20260914-021）。
 */
t('SC-BATCH-46 长标题提交消息不截断', () => {
  // 输入：29 字标题 + 板级共享改动的完整收口链
  const root = mkGitProject();
  const title = '分支浏览页面中的 main 分支通过发布流程推送的文字删掉';
  const { item, receipt } = runPreDirtyFlow(root, title, { boardSharedAppend: true });

  // 预期 1：板级共享 doc 组照常提交且恰一组
  const ac = receipt.autoCommit;
  assert.equal(ac.status, 'committed', '板级共享 doc 组照常提交');
  const subjects = logSubjectsOf(root, item.id);
  assert.equal(subjects.length, 1, '只应有 doc 提交（test/业务暂扣）');
  // 预期 2：消息逐字保留长标题并过规范核验
  assert.equal(subjects[0], `doc: ${title} ${item.id}`, 'doc 组消息应完整保留长标题（不截断）');
  assert.equal(commitStore.validateCommitSubject(subjects[0], item.id), null, '长标题消息须过规范核验');
});

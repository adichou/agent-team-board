// BUG-20261217-001 loop 核对响应超过 2048 字节整体报错的命令行黑盒用例。
// 现场形态：合回清单积压 22 条未 closed 的 merge 运行（多条 failed 且失败原因接近 200 字上限，
// 冲突文件清单 / 未通过用例清单这类真实内容），`atb loop check` 的核对响应被 mergeQueue 撑破
// 2048 字节上限后整体抛错。账本现场按 lib/batch.mjs 消费的字段形状种入（phase=reported +
// merge.state / merge.reason，运行账本种子属夹具装配）——真实现场会随全量测试归档自然消失，
// 不依赖已消失的现场。断言只看命令行输出与运行账本，不读产品源码、不替换业务函数。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：内存卷里的项目根（真盘临时目录只借一个路径，数据全部落卷，结束时清理）。
const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-check-oversize-')));
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_RUNS = `${f_BOARD}/runtime/dispatch/runs`;
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });

// 私有：构造贴近真实形态的合回失败原因（冲突文件清单 + 未通过用例清单；长度在
// f_REASON_MAX_CHARS = 200 字上限之内，与 f_mergebackOne 留痕的实际形状一致）。
function f_failedReason(index) {
  const files = ['scripts/lib/batch.mjs', 'scripts/atb.mjs', 'scripts/web/app.js'];
  return `合回失败：工作区与 dev 冲突——冲突文件 ${files[index % files.length]}、scripts/state-guard.mjs；`
    + `未通过用例 SC-${10 + index} 串行合回失败不阻塞（期望提交推进 dev，实测工作区冲突留痕）、`
    + `SC-${20 + index} 全量测试留痕（ERR_ASSERTION：counts.pendingMerge 应为 0，实测 ${index + 1}）；`
    + `请先同步 dev（基线 b159940df）解决冲突后重新上报`;
}

// 私有：种一条未 closed 的 merge 运行（运行账本种子；前 7 条为带长原因的失败，其余 pending）。
function f_seedMergeRun(index, { reason } = {}) {
  const failed = index <= 7;
  const runId = `run-20261217-090000-${String(index).padStart(4, '0')}`;
  fs.mkdirSync(`${f_RUNS}/${runId}`, { recursive: true });
  fs.writeFileSync(`${f_RUNS}/${runId}/run.json`, JSON.stringify({
    version: 1,
    runId,
    itemId: `REQ-20261217-${String(100 + index)}`,
    owner: `w${index}`,
    executor: 'subagent',
    createdAt: `2026-12-17T09:00:${String(index).padStart(2, '0')}.000Z`,
    startedAt: `2026-12-17T09:00:${String(index).padStart(2, '0')}.050Z`,
    phase: 'reported',
    attempts: 1,
    cancelRequested: false,
    reason: null,
    reportRef: 'test-report.md',
    finishedAt: `2026-12-17T09:01:${String(index).padStart(2, '0')}.000Z`,
    merge: failed
      ? { state: 'failed', reason: reason ?? f_failedReason(index), failedAt: `2026-12-17T09:02:${String(index).padStart(2, '0')}.000Z` }
      : { state: 'pending', deferredAt: `2026-12-17T09:01:${String(index).padStart(2, '0')}.000Z` },
  }));
  return { runId, itemId: `REQ-20261217-${String(100 + index)}` };
}

// 私有：装配一个独立项目：内存卷、dev 基线提交、空的实时队列与派发账本目录。
// 不写派发设置——开发并发度取缺省 3（并发模式，事故项目的模式，合回编排判定所在分支）。
function f_world(t) {
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t_installOs();
  t_installGit();
  t.after(() => { mgr.command('git').t_onRun(null); child.t_unmock(); fs.t_unmock(); });
  fs.mkdirSync(`${f_BOARD}/runtime/dispatch/runs`, { recursive: true });
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }) };
}

// 私有：种满 22 条 merge 运行（15 条 pending + 7 条长原因 failed，队列视图上限 20 条）。
function f_seedOversizeQueue() {
  const runs = [];
  for (let n = 1; n <= 22; n++) runs.push(f_seedMergeRun(n));
  return runs;
}

// 私有：解析 --json 命令的标准输出（命令必须退出码 0，失败时把 stderr 带进断言消息）。
function f_parseJson(result) {
  assert.equal(result.code, 0, `命令应成功：${result.err || result.out}`);
  return JSON.parse(result.out);
}

/**
 * 场景：SC-01 合回清单积压 22 条且多条带长原因时，loop check --json 不报错、输出有界并注明「另有 N 条」。
 * 输入：【账本】22 条未 closed 的 merge 运行（15 条 pending、7 条 failed 且 merge.reason 各约 200 字），
 *       无可领条目、无在途运行。【命令】atb loop check --json。
 * 预期：退出码 0，不出现「核对响应超过 2048 字节」报错；输出可解析且 UTF-8 ≤ 2048 字节；
 *       version/status/nextAction/counts/current/currents 齐全（pendingMerge=15、mergeFailed=7、
 *       nextAction=mergeback）；mergeQueue 保持数组与既有条目字段、展示条数少于 22，输出注明
 *       「另有 N 条」且 N = 22 − 展示条数；展示条目不再携带 reason；运行账本里的失败原因原文完整。
 * 单号：BUG-20261217-001。
 */
test('SC-01 合回清单超限时核对输出有界且注明另有条数', async function testCheckJsonOutputStaysBoundedWithOversizeMergeQueue(t) {
  const { agent } = f_world(t);
  const seeded = f_seedOversizeQueue();
  // 输入：超限现场就绪后执行核对（--json 是核对响应的协议形态）
  const raw = await agent.run(['loop', 'check', '--json']);
  const check = f_parseJson(raw);
  // 预期 1：输出有界且必保字段齐全——调度协议只信这一份输出
  assert.ok(Buffer.byteLength(raw.out, 'utf8') <= 2048, `核对输出应不超过 2048 字节，实测 ${Buffer.byteLength(raw.out, 'utf8')}：${raw.err || raw.out.slice(0, 200)}`);
  assert.equal(check.version, 1, '核对输出应带协议版本');
  assert.equal(check.nextAction, 'mergeback', `有待合回且在途已清时 nextAction 应为 mergeback：${JSON.stringify(check)}`);
  assert.equal(check.status, 'mergeback', 'status 应如实进入合回相位');
  assert.deepEqual([check.current, check.currents], [null, []], '无在途运行时 current 为 null、currents 为空数组');
  assert.equal(check.counts?.pendingMerge, 15, `待合回计数应如实为 15：${JSON.stringify(check.counts)}`);
  assert.equal(check.counts?.mergeFailed, 7, `合回失败计数应如实为 7（计数永不裁剪）：${JSON.stringify(check.counts)}`);
  // 预期 2：合回清单被裁剪并注明「另有 N 条」，N = 总数 − 展示条数
  const shown = Array.isArray(check.mergeQueue) ? check.mergeQueue.length : 0;
  assert.ok(shown < 22, `合回清单应被裁剪到少于总数 22，实测展示 ${shown} 条：${raw.out.slice(0, 300)}`);
  const note = typeof check.mergeQueueNote === 'string' ? /^另有 (\d+) 条$/.exec(check.mergeQueueNote) : null;
  assert.ok(note, `超限裁剪后应注明「另有 N 条」，实测 mergeQueueNote：${JSON.stringify(check.mergeQueueNote)}`);
  assert.equal(Number(note[1]), 22 - shown, `另有条数应等于总数 22 减展示条数 ${shown}：${check.mergeQueueNote}`);
  // 预期 3：展示条目不再携带失败原因（裁剪先去 reason）
  for (const entry of check.mergeQueue ?? []) {
    assert.equal('reason' in entry, false, `裁剪后展示条目不应携带 reason：${JSON.stringify(entry)}`);
    assert.equal(typeof entry.runId, 'string', '展示条目应保留 runId（数组形态与既有字段不变）');
    assert.equal(typeof entry.state, 'string', '展示条目应保留 state');
  }
  // 预期 4：失败原因不丢失——裁剪只发生在输出层，账本原文完整（独立读盘核对）
  const failedSeed = seeded.find((r) => r.runId.endsWith('0001'));
  const ledger = JSON.parse(fs.readFileSync(`${f_RUNS}/${failedSeed.runId}/run.json`, 'utf8'));
  assert.equal(ledger.merge.reason, f_failedReason(1), '运行账本的失败原因应保持原文完整（裁剪不写回账本）');
});

/**
 * 场景：SC-02 同一超限现场下，文本模式 loop check（主调度实际执行的形态）退出码 0 并注明「另有 N 条」。
 * 输入：【账本】同 SC-01（15 条 pending + 7 条长原因 failed）。【命令】atb loop check（不带 --json）。
 * 预期：退出码 0，不出现「核对响应超过 2048 字节」报错；输出含「另有 N 条」注明，调度主会话
 *       能从文本输出读到核对结论与合回清单被裁的事实。
 * 单号：BUG-20261217-001。
 */
test('SC-02 超限时文本模式核对不报错并注明另有条数', async function testCheckTextOutputNotesRemainderInsteadOfError(t) {
  const { agent } = f_world(t);
  f_seedOversizeQueue();
  // 输入：与 SC-01 同一账本现场，走主调度提示词里的文本核对入口
  const result = await agent.run(['loop', 'check']);
  // 预期 1：不再整体报错（现状实测退出码 1、报「核对响应超过 2048 字节」）
  assert.equal(result.code, 0, `文本模式核对应成功：${result.err || result.out}`);
  assert.doesNotMatch(result.out, /核对响应超过/, '输出不应再出现字节超限报错');
  // 预期 2：注明另有条数，调度能得知合回清单被裁
  assert.match(result.out, /另有 \d+ 条/, `文本输出应注明「另有 N 条」：${result.out.slice(0, 300)}`);
  // 预期 3：核对结论仍可读（相位与计数文本保留）
  assert.match(result.out, /mergeback/, '文本输出应保留 nextAction 结论');
  assert.match(result.out, /待合回 15/, '文本输出应保留待合回计数');
});

/**
 * 场景：SC-G1（护栏，不登记）核对响应未超限时输出逐字段完整——不裁剪、不注明、失败原因照常保留。
 * 输入：【账本】1 条 pending + 1 条短原因 failed（响应远小于 2048 字节）。【命令】atb loop check --json。
 * 预期：退出码 0；无 mergeQueueNote 字段；mergeQueue 2 条且 failed 条目携带完整 reason。
 * 单号：BUG-20261217-001（护栏用例不登记，守护「裁剪只在超限时发生」的不变式）。
 */
test('SC-G1 未超限时核对输出完整不裁剪', async function testSmallMergeQueueStaysUntouched(t) {
  const { agent } = f_world(t);
  // 输入：小清单现场（1 条 pending + 1 条短原因 failed）
  f_seedMergeRun(1, { reason: '注入的合回失败（样例世界）' });
  f_seedMergeRun(8);
  const raw = await agent.run(['loop', 'check', '--json']);
  const check = f_parseJson(raw);
  // 预期：输出完整——不裁剪、不注明、原因保留
  assert.ok(Buffer.byteLength(raw.out, 'utf8') <= 2048, '小清单输出应在 2048 字节内');
  assert.equal('mergeQueueNote' in check, false, `未裁剪时不应下发「另有 N 条」注明：${raw.out.slice(0, 300)}`);
  assert.equal((check.mergeQueue ?? []).length, 2, `未裁剪时合回清单应完整 2 条：${raw.out.slice(0, 300)}`);
  const failedEntry = (check.mergeQueue ?? []).find((e) => e.state === 'failed');
  assert.equal(failedEntry?.reason, '注入的合回失败（样例世界）', '未超限时应保留失败原因原文');
});

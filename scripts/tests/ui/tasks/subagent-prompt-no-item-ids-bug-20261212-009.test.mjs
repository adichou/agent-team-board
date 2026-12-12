// BUG-20261212-009 发给子代理的提示词不应出现需求/Bug 单号：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。两个观察面都来自真实生产路径——
// ① AI 分析提示词：任务页创建分析轮（POST /api/refine/create），响应里的 prompt 即
//    i_refineLoopPrompt 的生产构建结果（页面「复制调度提示词」同源）；
// ② AI 开发执行者提示词：执行详情「以新配置重试本项」同款生产路由（POST
//    /api/dispatch/codex/retry-item）触发调度器为已计划条目重建执行，执行者提示词在启动执行器
//    前落盘 runtime/dispatch/runs/<runId>/prompt.md（后台派发的真实落盘位置）。
// 环境提示词段里 CLI/技能文件路径取自本检出（工作区目录名含条目编号），属环境路径而非出处
// 标注——断言前先剥离真实仓库根前缀与条目号本身。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';
const f_REAL_ROOT = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
// 调度节奏加速：压缩调度器等待的环境旋钮（只压缩等待，行为语义不变）
const f_originalTick = process.env.ATB_TICK_MS;
const f_originalSettle = process.env.ATB_SETTLE_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_TICK_MS; else process.env.ATB_TICK_MS = f_originalTick;
  if (f_originalSettle === undefined) delete process.env.ATB_SETTLE_MS; else process.env.ATB_SETTLE_MS = f_originalSettle;
});
process.env.ATB_TICK_MS = '300';
process.env.ATB_SETTLE_MS = '300';

// 私有：找出一篇文本里所有条目编号命中的行，返回「行号：命中编号」清单；无命中返回空数组。
// 只认完整编号（REQ-/BUG- + 8 位日期 + 3 位序号），不误伤 <REQ-ID>、REQ-/BUG- 等占位写法。
function f_itemIdHits(text) {
  const hits = [];
  for (const [index, line] of String(text ?? '').split('\n').entries()) {
    const found = line.match(/\b(?:REQ|BUG)-\d{8}-\d{3}\b/g);
    if (found) hits.push(`第${index + 1}行 ${found.join('、')}：${line.trim().slice(0, 40)}`);
  }
  return hits;
}

// 私有：剥离环境路径（真实仓库根——工作区目录名含条目编号）与条目号本身，再统计剩余命中。
function f_ruleIdHits(text, itemId = '') {
  let cleaned = String(text ?? '').split(`${f_REAL_ROOT}/`).join('').split(f_REAL_ROOT).join('');
  if (itemId) cleaned = cleaned.split(itemId).join('<条目号>');
  return f_itemIdHits(cleaned);
}

/**
 * 场景：AI 分析发给子代理的提示词全文不含看板条目编号（页面创建分析轮的真实生产响应）。
 * 输入：【文件】一条已接受需求；【界面】任务页 AI 分析模式点「创建/开始一轮」，捕获创建响应。
 * 预期：响应的 prompt 为完整分析提示词（含 refine done 回执与规格映射条款，真实构建基线）；
 *       除环境路径与条目号外全文搜不到完整单号；挂起续跑条款的含义保留（去编号不失句）。
 * 单号：BUG-20261212-009
 */
test('SC-01 分析提示词除环境路径外全文没有条目编号且条款完整', async function testRefinePromptHasNoRuleItemIds(t) {
  // 输入：一条已接受需求；打开看板任务页 AI 分析模式并创建一轮
  const a = i_item(1, { status: 'accepted' });
  const f = await i_openBoard(t, i_boardData({ items: [a] }));
  const created = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="refine"]').click();
  await f.page.locator('#refineCreate').click();
  const response = await created;
  assert.equal(response.status(), 200, `装配：分析轮应真实创建，实际 ${response.status()}`);
  const body = await response.json();

  // 预期 1（观察面基线）：响应携带完整分析提示词（领取、回执与映射条款在位）
  const prompt = String(body.prompt || '');
  assert.ok(prompt.includes('atb refine done'), '预期 1 基线：提示词应包含 refine done 回执说明（真实构建证据）');
  assert.ok(prompt.includes('规格与用例映射'), '预期 1 基线：提示词应包含规格与用例映射条款（真实构建证据）');

  // 预期 2：除环境路径与条目号外全文没有条目编号（登记时挂起续跑条款带两个规则单号，修复后应去编号）
  const hits = f_ruleIdHits(prompt, a.id);
  assert.deepEqual(hits, [], `预期 2：分析提示词不应出现条目编号（环境路径除外），命中：\n${hits.join('\n')}`);

  // 预期 3：挂起续跑条款的行为说明保留（登记时带单号的句子改写后含义不丢）
  assert.ok(prompt.includes('该条目优先续跑') && prompt.includes('答案随续跑回传'),
    '预期 3：挂起续跑条款应保留完整含义（不因去单号丢句）');
});

/**
 * 场景：AI 开发给执行者的提示词（运行账本落盘版）除条目号与环境路径外不含条目编号，且步骤完整。
 * 输入：【文件】已计划条目、已收尾的执行记录与派发配置（显式模型，CLI 未配置走启动失败路径）；
 *       【界面】打开看板后经执行详情同款生产路由触发重试，调度器认领并落盘执行者提示词。
 * 预期：运行账本恰落盘一份执行者提示词（含条目号与认领/上报步骤）；除条目号与环境路径外
 *       全文搜不到完整单号；开源选型条款含义保留（去编号不失句）。
 * 单号：BUG-20261212-009
 */
test('SC-02 开发执行者提示词除条目号与环境路径外全文没有单号且步骤完整', async function testDevWorkerPromptHasNoRuleItemIds(t) {
  // 输入：已计划条目 + 已收尾执行记录（重试路由的前置）+ 显式模型派发配置 + Git 项目
  const a = i_item(1, { status: 'planned' });
  const f = await i_openBoard(t, i_boardData({ git: false, items: [a], async setup(environment) {
    // lite git 的空提交（--allow-empty）不产生提交对象：写入一个文件做真实初始提交，工作区认领才有目标分支
    await environment.git.i_run(['init', '-b', 'main']);
    environment.fs.writeTextFile(`${i_PROJECT_ROOT}/README.md`, '# demo\n');
    await environment.git.i_run(['add', 'README.md']);
    await environment.git.i_run(['commit', '-m', 'chore: 初始提交']);
    await environment.git.i_run(['branch', 'dev']);
  }, seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-20260101-000000-abcd`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-20260101-000000-abcd/run.json`, JSON.stringify({
      runId: 'run-20260101-000000-abcd', itemId: a.id, projectRoot: i_PROJECT_ROOT, phase: 'failed',
      startedAt: '2026-01-01T00:00:00.000Z', attempts: [], prompt: '种子运行', modelSnapshot: null,
    }));
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`, JSON.stringify({
      codex: { enabled: false, modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'medium' } },
    }));
  } }));
  // 装配自检：服务进程应读到播种的派发设置（同一内存卷的独立观测）
  const settingsSeen = await f.environment.http.request('GET',
    `/api/dispatch/settings?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(settingsSeen.json && settingsSeen.json.settings && settingsSeen.json.settings.codex.modelSelection.modelId, 'test-model',
    `装配：服务进程应读到播种的派发设置，实际：${JSON.stringify((settingsSeen.json || {}).settings || settingsSeen.json)}`);
  // 输入：经执行详情「以新配置重试本项」的生产路由触发重试（为已计划条目重建执行并落盘执行者
  // 提示词）；深链入口已随 REQ-20261209-003 隐藏，按钮所在面板不可达，这里用装配直调请求面走
  // 同一条生产路由（f.environment.http.request，测试进程对真实 serve 回环请求）。
  const retried = await f.environment.http.request('POST',
    `/api/dispatch/codex/retry-item?project=${encodeURIComponent(i_PROJECT_ROOT)}`,
    { runId: 'run-20260101-000000-abcd', modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'medium' } });
  // 装配自检：种子执行记录应真实落盘（路径与共享卷口径核对）
  const seeded = f.environment.fs.listDir(`${i_BOARD_ROOT}/runtime/dispatch/runs`);
  const seededInner = seeded.includes('run-20260101-000000-abcd') ? f.environment.fs.listDir(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-20260101-000000-abcd`) : [];
  if (!seeded.includes('run-20260101-000000-abcd') || !seededInner.includes('run.json')) {
    assert.fail(`装配：种子执行记录应落盘，实际 runs 目录：${JSON.stringify(seeded)}，seed-run 内：${JSON.stringify(seededInner)}`);
  }
  assert.equal(retried.status, 200, `装配：重试应真实受理并新建执行，实际 ${retried.status}：${JSON.stringify(retried.body)}`);
  const newRunId = retried.json && retried.json.runId;
  assert.ok(typeof newRunId === 'string' && newRunId && newRunId !== 'run-20260101-000000-abcd',
    `装配：应新建运行，实际 status ${retried.status}：${JSON.stringify(retried.json ?? retried.text ?? retried)}`);

  // 预期 1（观察面基线）：执行者提示词在启动执行器前落盘到运行账本，内容真实（条目号 + 认领/上报步骤）
  const promptPath = `${i_BOARD_ROOT}/runtime/dispatch/runs/${newRunId}/prompt.md`;
  await expect.poll(() => f.environment.fs.listDir(`${i_BOARD_ROOT}/runtime/dispatch/runs/${newRunId}`).includes('prompt.md'),
    { timeout: 10_000, message: '执行者提示词应在新执行启动前落盘到运行账本' }).toBe(true);
  const prompt = f.environment.fs.readTextFile(promptPath);
  assert.ok(prompt.includes(a.id), '预期 1 基线：提示词应包含条目号（执行者要知道处理哪条）');
  assert.ok(prompt.includes('claim') && prompt.includes('report'), '预期 1 基线：提示词应包含认领与上报步骤（真实构建证据）');

  // 预期 2：除条目号与环境路径外全文没有条目编号（登记时开源选型条款带规则单号，修复后应去编号）
  const hits = f_ruleIdHits(prompt, a.id);
  assert.deepEqual(hits, [], `预期 2：开发执行者提示词不应出现条目编号（条目号与环境路径除外），命中：\n${hits.join('\n')}`);

  // 预期 3：开源选型条款的行为说明保留（登记时带单号的句子改写后含义不丢）
  assert.ok(prompt.includes('开源选型') && prompt.includes('优先复用成熟开源库'),
    '预期 3：开源选型条款应保留完整含义（不因去单号丢句）');
});

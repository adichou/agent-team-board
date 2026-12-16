// REQ-20261216-011 开发主调度提示词并行补满在途：并发模式（并发度 > 1）下提示词含
// 「头部并行句 / 派满与补派取单规则 / busy 处理说明 / 合回批次说明」四处表述，数字按任务设置
// concurrency.develop 生效值生成，不再保留串行旧句；串行模式（并发度 = 1）文本零变化（护栏）。
// 业务真实执行：atb CLI（loop prompt）经 mock agent 在内存 Git 世界输出真实提示词；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git）。
// 实现前红灯：提示词仍是串行口径——SC-01 / SC-02 红在四处并行表述不存在且串行旧句仍在。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：装配独立项目（Git 世界 dev 基线 + 已计划条目 + 任务设置开发并发度种子）并返回 Agent 句柄。
// 条目状态、文档与任务设置属测试夹具装配（内存卷样例世界），不是看板应用数据直写。
function f_world(t, { items = 2, develop = 8 } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dev-prompt-parallel-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ concurrency: { refine: 3, develop } }));
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  for (let i = 1; i <= items; i++) {
    const id = `REQ-20261216-91${i}`;
    fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: `并行派发条目 ${i}`, createdAt: `2026-12-16T00:0${i}:00Z`, history: [] }));
    const doc = `${f_BOARD}/data/requirements/${id}`;
    fs.mkdirSync(doc, { recursive: true });
    fs.writeFileSync(`${doc}/README.md`, `# ${id} 并行派发条目 ${i}\n`);
  }
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261216-011']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }) };
}

// 私有：断言消息里只放可打印净化后的命令输出尾部（CLI 输出含控制字节会卡报告器，同既有用例口径）。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 200);
}

/** 场景：并发模式（开发并发度 8）的调度提示词含四处并行表述且串行旧句移除（从真实 CLI 入口验证）。
 * 实现前红灯：提示词仍是串行口径——头部并行句、派满取单规则、busy 说明、合回批次说明都不存在，
 * 「每完成一项领取下一项」「nextAction=continue 时启动下一个新子代理」等串行旧句仍在。
 * 输入：4 条已计划条目；种子任务设置 concurrency: { refine: 3, develop: 8 }；执行 atb loop prompt。
 * 预期 1：头部并行句「可同时展开最多 8 个子代理并行开发」在位。
 * 预期 2：取单规则为「启动时一次派出 min(8, …)」且「一次补派至在途满 8 或队列取空」。
 * 预期 3：串行旧句移除——「每轮新启动一个子代理…领取当前队列中最早的一个」「每完成一项，立即核对并从
 *         当前已计划队列（最旧优先）领取下一项」「nextAction=continue 时启动下一个新子代理」均不出现。
 * 预期 4：busy 处理说明整句在位（在途已满等回执；串行合回或全量测试进行中不补派）。
 * 预期 5：合回批次说明在位（在途清零攒一批、一次 mergeback 一次全量测试、不要在合回期间派发）。
 * 单号：REQ-20261216-011（SPEC-01 / SPEC-02 / SPEC-03 / SPEC-04）
 */
test('SC-01 并发模式提示词含四处并行表述且串行旧句移除', async function testDevPromptParallelFillSentences(t) {
  // 输入：并发度 8 的世界，读取开发调度提示词
  const { agent } = f_world(t, { items: 4, develop: 8 });
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `loop prompt 应成功：${f_tail(prompt.err || prompt.out)}`);
  const text = prompt.out;

  // 预期 1：头部并行句（数字 8 来自设置生效值）
  assert.ok(text.includes('在当前项目的 Agent 会话中执行本提示词：可同时展开最多 8 个子代理并行开发，各自领取不同的已计划条目。'),
    `预期 1：提示词应含头部并行句：${f_tail(text)}`);

  // 预期 2：派满与补派取单规则（启动派满、回执后补派至满额或取空）
  assert.ok(text.includes('实时取单：启动时一次派出 min(8, 已计划队列待处理数) 个子代理'),
    `预期 2a：提示词应含「启动时一次派出 min(8, …)」：${f_tail(text)}`);
  assert.ok(text.includes('nextAction=continue 且在途不足 8、队列有余时，一次补派至在途满 8 或队列取空'),
    `预期 2b：提示词应含「一次补派至在途满 8 或队列取空」：${f_tail(text)}`);

  // 预期 3：串行旧句移除（三类字样均不得出现）
  assert.ok(!text.includes('每轮新启动一个子代理'), '预期 3a：并发模式不应保留「每轮新启动一个子代理」旧句');
  assert.ok(!text.includes('每完成一项，立即核对并从当前已计划队列（最旧优先）领取下一项'),
    '预期 3b：并发模式不应保留「每完成一项领取下一项」旧取单句');
  assert.ok(!text.includes('nextAction=continue 时启动下一个新子代理'),
    '预期 3c：并发模式不应保留「启动下一个新子代理」单数口径');

  // 预期 4：busy 处理说明整句在位
  assert.ok(text.includes('领取返回 busy 时把提示返回主会话：在途已满则等回执；串行合回或全量测试进行中则不补派，等 loop check 回到空闲后再补满。'),
    `预期 4：提示词应含 busy 处理说明：${f_tail(text)}`);

  // 预期 5：合回批次说明在位
  assert.ok(text.includes('在途清零后待合回条目攒成一批，由一次 mergeback 串行合回、一次全量测试'),
    `预期 5a：提示词应含合回批次说明：${f_tail(text)}`);
  assert.ok(text.includes('不要在合回期间派发'), `预期 5b：提示词应含「不要在合回期间派发」：${f_tail(text)}`);
});

/** 场景：并发上限数字随任务设置变化（并发度 5），证明不是写死的另一套值（从真实 CLI 入口验证）。
 * 实现前红灯：四处并行表述尚不存在（无论数字几）。
 * 输入：2 条已计划条目；种子任务设置 concurrency: { refine: 3, develop: 5 }；执行 atb loop prompt。
 * 预期 1：头部并行句与补派规则按 5 生成。
 * 预期 2：提示词不出现其他数值口径（如「最多 8 个子代理并行开发」「补派至在途满 8」）。
 * 单号：REQ-20261216-011（SPEC-05）
 */
test('SC-02 并发上限数字按设置值生成不写死', async function testDevPromptLimitFollowsSetting(t) {
  // 输入：并发度 5 的世界，读取开发调度提示词
  const { agent } = f_world(t, { items: 2, develop: 5 });
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `loop prompt 应成功：${f_tail(prompt.err || prompt.out)}`);
  const text = prompt.out;

  // 预期 1：四处表述的核心句按 5 生成
  assert.ok(text.includes('可同时展开最多 5 个子代理并行开发'), `预期 1a：并行句应按设置值 5：${f_tail(text)}`);
  assert.ok(text.includes('启动时一次派出 min(5, 已计划队列待处理数) 个子代理'), `预期 1b：取单规则应按设置值 5：${f_tail(text)}`);
  assert.ok(text.includes('一次补派至在途满 5 或队列取空'), `预期 1c：补派规则应按设置值 5：${f_tail(text)}`);

  // 预期 2：不出现写死的其他数值口径
  assert.ok(!text.includes('最多 8 个子代理并行开发'), '预期 2a：不应写死「最多 8 个子代理并行开发」');
  assert.ok(!text.includes('补派至在途满 8'), '预期 2b：不应写死「补派至在途满 8」');
});

/** 场景：串行模式（开发并发度 1）提示词维持现行口径零变化（护栏，不随本单登记）。
 * 当前即绿：并发化串行分支会立即红灯。
 * 输入：2 条已计划条目；种子任务设置 concurrency: { refine: 3, develop: 1 }；执行 atb loop prompt。
 * 预期 1：串行三句在位（每轮新启动一个子代理 / 每完成一项领取下一项 / 同一时间只运行一个）。
 * 预期 2：并行派发与合回批次表述不出现。
 * 单号：REQ-20261216-011（SPEC-02 串行分态，护栏）
 */
test('护栏 串行模式提示词维持现行口径', async function testDevPromptConcurrencyOneStaysSerial(t) {
  // 输入：并发度 1 的世界，读取开发调度提示词
  const { agent } = f_world(t, { items: 2, develop: 1 });
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `loop prompt 应成功：${f_tail(prompt.err || prompt.out)}`);
  const text = prompt.out;

  // 预期 1：串行三句在位
  assert.ok(text.includes('每轮新启动一个子代理'), `预期 1a：串行口径应保留「每轮新启动一个子代理」：${f_tail(text)}`);
  assert.ok(text.includes('每完成一项，立即核对并从当前已计划队列（最旧优先）领取下一项'),
    `预期 1b：串行口径应保留原取单句：${f_tail(text)}`);
  assert.ok(text.includes('同一时间只运行一个'), `预期 1c：串行口径应保留「同一时间只运行一个」：${f_tail(text)}`);

  // 预期 2：并行派发与合回批次表述不出现
  assert.ok(!text.includes('可同时展开最多'), '预期 2a：串行模式不应出现并行派发表述');
  assert.ok(!text.includes('启动时一次派出'), '预期 2b：串行模式不应出现派满取单表述');
  assert.ok(!text.includes('不要在合回期间派发'), '预期 2c：串行模式不应出现合回批次说明');
});

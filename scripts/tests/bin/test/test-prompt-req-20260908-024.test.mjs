// REQ-20260908-024 AI 测试 loop——Agent 做什么（调度提示词与领取指引的契约）、命令帮助的命令行黑盒用例。
// 「Agent 做什么」落地的形态是文字契约：调度提示词（atb test prompt）和领取回执里的 QA 指引
//（qaInstructions）必须把规格第 3 节的两步、头脑风暴清单、覆盖率口径、如实报告与只增用例的铁律交代清楚。
// atb 经 lite 虚拟 node 子进程执行真实入口；断言只看命令行输出。
// 共享装配见 scripts/tests/lib/qa-loop-world.mjs。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_qaItem, i_qaWorld } from '../../lib/qa-loop-world.mjs';
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：装配世界并建立宿主 Agent 与人工终端——atb 命令经 lite-ai-agent 宿主实例发起（package.json 的 bin 声明入口）。
function f_world(t, options) {
  const w = i_qaWorld(t, options);
  return { ...w, agent: i_createMockAgent({ projectRoot: w.root }), human: i_createHumanTerminal({ projectRoot: w.root }) };
}

// 私有：取调度提示词与领取回执里的 QA 指引，拼成 Agent 实际能读到的全部文字。
async function f_instructions(t) {
  const w = f_world(t, { items: [i_qaItem(1)] });
  const { prompt } = await w.agent.json(['test', 'prompt']);
  const next = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  return { prompt, guide: String(next.qaInstructions ?? ''), all: `${prompt}\n${next.qaInstructions ?? ''}`, w };
}

/**
 * 场景：3.1 条目 README 规格里有某一点在 test-cases.md 没有对应用例，AI 测试要对照规格补缺。
 * 输入：【命令】atb test prompt --json；atb test next --json。
 * 预期 1：文字契约要求对照 README 每项规格核对 test-cases.md 并补写用例说明与用例代码；
 * 预期 2：要求用 code-ref-js 引用块登记（测试文件路径 + 具名用例方法）并同步用例统计与编号；
 * 预期 3：领取回执带 QA 指引（子代理不必依赖主会话转述）。
 * 单号：REQ-20260908-024。
 */
test('3.1 对照规格补缺', async function test_3_1_对照规格补缺(t) {
  const { prompt, guide, all } = await f_instructions(t);
  // 预期 1：对照规格核对并补写
  assert.equal(typeof prompt, 'string', '调度提示词应是文本');
  assert.match(all, /README/, '应要求对照条目 README');
  assert.match(all, /规格/, '应要求逐项核对规格');
  assert.match(all, /test-cases\.md/, '应要求核对用例文档');
  // 预期 2：登记机制与统计编号
  assert.match(all, /code-ref-js/, '应要求用 code-ref-js 引用块登记新用例');
  assert.match(all, /具名/, '应要求用例方法具名');
  assert.match(all, /用例统计/, '应要求同步用例统计');
  assert.match(all, /编号/, '应要求同步编号');
  // 预期 3：领取回执自带 QA 指引
  assert.equal(guide.length > 0, true, '领取回执应带 QA 指引');
});

/**
 * 场景：3.2 头脑风暴——边界值与空值。
 * 输入：【命令】atb test prompt --json；atb test next --json。
 * 预期：文字契约要求对已有用例想「边界值、空值」路径并补成用例。
 * 单号：REQ-20260908-024。
 */
test('3.2 头脑风暴覆盖边界值与空值', async function test_3_2_头脑风暴覆盖边界值与空值(t) {
  const { all } = await f_instructions(t);
  // 预期：清单里有边界值、空值
  assert.match(all, /边界值/, '头脑风暴清单应包含边界值');
  assert.match(all, /空值/, '头脑风暴清单应包含空值');
});

/**
 * 场景：3.3 头脑风暴——失败与回滚。
 * 输入：【命令】atb test prompt --json；atb test next --json。
 * 预期：文字契约要求检查失败与回滚路径，预期写明原数据不部分落盘、可重试。
 * 单号：REQ-20260908-024。
 */
test('3.3 头脑风暴覆盖失败与回滚', async function test_3_3_头脑风暴覆盖失败与回滚(t) {
  const { all } = await f_instructions(t);
  // 预期：失败与回滚路径及其预期口径
  assert.match(all, /失败与回滚/, '头脑风暴清单应包含失败与回滚');
  assert.match(all, /部分落盘/, '应要求失败回滚用例写明原数据不部分落盘');
  assert.match(all, /可重试/, '应要求失败回滚用例写明可重试');
});

/**
 * 场景：3.4 头脑风暴——取消与超时。
 * 输入：【命令】atb test prompt --json；atb test next --json。
 * 预期：文字契约要求检查取消与超时路径，预期写明后续副作用停止、状态可恢复。
 * 单号：REQ-20260908-024。
 */
test('3.4 头脑风暴覆盖取消与超时', async function test_3_4_头脑风暴覆盖取消与超时(t) {
  const { all } = await f_instructions(t);
  // 预期：取消与超时路径及其预期口径
  assert.match(all, /取消与超时/, '头脑风暴清单应包含取消与超时');
  assert.match(all, /副作用停止/, '应要求取消超时用例写明后续副作用停止');
  assert.match(all, /可恢复/, '应要求取消超时用例写明状态可恢复');
});

/**
 * 场景：3.5 头脑风暴——并发与竞态。
 * 输入：【命令】atb test prompt --json；atb test next --json。
 * 预期：文字契约要求检查并发与竞态路径（旧响应不覆盖新输入、重复操作不重复创建等）。
 * 单号：REQ-20260908-024。
 */
test('3.5 头脑风暴覆盖并发与竞态', async function test_3_5_头脑风暴覆盖并发与竞态(t) {
  const { all } = await f_instructions(t);
  // 预期：并发与竞态路径及示例
  assert.match(all, /并发与竞态/, '头脑风暴清单应包含并发与竞态');
  assert.match(all, /旧响应不覆盖新输入|重复操作不重复创建/, '应给出竞态场景的示例');
});

/**
 * 场景：3.6 头脑风暴——外部环境资源状态。
 * 输入：【命令】atb test prompt --json；atb test next --json。
 * 预期 1：文字契约要求检查外部环境异常分支（文件系统 / 网络 / 子进程 / 时钟 / Git）；
 * 预期 2：要求通过可控注入触达，不靠真实网络或真实睡眠猜时序。
 * 单号：REQ-20260908-024。
 */
test('3.6 头脑风暴覆盖外部环境资源状态', async function test_3_6_头脑风暴覆盖外部环境资源状态(t) {
  const { all } = await f_instructions(t);
  // 预期 1：外部环境各类资源
  assert.match(all, /外部环境/, '头脑风暴清单应包含外部环境资源状态');
  for (const kind of ['文件系统', '网络', '子进程', '时钟', 'Git']) {
    assert.match(all, new RegExp(kind), `外部环境清单应包含${kind}`);
  }
  // 预期 2：可控注入，不猜时序
  assert.match(all, /注入/, '应要求通过可控注入触达外部环境异常');
  assert.match(all, /真实睡眠|真实网络/, '应说明不靠真实网络或真实睡眠猜时序');
});

/**
 * 场景：3.7 条目有覆盖率报告（本单新增代码未覆盖行清单）。
 * 输入：【命令】atb test prompt --json；atb test next --json。
 * 预期：文字契约说明覆盖率清单只作参考输入，头脑风暴不止于未覆盖行，不设覆盖率门槛。
 * 单号：REQ-20260908-024。
 */
test('3.7 覆盖率清单只作参考输入', async function test_3_7_覆盖率清单只作参考输入(t) {
  const { all } = await f_instructions(t);
  // 预期：覆盖率只作参考，不设门槛
  assert.match(all, /覆盖率/, '应提及覆盖率报告');
  assert.match(all, /未覆盖行/, '应提及本单新增代码未覆盖行清单');
  assert.match(all, /只作参考|参考输入/, '应说明覆盖率清单只作参考输入');
  assert.match(all, /不设覆盖率门槛|不止于未覆盖行/, '应说明头脑风暴不止于未覆盖行、不设门槛');
});

/**
 * 场景：3.8 条目 README 存在不可验证、前后矛盾或标着待人工确认的规格点。
 * 输入：【命令】atb test prompt --json；atb test next --json。
 * 预期 1：文字契约要求把这类问题如实列进回执、不替人工确认、不自行修改 README 规格、只覆盖可验证部分；
 * 预期 2：回执入口 --issue 可重复携带问题；运行中的条目只读 README（领取指引写明不改 README）。
 * 单号：REQ-20260908-024。
 */
test('3.8 规格问题如实报告', async function test_3_8_规格问题如实报告(t) {
  const { all } = await f_instructions(t);
  // 预期 1：如实报告的口径
  for (const word of ['不可验证', '前后矛盾', '待人工确认']) {
    assert.match(all, new RegExp(word), `应要求报告${word}的规格点`);
  }
  assert.match(all, /不替人工确认/, '应说明不替人工确认');
  assert.match(all, /不.*修改.*README|不改.*README/, '应说明不自行修改 README 规格');
  assert.match(all, /可验证/, '应说明补用例只覆盖可验证部分');
  // 预期 2：回执入口与只增用例铁律
  assert.match(all, /--issue/, '应给出报告问题的回执参数');
  assert.match(all, /只能新增用例|只增用例/, '应写明只增用例的铁律');
});

/**
 * 场景：命令帮助列出 AI 测试 loop 的全部子命令（Agent 与人都能从 atb help 找到入口）。
 * 输入：【命令】atb --help。
 * 预期：帮助文本含 atb test next / check / prompt / abort 与回执 done / fail / release 的用法行。
 * 单号：REQ-20260908-024。
 */
test('命令帮助列出 atb test 子命令', async function test_命令帮助列出_atb_test_子命令(t) {
  const w = f_world(t, { items: [] });
  // 输入：查看命令帮助
  const help = await w.agent.run(['--help']);
  assert.equal(help.code, 0, `atb --help 应成功：${help.err || help.out}`);
  // 预期：每个子命令都有用法行
  for (const sub of ['next', 'check', 'prompt', 'abort', 'done', 'fail', 'release']) {
    assert.match(help.out, new RegExp(`atb test ${sub}\\b`), `帮助文本应含 atb test ${sub} 的用法行`);
  }
  assert.match(help.out, /待测试/, '帮助文本应说明 AI 测试 loop 的队列是待测试条目');
});

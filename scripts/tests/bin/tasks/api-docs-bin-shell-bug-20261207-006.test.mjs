// BUG-20261207-006 命令行接口文档初稿把 bin 命令文件内容当 JS 执行：命令行黑盒用例。
// 人工终端执行完整 atb apidocs 命令（真实生产逻辑），环境边界全部经 litenvi-node 门面
//（文件走 lite-fs 内存卷，子进程走 lite-child_process 虚拟命令集）。项目数据（package.json、
// bin 命令文件、版本计划）一律经 seed 写进 /mock/project（初始条件），初稿内容一律经真实命令
// atb apidocs start / show 产生，不手写初稿、不 Mock 任何自研业务函数。
// 覆盖面：shell 声明行（#!/bin/sh）的 bin 命令文件按声明行解释器执行取 help 并收录真实用法
//（EXPECT-01）；JS 命令文件与 shell 命令文件并存时互不影响（EXPECT-01 / EXPECT-02）。
// 本单分析阶段（业务未实现）：以下用例当前必须真实红灯——现状实现把 bin 文件内容交给
// node -e 当 JS 求值，sh 包装脚本必然语法报错，初稿该命令一节只有「未获取到 help」，
// 断言落在 node:assert 的决定性断言上（红灯为 ERR_ASSERTION，不是装配错误）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createHumanTerminal, i_MOCK_PROJECT_ROOT, i_resetHookWorld } from '../../lib/mock-agent.mjs';

// 虚拟 OS 命令集（shell 启动脚本子集里的 echo 经外部命令分派）：显式安装，导入不登记，重复调用幂等。
t_installOsCommands();

const f_ID = 'BLD-20261201-001';
const f_ROOT = i_MOCK_PROJECT_ROOT;
// SPEC-04 规定的初稿落盘位置：版本计划的运行目录（runtime 不进 Git）
const f_DRAFT_DIR = path.join(f_ROOT, 'agent-team-board', 'runtime', 'builds', 'versions', f_ID, 'api-docs');

/** 输入：seed 后的人工终端（每个用例先 i_resetHookWorld 重建内存卷再装配）。 */
function f_terminal() {
  return i_createHumanTerminal({ projectRoot: f_ROOT });
}

/** 输入：播种版本计划记录（status 可覆写为 merging 等门禁场景）。 */
function f_seedVersion({ status = 'draft' } = {}) {
  const dir = path.join(f_ROOT, 'agent-team-board', 'runtime', 'builds', 'versions', f_ID);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'version.json'),
    JSON.stringify({ id: f_ID, name: 'v1.0', description: '原始版本说明', status, items: [], langs: ['cn'] }),
  );
}

// sh 包装脚本（模拟 bin/atb 形态）：首行 shell 声明行，脚本体为路径处理子集
//（$0 定位自身、绝对路径短路、相对路径以 pwd 补全）后输出用法、参数与报错说明。
const f_SHELL_SCRIPT = [
  '#!/bin/sh',
  '# demo-sh —— sh 包装脚本（模拟 bin/atb 形态：声明行定位自身，输出用法）',
  'script=$0',
  'case $script in',
  '  /*) ;;',
  '  *) script=$(pwd)/$script ;;',
  'esac',
  'echo "用法：demo-sh <名字>"',
  'echo "参数：名字 要问候的人"',
  'echo "报错：名字为空时以退出码 3 结束"',
  'exit 0',
  '',
].join('\n');

/** 输入：播种带 bin 命令的 Node 项目——bins 指定命令清单（JS 命令固定为既有 REQ 用例同款 demo，
 * demo-sh 为 shell 声明行包装脚本），并建 scripts/tests/bin 检测目录；exportDir 为 false 时不建
 * scripts/tests/export（只检测出 bin，初稿只有 API-bin.md）。 */
function f_seedBinProject({ bins, exportDir = false } = {}) {
  fs.writeFileSync(path.join(f_ROOT, 'package.json'), JSON.stringify({ name: 'demo', version: '1.0.0', bin: bins }));
  if (exportDir) fs.mkdirSync(path.join(f_ROOT, 'scripts', 'tests', 'export'), { recursive: true });
  fs.mkdirSync(path.join(f_ROOT, 'scripts', 'tests', 'bin'), { recursive: true });
  fs.mkdirSync(path.join(f_ROOT, 'bin'), { recursive: true });
  if (bins.demo) {
    fs.writeFileSync(
      path.join(f_ROOT, 'bin', 'demo'),
      '#!/usr/bin/env node\nif (process.argv.includes("--help")) { console.log("用法：demo <名字>\\n参数：名字 要打招呼的人\\n报错：名字为空时以退出码 2 结束"); process.exit(0); }\nconsole.log("hello");\n',
    );
  }
  if (bins['demo-sh']) fs.writeFileSync(path.join(f_ROOT, 'bin', 'demo-sh'), f_SHELL_SCRIPT);
}

/**
 * 场景：bin 命令文件带 shell 声明行（#!/bin/sh）时，初稿按声明行解释器执行取 --help，收录真实用法原文（CLI 入口）。
 * 输入：【文件】package.json bin 只配 demo-sh → bin/demo-sh（sh 包装脚本，输出用法/参数/报错）
 *      + scripts/tests/bin 检测目录 + 版本计划；【命令行】atb apidocs start --id、atb apidocs show。
 * 预期：start 成功；初稿 demo-sh 一节含「用法（--help 原文）」收录「用法：demo-sh <名字>」、
 *      参数说明「要问候的人」、报错说明「名字为空时以退出码 3 结束」；整份初稿不出现「未获取到 help」；
 *      初稿落在版本运行目录 api-docs/ 下。
 * 单号：BUG-20261207-006 EXPECT-01。
 */
test('SC-B6-01 shell 声明命令初稿收录真实 help', async function test_SC_B6_01_shell声明命令初稿收录真实help() {
  i_resetHookWorld();
  f_seedVersion();
  f_seedBinProject({ bins: { 'demo-sh': 'bin/demo-sh' } });
  const term = f_terminal();
  // 输入：atb apidocs start --id <计划号> --json
  const started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  // 预期 0：start 成功（装配基线；失败说明环境问题而非本单缺陷）
  assert.equal(started.code, 0, `apidocs start 应成功：${started.err || started.out}`);
  // 输入：atb apidocs show <runId> --json 读初稿
  const view = JSON.parse((await term.run(['apidocs', 'show', JSON.parse(started.out).runId, '--json'])).out);
  const draft = view.drafts['API-bin.md'];
  // 预期 1：初稿存在且有全文
  assert.ok(draft && draft.length > 0, 'show 应给出 API-bin.md 初稿全文');
  // 预期 2：sh 声明的命令不再标「未获取到 help」（修复前红灯：现状整节只有该标注）
  assert.ok(!draft.includes('未获取到 help'), `sh 声明命令不应再标「未获取到 help」（实际初稿：${draft}）`);
  // 预期 3：help 原文进初稿（「用法（--help 原文）」代码块）
  assert.ok(draft.includes('用法：demo-sh <名字>'), '初稿应收录 sh 脚本输出的用法原文');
  // 预期 4：参数说明按既有规则从 help 原文提取
  assert.ok(draft.includes('要问候的人'), '参数说明应从 help 原文提取');
  // 预期 5：报错说明按既有规则从 help 原文提取
  assert.ok(draft.includes('名字为空时以退出码 3 结束'), '报错说明应从 help 原文提取');
  // 预期 6：初稿按既有落盘位置写在版本运行目录 api-docs/ 下
  assert.equal(fs.existsSync(path.join(f_DRAFT_DIR, 'API-bin.md')), true, 'API-bin.md 初稿应写在版本运行目录 api-docs/ 下');
});

/**
 * 场景：bin 清单同时有 JS 命令（demo，#!/usr/bin/env node）与 shell 声明命令（demo-sh）时，
 * 两者各按声明行取 help，互不影响（CLI 入口）。
 * 输入：【文件】bin 两条命令（demo 为既有 REQ 用例同款 JS 脚本；demo-sh 为 sh 包装脚本）
 *      + scripts/tests/bin 检测目录 + 版本计划；【命令行】start + show。
 * 预期：demo 一节照旧收录「用法：demo <名字>」「要打招呼的人」「退出码 2」（既有行为不变）；
 *      demo-sh 一节收录「用法：demo-sh <名字>」「要问候的人」「退出码 3」；
 *      整份初稿不出现「未获取到 help」。
 * 单号：BUG-20261207-006 EXPECT-01、EXPECT-02。
 */
test('SC-B6-02 JS 与 shell 声明命令并存互不影响', async function test_SC_B6_02_JS与shell声明命令并存互不影响() {
  i_resetHookWorld();
  f_seedVersion();
  f_seedBinProject({ bins: { demo: 'bin/demo', 'demo-sh': 'bin/demo-sh' } });
  const term = f_terminal();
  // 输入：atb apidocs start --id <计划号> --json 后 show 读初稿
  const started = await term.run(['apidocs', 'start', '--id', f_ID, '--json']);
  assert.equal(started.code, 0, `apidocs start 应成功：${started.err || started.out}`);
  const view = JSON.parse((await term.run(['apidocs', 'show', JSON.parse(started.out).runId, '--json'])).out);
  const draft = view.drafts['API-bin.md'];
  assert.ok(draft && draft.length > 0, 'show 应给出 API-bin.md 初稿全文');
  // 预期 1：JS 命令（demo）照旧收录用法、参数、报错说明（既有行为不变，修复前后都应通过）
  assert.ok(draft.includes('用法：demo <名字>'), 'JS 命令的用法原文应照旧收录');
  assert.ok(draft.includes('要打招呼的人'), 'JS 命令的参数说明应照旧提取');
  assert.ok(draft.includes('名字为空时以退出码 2 结束'), 'JS 命令的报错说明应照旧提取');
  // 预期 2：shell 声明命令（demo-sh）收录自己的用法、参数、报错说明（修复前红灯：该节只有「未获取到 help」）
  assert.ok(draft.includes('用法：demo-sh <名字>'), 'shell 声明命令的用法原文应收录');
  assert.ok(draft.includes('要问候的人'), 'shell 声明命令的参数说明应提取');
  assert.ok(draft.includes('名字为空时以退出码 3 结束'), 'shell 声明命令的报错说明应提取');
  // 预期 3：两个命令互不影响，整份初稿没有任何「未获取到 help」标注
  assert.ok(!draft.includes('未获取到 help'), `混合清单不应有「未获取到 help」（实际初稿：${draft}）`);
});

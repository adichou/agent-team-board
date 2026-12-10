// BUG-20261207-007 apidocs 命令组没写进总 --help、自己的用法说明漏 draft-prompt：命令行黑盒用例。
// 人工在终端执行完整 atb 命令（i_createHumanTerminal，不经钩子），环境边界全部经 litenvi-node
// 门面（lite-fs 内存卷 + lite-child_process 虚拟子进程），atb 安装自真实仓库脚本，不 Mock 任何业务。
// 覆盖面：总帮助列出 apidocs 组且对照组命令不变（EXPECT-01）；apidocs 用法文本列出全部 7 个子命令、
// 未知子命令仍打印完整用法（EXPECT-03 正常与异常流程）。
// 2026-12-08 修订（REQ-20261207-005 连带）：atb --help 自该单起只保留命令行，各组段题与独立锁说明
// 随之删除，SC-APR-01 原有的 apidocs.lock / docscheck.lock / skillscheck.lock 检索断言退役，
// 组的存在形式改为「用法行」，对照组改用命令行检索；详见该单 README「已确认的决定」。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_createHumanTerminal, i_MOCK_PROJECT_ROOT, i_resetHookWorld } from '../../lib/mock-agent.mjs';

const f_ROOT = i_MOCK_PROJECT_ROOT;

// apidocs 组全部 7 个子命令（与 scripts/atb.mjs 的实际分发一致；用法行检索的共同口径）
const f_API_SUBS = ['start', 'issue', 'done', 'fail', 'show', 'draft-prompt', 'finalize'];

/** 输入：seed 后的人工终端（每个用例先 i_resetHookWorld 重建内存卷再装配）。 */
function f_terminal() {
  return i_createHumanTerminal({ projectRoot: f_ROOT });
}

/**
 * 场景：人工终端执行 atb --help，总帮助文本里有 apidocs 命令组的全部用法行（与 docscheck / skillscheck 同为命令行形态）。
 * 输入：【命令行】atb --help（帮助文本在读取数据目录前打印，无需初始化看板）。
 * 预期：退出码 0；输出含 apidocs 组并列出全部 7 个子命令的用法行；
 *      对照组 docscheck / skillscheck 两组命令照常保留。
 *      （2026-12-08 修订：REQ-20261207-005 起 atb --help 只保留命令行，各组段题与独立锁说明随之删除，
 *       原 apidocs.lock / docscheck.lock / skillscheck.lock 检索断言退役，组的存在形式为「用法行」。）
 * 单号：BUG-20261207-007（EXPECT-01）。
 */
test('SC-APR-01 总帮助列出apidocs命令组', async function test_SC_APR_01_总帮助列出apidocs命令组() {
  i_resetHookWorld();
  const term = f_terminal();
  // 输入：atb --help
  const help = await term.run(['--help']);
  // 预期 1：帮助正常输出且包含 apidocs 组（组用法行是总帮助里该组的存在形式）
  assert.equal(help.code, 0, `--help 应成功退出：${help.err || help.out}`);
  assert.ok(help.out.includes('apidocs'), `总帮助应包含 apidocs 组（实际输出 ${help.out.split('\n').length} 行无 apidocs）`);
  // 预期 2：组内列出全部 7 个子命令的用法行
  for (const sub of f_API_SUBS) {
    assert.ok(help.out.includes(`atb apidocs ${sub}`), `总帮助应列出 atb apidocs ${sub} 的用法行`);
  }
  // 预期 3：对照组保持不变（docscheck / skillscheck 两组命令不因本次改动丢失）
  assert.ok(help.out.includes('atb docscheck start'), '对照组 docscheck 命令应照常保留');
  assert.ok(help.out.includes('atb skillscheck start'), '对照组 skillscheck 命令应照常保留');
});

/**
 * 场景：人工终端执行 atb apidocs 与未知子命令，用法文本列出全部 7 个子命令。
 * 输入：【命令行】atb apidocs（无子命令）、atb apidocs nope（不存在的子命令）。
 * 预期：无子命令时以退出码 1 打印「✗ 用法：」开头的完整用法文本，含全部 7 个子命令（含 draft-prompt）；
 *      未知子命令同样打印完整用法并以退出码 1 结束。
 * 单号：BUG-20261207-007（EXPECT-03 正常与异常流程）。
 */
test('SC-APR-02 apidocs用法列出全部子命令', async function test_SC_APR_02_apidocs用法列出全部子命令() {
  i_resetHookWorld();
  const term = f_terminal();
  // 输入：atb apidocs（无子命令）
  const usage = await term.run(['apidocs']);
  const text = `${usage.out}${usage.err}`;
  // 预期 1：仍是「✗ 用法：」开头的报错形态，退出码 1
  assert.equal(usage.code, 1, `无子命令的 apidocs 应以退出码 1 打印用法（实际 code=${usage.code}）`);
  assert.ok(text.startsWith('✗ 用法：'), `输出应以「✗ 用法：」开头（实际开头：${text.slice(0, 40)}）`);
  // 预期 2：用法文本列出全部 7 个子命令，包含现在漏掉的 draft-prompt
  for (const sub of f_API_SUBS) {
    assert.ok(text.includes(`atb apidocs ${sub}`), `apidocs 用法文本应列出 atb apidocs ${sub}`);
  }
  // 输入：atb apidocs nope（不存在的子命令）
  const bad = await term.run(['apidocs', 'nope']);
  const badText = `${bad.out}${bad.err}`;
  // 预期 3：未知子命令仍打印完整用法（含全部子命令）并以退出码 1 结束
  assert.equal(bad.code, 1, `未知子命令应以退出码 1 打印用法（实际 code=${bad.code}）`);
  assert.ok(badText.includes('atb apidocs start') && badText.includes('atb apidocs draft-prompt'), '未知子命令的报错应附完整用法文本');
});

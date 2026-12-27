// BUG-20261207-002 守卫把只读命令误判为写主仓源码：命令文本同时出现「像写文件的记号」（2>&1
// 这类重定向到文件描述符、node -e 内联执行）与源码路径时，写目标提不出来，守卫按「命令所在目录
// （主仓）」保守拦截——跑测试、列目录、只读内联脚本全被误拦。本文件按 hooks/hooks.json 声明的形态
// （node state-guard.mjs bash，stdin 喂宿主协议输入）驱动守卫完整判定：登记用例断言只读命令应放行
// （当前红灯，修复后转绿）；护栏用例断言真实写入照旧拦截（当前已绿，修复不得回退）。
// 世界与 REQ-20261129-003 的守卫用例同形：守卫副本必须落在真实磁盘才能被原生模块加载器加载，所以
// 把「看板目录就是插件根」的整个世界放在真盘临时目录；在途工作区条目按产品落盘形态播种（工作区
// 记录 + 新鲜认领锁），只作环境前置，不含被测判定。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { i_dependencyRoot } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 真盘临时世界（文件门面 mock 之前创建，父目录先取真实路径，避免 macOS 临时目录的 /var 软链）；
// 项目根既是看板目录也是插件根，会话目录（宿主工作目录）即主仓。
const f_WORLD = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'atb-guard-readonly-'));
const f_PROJECT = path.join(f_WORLD, 'board');
const f_ID_INFLIGHT = 'REQ-20261207-101'; // 播种的「带独立工作区的在途条目」
const f_WORKTREE = path.join(f_WORLD, 'board-worktrees', f_ID_INFLIGHT);
const f_SOURCE = 'scripts/web/app.js';
const f_SAMPLE_TEST = 'scripts/tests/lib/sample.test.mjs';
const f_ORIGINAL = '// original\n';
after(() => { fs.t_unmock(); fs.rmSync(f_WORLD, { recursive: true, force: true }); });

// 私有：把守卫副本所相对导入的仓库文件也复制进世界（逐层跟进，实现给守卫新增依赖时用例不用改）。
function f_copyRelativeImports(rel, pluginRoot = f_PROJECT) {
  const source = path.join(f_REPOSITORY, rel);
  for (const match of fs.readFileSync(source, 'utf8').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const target = path.relative(f_REPOSITORY, path.resolve(path.dirname(source), match[1]));
    const destination = path.join(pluginRoot, target);
    if (!fs.existsSync(destination)) {
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(path.join(f_REPOSITORY, target), destination);
      f_copyRelativeImports(target, pluginRoot);
    }
  }
}

// 私有：模拟宿主按 hooks.json 的声明调起世界里的守卫副本——Bash 工具命中 matcher，取其 process 型
// handler 的模式参数，stdin 喂宿主协议输入（会话目录在主仓）。返回 { blocked, code, reason }。
async function f_guard(command, cwd = f_PROJECT) {
  const hooks = JSON.parse(fs.readFileSync(new URL('../../../../hooks/hooks.json', import.meta.url), 'utf8')).hooks.PreToolUse;
  const entry = hooks.find((candidate) => new RegExp(`^(?:${candidate.matcher})$`).test('Bash'));
  const mode = entry.hooks[0].args[1];
  const guardProcess = child.spawn('node', [path.join(f_PROJECT, 'scripts/state-guard.mjs'), mode], {
    cwd,
    input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', cwd, tool_input: { command } }),
  });
  let reason = '';
  guardProcess.stderr.on('data', (chunk) => { reason += chunk; });
  const closed = await child.waitForClose(guardProcess);
  return { blocked: closed.code === 2, code: closed.code, reason: reason.trim() };
}

// 私有：逐例重建世界——世界在真盘、跨例保留，所以先清掉上一例留下的全部内容再重新装配。
// 前置基线：播种一个「带独立工作区的在途条目」（工作区记录 active + 认领锁新鲜）与受保护源码样本，
// 并用真实写入被拦验证前置确实生效（主仓影子判定处于在位状态）。
function f_world(t) {
  child.t_mock();
  fs.t_unmock();
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT, f_WORLD] });
  t_installNode();
  t_installOs();
  child.t_reset();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  for (const name of fs.readdirSync(f_WORLD)) fs.rmSync(path.join(f_WORLD, name), { recursive: true, force: true });
  for (const dir of ['agent-team-board/data/requirements', 'agent-team-board/data/bugs', 'agent-team-board/runtime/status', 'agent-team-board/runtime/.locks', 'agent-team-board/runtime/workspaces', 'scripts/tests/lib', 'scripts/web']) {
    fs.mkdirSync(path.join(f_PROJECT, dir), { recursive: true });
  }
  // 守卫副本来源可追踪：从仓库的 hooksDir 声明入口原样复制，插件根即世界里的项目根。
  fs.copyFileSync(path.join(f_REPOSITORY, 'scripts/state-guard.mjs'), path.join(f_PROJECT, 'scripts/state-guard.mjs'));
  f_copyRelativeImports('scripts/state-guard.mjs');
  // 世界根依赖链接指向依赖实际所在的那份 node_modules（主仓布局即仓库根；工作区布局命中存放根
  // 链接指向的主仓那份，i_dependencyRoot——写死仓库根在工作区布局悬空，BUG-20261222-007）。
  fs.symlinkSync(i_dependencyRoot(), path.join(f_WORLD, 'node_modules'), 'dir');
  fs.writeFileSync(path.join(f_PROJECT, f_SOURCE), f_ORIGINAL);
  fs.writeFileSync(path.join(f_PROJECT, f_SAMPLE_TEST), "import assert from 'node:assert/strict';\nassert.equal(1, 1);\n");
  fs.mkdirSync(f_WORKTREE, { recursive: true });
  fs.writeFileSync(path.join(f_PROJECT, 'agent-team-board/runtime/workspaces', `${f_ID_INFLIGHT}.json`), JSON.stringify({
    version: 1, itemId: f_ID_INFLIGHT, path: f_WORKTREE, branch: `atb/${f_ID_INFLIGHT}`, state: 'active', targetBranch: 'dev',
  }));
  fs.writeFileSync(path.join(f_PROJECT, 'agent-team-board/runtime/.locks', `${f_ID_INFLIGHT}.lock`), JSON.stringify({ owner: 'w2', at: new Date().toISOString() }));
}

// 私有：前置基线断言——真实写入主仓源码被在途工作区条目拦下（退出码 2、提示列在途条目），
// 证明「有带独立工作区的在途条目」这一前置在每例世界装配后确实在位。
async function f_assertInFlightBaseline(label) {
  const baseline = await f_guard(`echo stray > ${f_SOURCE}`);
  assert.equal(baseline.code, 2, `${label}：前置基线——真实写入主仓源码应被在途工作区条目拦截：${baseline.reason}`);
  assert.ok(baseline.reason.includes(f_ID_INFLIGHT), `${label}：拦截提示应列出在途条目 ${f_ID_INFLIGHT}：${baseline.reason}`);
}

/**
 * 场景：SC-01 会话目录在主仓时，带 2>&1 的只读测试命令（相对源码路径）应放行。
 * 输入：在途工作区条目在位；宿主按 Bash 工具执行 `node --test scripts/tests/lib/sample.test.mjs 2>&1 | tail -20`。
 * 预期：守卫放行（退出码 0）——`2>&1` 只把 stderr 并入 stdout，不落任何盘。
 * 单号：BUG-20261207-002。
 */
test('SC-01 带 2>&1 的只读测试命令在主仓会话下放行', async function testFdRedirectRelativeTestRunAllowed(t) {
  f_world(t);
  await f_assertInFlightBaseline('SC-01');
  const verdict = await f_guard(`node --test ${f_SAMPLE_TEST} 2>&1 | tail -20`);
  assert.equal(verdict.code, 0, `带 2>&1 的只读测试命令不应被拦（实际提示：${verdict.reason}）`);
});

/**
 * 场景：SC-02 cd 进工作区后带 2>&1 的只读测试命令应放行（登记现象的第一条命令形态）。
 * 输入：在途工作区条目在位；执行 `cd <工作区> && node --test scripts/tests/lib/sample.test.mjs 2>&1 | tail -20`。
 * 预期：守卫放行（退出码 0）——命令已经在工作区里执行，更不该按主仓拦截。
 * 单号：BUG-20261207-002。
 */
test('SC-02 cd 进工作区后带 2>&1 的只读测试命令放行', async function testFdRedirectCdWorktreeTestRunAllowed(t) {
  f_world(t);
  await f_assertInFlightBaseline('SC-02');
  const verdict = await f_guard(`cd ${f_WORKTREE} && node --test ${f_SAMPLE_TEST} 2>&1 | tail -20`);
  assert.equal(verdict.code, 0, `cd 进工作区的 2>&1 只读命令不应被拦（实际提示：${verdict.reason}）`);
});

/**
 * 场景：SC-03 经 npm --prefix 在工作区跑测试并带 2>&1 应放行（登记现象的第三条命令形态）。
 * 输入：在途工作区条目在位；执行 `npm --prefix <工作区> test -- scripts/tests/lib/sample.test.mjs 2>&1 | tail -30`。
 * 预期：守卫放行（退出码 0）。
 * 单号：BUG-20261207-002。
 */
test('SC-03 npm --prefix 工作区跑测试带 2>&1 放行', async function testFdRedirectNpmPrefixTestRunAllowed(t) {
  f_world(t);
  await f_assertInFlightBaseline('SC-03');
  const verdict = await f_guard(`npm --prefix ${f_WORKTREE} test -- ${f_SAMPLE_TEST} 2>&1 | tail -30`);
  assert.equal(verdict.code, 0, `npm --prefix 的 2>&1 只读命令不应被拦（实际提示：${verdict.reason}）`);
});

/**
 * 场景：SC-04 绝对路径列看板运行目录并带 2>&1 应放行（登记现象的 ls 形态）。
 * 输入：在途工作区条目在位；执行 `ls <主仓根>/agent-team-board/runtime/workspaces 2>&1 | head -5`。
 * 预期：守卫放行（退出码 0）。
 * 单号：BUG-20261207-002。
 */
test('SC-04 绝对路径列运行目录带 2>&1 放行', async function testFdRedirectAbsoluteRuntimeLsAllowed(t) {
  f_world(t);
  await f_assertInFlightBaseline('SC-04');
  const verdict = await f_guard(`ls ${path.join(f_PROJECT, 'agent-team-board/runtime/workspaces')} 2>&1 | head -5`);
  assert.equal(verdict.code, 0, `ls 的 2>&1 只读命令不应被拦（实际提示：${verdict.reason}）`);
});

/**
 * 场景：SC-05 同时出现 2>&1 与 1>&2 两个文件描述符重定向的只读命令应放行。
 * 输入：在途工作区条目在位；执行 `node --test scripts/tests/lib/sample.test.mjs 2>&1 1>&2 | head -20`。
 * 预期：守卫放行（退出码 0）——两个重定向都落在文件描述符上，不产生文件写入。
 * 单号：BUG-20261207-002。
 */
test('SC-05 2>&1 与 1>&2 并存的只读测试命令放行', async function testFdRedirectDualFdVariantAllowed(t) {
  f_world(t);
  await f_assertInFlightBaseline('SC-05');
  const verdict = await f_guard(`node --test ${f_SAMPLE_TEST} 2>&1 1>&2 | head -20`);
  assert.equal(verdict.code, 0, `文件描述符之间的重定向不应被拦（实际提示：${verdict.reason}）`);
});

/**
 * 场景：SC-06 只读内联脚本（node -e 仅 readFileSync 与输出）带源码路径应放行。
 * 输入：在途工作区条目在位；执行 `node -e 'console.log(require("fs").readFileSync("scripts/package.json","utf8").length)'`。
 * 预期：守卫放行（退出码 0）——内联代码无任何写调用，命令也没有其他写动作。
 * 单号：BUG-20261207-002。
 */
test('SC-06 只读内联脚本带源码路径放行', async function testReadOnlyInlineEvalAllowed(t) {
  f_world(t);
  await f_assertInFlightBaseline('SC-06');
  const verdict = await f_guard(`node -e 'console.log(require("fs").readFileSync("scripts/package.json","utf8").length)'`);
  assert.equal(verdict.code, 0, `只读 node -e 不应被拦（实际提示：${verdict.reason}）`);
});

// ---------- 以下为护栏（既有保护行为不得被本单修复改变，不登记为条目用例） ----------

/**
 * 场景：护栏——重定向到真实文件（含 2> 文件）仍按写文件拦截，且工作区在途条目在位时提示主仓不可写。
 * 输入：`>` / `>>` / `2>` 的目标都在主仓源码范围内；对照：`2>` 到 /tmp（源码外）应放行。
 * 预期：指向源码的三条以退出码 2 拦截、主仓文件不变；指向 /tmp 的放行。
 * 单号：BUG-20261207-002（EXPECT-03 护栏）。
 */
test('护栏：重定向到真实文件仍拦截，源码外目标不受影响', async function testGuardrailRealFileRedirectStillBlocked(t) {
  f_world(t);
  await f_assertInFlightBaseline('护栏-文件重定向');
  for (const command of [
    `echo stray > ${f_SOURCE}`,
    `echo more >> ${f_SOURCE}`,
    `node --test ${f_SAMPLE_TEST} > scripts/web/out.log`,
    `node --test ${f_SAMPLE_TEST} 2> scripts/web/err.log`,
  ]) {
    const verdict = await f_guard(command);
    assert.equal(verdict.code, 2, `重定向写主仓源码应拦截：${command}（实际提示：${verdict.reason}）`);
    assert.ok(verdict.reason.includes('主仓源码不可写'), `拦截提示应保持主仓口径：${command}（实际提示：${verdict.reason}）`);
  }
  assert.equal(fs.readFileSync(path.join(f_PROJECT, f_SOURCE), 'utf8'), f_ORIGINAL, '被拦截的写入不得改动主仓文件');
  const outside = await f_guard(`node --test ${f_SAMPLE_TEST} 2> ${path.join(f_WORLD, 'outside.log')}`);
  assert.equal(outside.code, 0, `重定向到源码之外的文件应放行（实际提示：${outside.reason}）`);
});

/**
 * 场景：护栏——sed -i、tee、rm、cp、perl -pi 等经典写命令指向主仓源码仍拦截。
 * 输入：在途工作区条目在位；逐条执行五类写命令，目标为主仓源码文件。
 * 预期：全部以退出码 2 拦截；主仓文件内容不变。
 * 单号：BUG-20261207-002（EXPECT-03 护栏）。
 */
test('护栏：sed -i、tee、rm、cp、perl -pi 写主仓源码仍拦截', async function testGuardrailClassicWriteCommandsStillBlocked(t) {
  f_world(t);
  await f_assertInFlightBaseline('护栏-经典写命令');
  for (const command of [
    `sed -i '' 's/original/tampered/' ${f_SOURCE}`,
    `echo stray | tee ${f_SOURCE}`,
    `rm ${f_SOURCE}`,
    `cp ${path.join(f_WORKTREE, f_SOURCE)} ${f_SOURCE}`,
    `perl -pi -e 's/original/tampered/' ${f_SOURCE}`,
  ]) {
    const verdict = await f_guard(command);
    assert.equal(verdict.code, 2, `写主仓源码的命令应拦截：${command}（实际提示：${verdict.reason}）`);
  }
  assert.equal(fs.readFileSync(path.join(f_PROJECT, f_SOURCE), 'utf8'), f_ORIGINAL, '被拦截的改写不得改动主仓文件');
});

/**
 * 场景：护栏——内联代码含写文件调用（writeFileSync / rmSync）且目标无法静态确定时仍保守拦截。
 * 输入：在途工作区条目在位；执行两条带写调用的 node -e。
 * 预期：全部以退出码 2 拦截——修复只放行能确认只读的内联代码，不放宽带写调用的内联代码。
 * 单号：BUG-20261207-002（EXPECT-04 护栏）。
 */
test('护栏：内联代码含写文件调用仍保守拦截', async function testGuardrailWriteInlineEvalStillBlocked(t) {
  f_world(t);
  await f_assertInFlightBaseline('护栏-内联写调用');
  for (const command of [
    `node -e 'require("fs").writeFileSync("scripts/web/app.js","// tampered\\n")'`,
    `node -e 'require("fs").rmSync("scripts/web/app.js")'`,
  ]) {
    const verdict = await f_guard(command);
    assert.equal(verdict.code, 2, `内联代码带写文件调用应保守拦截：${command}（实际提示：${verdict.reason}）`);
  }
  assert.equal(fs.readFileSync(path.join(f_PROJECT, f_SOURCE), 'utf8'), f_ORIGINAL, '被拦截的写入不得改动主仓文件');
});

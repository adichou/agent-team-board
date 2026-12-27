// BUG-20261212-009 Git 提交拦截说明不应出现需求/Bug 单号：按 hooks/hooks.json 声明的形态驱动
// 守卫完整判定（node state-guard.mjs bash，stdin 喂宿主协议输入），Agent 执行流程外 git commit
// 被拦时的拦截说明全文不得出现完整单号，且仍说明四类合规提交通道与不受理形态。
// 世界与 REQ-20261129-003 的守卫用例同形：守卫副本必须落在真实磁盘才能被原生模块加载器加载，
// 所以把「看板目录就是插件根」的整个世界放在真盘临时目录。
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
const f_WORLD = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'atb-guard-commit-hint-'));
const f_PROJECT = path.join(f_WORLD, 'board');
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
// handler 的模式参数，stdin 喂宿主协议输入。返回 { blocked, code, reason }。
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

// 私有：逐例重建世界——世界在真盘、跨例保留，先清掉上一例内容再重新装配。
function f_world(t) {
  child.t_mock();
  fs.t_unmock();
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT, f_WORLD] });
  t_installNode();
  t_installOs();
  child.t_reset();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  for (const name of fs.readdirSync(f_WORLD)) fs.rmSync(path.join(f_WORLD, name), { recursive: true, force: true });
  for (const dir of ['agent-team-board/data/requirements', 'agent-team-board/data/bugs', 'agent-team-board/runtime/status', 'scripts']) {
    fs.mkdirSync(path.join(f_PROJECT, dir), { recursive: true });
  }
  fs.copyFileSync(path.join(f_REPOSITORY, 'scripts/state-guard.mjs'), path.join(f_PROJECT, 'scripts/state-guard.mjs'));
  f_copyRelativeImports('scripts/state-guard.mjs');
  // 世界根依赖链接指向依赖实际所在的那份 node_modules（i_dependencyRoot；写死仓库根在工作区布局
  // 悬空、守卫副本裸说明符解析失败 fail-open，BUG-20261222-007）。
  fs.symlinkSync(i_dependencyRoot(), path.join(f_WORLD, 'node_modules'), 'dir');
}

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

/**
 * 场景：Agent 在看板项目执行流程外 git commit 被守卫拦截，拦截说明全文不含条目编号且仍说明合规通道。
 * 输入：看板项目世界装配后，宿主按 Bash 工具执行 `git commit -m "流程外提交"`。
 * 预期：守卫拦截（退出码 2），说明含「合规提交通道」指引（自动提交 / 条目目录文档 / 根第一层发布
 *       文档 / 人工终端）与不受理形态；全文搜不到完整单号。
 * 单号：BUG-20261212-009
 */
test('SC-01 Git 提交拦截说明全文没有条目编号且通道指引完整', async function testCommitGuardHintHasNoItemIds(t) {
  f_world(t);
  // 输入：Agent 侧执行流程外 git commit
  const verdict = await f_guard('git commit -m "流程外提交"');

  // 预期 1：守卫真实拦截（前置基线）
  assert.equal(verdict.code, 2, `预期 1 前置：流程外 git commit 应被拦截（退出码 2），实际 ${verdict.code}：${verdict.reason}`);
  assert.ok(verdict.reason.includes('提交通道'), '预期 1 前置：拦截说明应含合规提交通道指引（指引含义基线）');

  // 预期 2：拦截说明全文没有条目编号（登记时的通道说明带 3 个规则单号，修复后应去编号仍可读）
  const hits = f_itemIdHits(verdict.reason);
  assert.deepEqual(hits, [], `Git 提交拦截说明不应出现条目编号，命中：\n${hits.join('\n')}`);
});

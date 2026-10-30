// REQ-20261007-001：冻结守卫先于认领锁及特性分支豁免；不代替宿主拦截自检。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { frozenWriteReason } from './testing-freeze.mjs';
import { isFrozenCommandAuthorized } from './testing-command.mjs';
// 进程环境面门面：cwd 缺省值默认透传真实 process.cwd()（生产行为不变），lite 世界走虚拟根
import { liteProcess } from 'litenvi-node/lite-process.mjs';

export function hookTestingWriteReason(hook, mode) {
  let root = path.resolve(hook.cwd || liteProcess.cwd());
  while (!fs.existsSync(path.join(root, 'agent-team-board'))) {
    const parent = path.dirname(root);
    if (parent === root) return null;
    root = parent;
  }
  const dir = path.join(root, 'agent-team-board/runtime/testing/frozen');
  if (!fs.existsSync(dir)) return null;
  const records = fs.readdirSync(dir).filter(name => name.endsWith('.json')).map(name => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')));
  if (!records.length) return null;
  const input = hook.tool_input || hook.input || {};
  let targets = null;
  if (mode === 'file' && (input.file_path || input.path)) {
    const target = input.file_path || input.path;
    targets = [target];
  } else if (mode === 'patch' || mode === 'file') {
    const patch = input.patch || input.input || input.command || '';
    targets = [...patch.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)].map(match => match[1]);
    targets.push(...[...patch.matchAll(/^\*\*\* Move to: (.+)$/gm)].map(match => match[1]));
  } else if (mode === 'bash') {
    const command = input.command || input.cmd || '';
    if (records.every(record => isFrozenCommandAuthorized(root, record, command, hook.cwd || liteProcess.cwd()))) return null;
    // Git 的输出重定向/外部差异程序和 rg 的预处理器会产生副作用，不能按命令名放行。
    const text = command.trim();
    const safeSyntax = !/[;&|<>`\n\r$\\]/.test(text);
    const fileRead = /^(?:rg|cat|head|tail|ls|pwd)\b/.test(text) && !/--pre/.test(text);
    const gitRead = /^git status(?: --(?:short|branch|porcelain))*$/.test(text) ||
      /^git (?:diff|show|log) --no-ext-diff --no-textconv(?: --(?:stat|name-only|name-status|oneline))*$/.test(text);
    if (safeSyntax && (fileRead || gitRead)) return null;
  }
  for (const record of records) {
    const reason = frozenWriteReason(root, record, targets);
    if (reason) return reason;
  }
  return null;
}

// REQ-20261007-001：冻结系统只放行已经绑定内容的完整执行命令，不解释动态 Shell。
import { assertFrozenBaseline } from './testing-freeze.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import crypto from 'node:crypto';

export function isFrozenCommandAuthorized(projectRoot, record, command, cwd = projectRoot) {
  if (!record.authorizedCommands) return false;
  if (!Array.isArray(record.authorizedCommands)) throw new Error('冻结执行命令清单损坏');
  // 即使账本出现不安全命令也拒绝；不能把拼接、重定向、变量或二次求值变成执行能力。
  if (typeof command !== 'string' || /[;&|<>`\n\r$\\]/.test(command)) return false;
  const executor = record.authorizedCommands.find(entry => entry.command === command);
  if (!executor) return false;
  if (!Array.isArray(executor.files) || !executor.files.length) throw new Error('冻结执行器缺少内容绑定');
  for (const file of executor.files) {
    if (!Object.hasOwn(record.files, file)) throw new Error(`执行器及依赖未纳入冻结：${file}`);
  }
  const invocation = command.match(/^(\/[^\s"']*\/node)\s+(?:"([^"\n]+)"|'([^'\n]+)'|([^\s"']+))(?:\s+.*)?$/);
  if (!invocation) return false;
  const script = path.resolve(cwd, invocation[2] || invocation[3] || invocation[4]);
  if (!fs.existsSync(script)) return false;
  const entry = path.relative(record.projectRoot, fs.realpathSync(script));
  if (!executor.files.includes(entry)) return false;
  if (!record.toolFiles || !Object.hasOwn(record.toolFiles, invocation[1])) return false;
  for (const [file, hash] of Object.entries(record.toolFiles)) {
    if (!path.isAbsolute(file)) throw new Error(`冻结工具路径必须是绝对路径：${file}`);
    if (!fs.existsSync(file)) throw new Error(`冻结工具缺失：${file}`);
    const actual = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    if (actual !== hash) throw new Error(`冻结工具内容已经变化：${file}`);
  }
  assertFrozenBaseline(projectRoot, record);
  return true;
}

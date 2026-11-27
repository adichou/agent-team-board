import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

// 内部：权限错误优先，且只处理同一行报告的索引锁已存在。
export function i_isIndexLockConflict(text) {
  return !/permission denied/i.test(text) && /index\.lock['"]?:[ \t]*file exists/i.test(text);
}

function f_lockPath(root) {
  if (!root || process.env.GIT_DIR || process.env.GIT_INDEX_FILE) return null;
  const gitDir = path.resolve(root, '.git');
  return fs.lstatSync(gitDir).isDirectory() ? path.join(gitDir, 'index.lock') : null;
}

function f_gitProcessActive(root) {
  const windows = process.platform === 'win32';
  const [command, args] = windows
    ? ['tasklist', ['/FI', 'IMAGENAME eq git.exe', '/FO', 'CSV', '/NH']]
    : ['ps', ['-axo', 'pid=,args=']];
  const result = liteChildProcess.spawnSync(command, args, { cwd: root, encoding: 'utf8', timeout: 3000 });
  if (result.error || result.status !== 0) return null;
  const output = String(result.stdout || '').trim();
  if (windows) {
    if (/^"git\.exe",/im.test(output)) return true;
    return /^INFO: No tasks are running which match the specified criteria\.?$/i.test(output) ? false : null;
  }
  const lines = output.split(/\r?\n/);
  if (!lines.every((line) => /^\s*\d+\s+\S/.test(line))) return null;
  // 任何 Git 进程都可能正在写入，宁可保留锁等待重试。
  return /(?:^|[\s/])git(?:-[\w.-]+)?(?:\s|$)/im.test(output);
}

// 内部：展示时只读探测，任何不可判定的现场均按瞬时冲突处理。
export function i_probeIndexLock(root) {
  try {
    const lock = f_lockPath(root);
    if (lock && fs.lstatSync(lock).isFile()) {
      const holderActive = f_gitProcessActive(root);
      return { lockExists: true, holderActive, probeError: holderActive === null };
    }
  } catch (error) {
    if (error.code !== 'ENOENT') return { lockExists: false, holderActive: null, probeError: true };
  }
  return { lockExists: false, holderActive: null, probeError: false };
}

// 内部：仅在已授权补交失败后调用，处置前重新探测，并核对锁文件仍是同一个。
export function i_clearStaleIndexLock(root, error) {
  if (!i_isIndexLockConflict(error)) return null;
  try {
    const lock = f_lockPath(root);
    if (!lock) return null;
    const reported = /['"]([^'"\r\n]+index\.lock)['"]:[ \t]*file exists/i.exec(error)?.[1];
    if (!reported || path.resolve(root, reported) !== lock) return null;
    const before = fs.lstatSync(lock);
    if (!before.isFile() || f_gitProcessActive(root) !== false) return null;
    const after = fs.lstatSync(lock);
    if (!after.isFile() || !['dev', 'ino', 'birthtimeMs', 'mtimeMs', 'ctimeMs', 'size'].every((key) => before[key] === after[key])) return null;
    fs.unlinkSync(lock);
    return '清理残留锁 .git/index.lock（核实无活动 git 进程持锁）后重试补交';
  } catch {
    return null;
  }
}

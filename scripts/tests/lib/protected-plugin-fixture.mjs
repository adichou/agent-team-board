import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// 源码保护用例明确运行在 dev 工作区，避免调用者的特性分支免锁规则改变测试前提。
// 复制实际生产脚本；保留原断言，不修改调用者的分支、锁或运行数据。
export function createProtectedPluginFixture(sourceRoot) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-protected-plugin-')));
  process.once('exit', () => fs.rmSync(root, { recursive: true, force: true }));
  for (const name of ['scripts', 'commands', 'skills', 'hooks', '.codex-plugin', '.zcode-plugin', 'package.json', '.gitignore']) {
    const source = path.join(sourceRoot, name);
    if (fs.existsSync(source)) fs.cpSync(source, path.join(root, name), { recursive: true });
  }
  for (const name of fs.readdirSync(sourceRoot).filter((name) => name.endsWith('.md'))) {
    fs.copyFileSync(path.join(sourceRoot, name), path.join(root, name));
  }
  const deps = path.join(sourceRoot, 'node_modules');
  const data = path.join(sourceRoot, 'agent-team-board', 'data');
  if (fs.existsSync(data)) fs.cpSync(data, path.join(root, 'agent-team-board', 'data'), { recursive: true });
  if (fs.existsSync(deps)) fs.symlinkSync(deps, path.join(root, 'node_modules'), 'dir');
  const result = spawnSync('git', ['init', '-q', '-b', 'dev'], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`无法创建保护分支测试工作区：${result.stderr}`);
  return root;
}

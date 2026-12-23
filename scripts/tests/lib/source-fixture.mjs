// 隔离的可安装源码根：真实命令入口与测试样例树分处两处，互不干扰。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_createMockAgent } from './mock-agent.mjs';

const f_REPO = fileURLToPath(new URL('../../../', import.meta.url));
// 文件私有：依赖目录取当前仓库实际解析到的位置（BUG-20261222-019）。主仓布局是源码根内的
// node_modules；条目独立工作区布局工作区根没有 node_modules，依赖由上层存放根的同名目录提供，
// 硬编码源码根路径会让真实 node 子进程沿悬空链接解析报 ERR_MODULE_NOT_FOUND。
// litenvi-node 的 exports 不含 package.json，改从夹具实际导入的 lite-fs.mjs 入口逐级向上找
// 所属 node_modules 边界，两种布局下都落在真实可解析的依赖目录；找不到时退回源码根内的
// node_modules（依赖以真实目录安装在源码根下的常规布局仍可用）。
function f_findDepsDir(resolvedEntry) {
  let dir = path.dirname(resolvedEntry);
  while (dir !== path.dirname(dir)) {
    if (path.basename(dir) === 'node_modules') return dir;
    dir = path.dirname(dir);
  }
  return path.join(f_REPO, 'node_modules');
}
const f_DEPS_DIR = f_findDepsDir(fileURLToPath(import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 内部：建一个独立源码根——Node 从真实临时目录加载真实 CLI，文件门面和内存 Git 只看到同路径的内存卷样例。
export function i_openSourceFixture(t, projectRoot) {
  const launcher = fs.readFileSync(path.join(f_REPO, 'bin', 'atb'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(f_REPO, 'package.json'), 'utf8'));
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-source-fixture-')));
  t.after(() => { fs.rmSync(root, { recursive: true, force: true }); });
  const scripts = path.join(root, 'scripts');
  fs.mkdirSync(scripts);
  fs.copyFileSync(path.join(f_REPO, 'scripts', 'atb.mjs'), path.join(scripts, 'atb.mjs'));
  fs.symlinkSync(path.join(f_REPO, 'scripts', 'lib'), path.join(scripts, 'lib'));
  fs.symlinkSync(f_DEPS_DIR, path.join(root, 'node_modules'));

  fs.t_mock({ exclude: [f_REPO] });
  liteProcess.t_mock({ cwd: projectRoot });
  childProcess.t_mock();
  fs.mkdirSync(projectRoot, { recursive: true });
  return {
    root,
    agent: i_createMockAgent({ projectRoot, cliSource: root }),
    installFiles: {
      'bin/atb': launcher,
      'package.json': JSON.stringify({ name: manifest.name, version: manifest.version, bin: manifest.bin }),
    },
  };
}

// 测试环境通过标准目录安装获得声明的 atb 命令。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';

const f_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const f_PREFIX = '/mock/atb-test-install';
const f_LITENVI_DIR = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))); // <依赖根>/litenvi-node/scripts

// 内部：依赖实际所在的那份 node_modules。litenvi-node 落在哪份 node_modules，本仓声明的依赖就在
// 哪份：主仓布局是源码根内那一份；条目工作区布局（REQ-20261125-005 SPEC-01，BUG-20261212-011 起
// 链接建在工作区存放根）解析沿父目录逐级向上命中存放根链接，落到主仓那份。钩子夹具的依赖符号链
// 与 fs 模拟的依赖排除都以这份为准（BUG-20261221-012）。
export function i_dependencyRoot() {
  return path.resolve(f_LITENVI_DIR, '..', '..');
}

// 内部：工作区布局下 fs 模拟须额外排除的依赖路径。npm 依赖检查沿源码根逐级向上找依赖，工作区
// 布局的依赖在存放根链接里；该链接路径不在既有排除清单内时会被内存卷遮住，已装依赖被误判缺失
// （BUG-20261221-012）。主仓布局依赖本就在被排除的源码根内，返回空数组。
export function i_dependencyExcludeRoots(source = f_ROOT) {
  if (i_dependencyRoot() === path.join(path.resolve(source), 'node_modules')) return [];
  return [path.resolve(path.resolve(source), '..', 'node_modules')];
}

// 内部：测试世界「源码根 + litenvi 根（+ 调用方自有路径 extra）」的标准 fs mock 排除清单，内部
// 展开 i_dependencyExcludeRoots()。自建排除清单的测试文件统一换用本助手装配世界：依赖所在的
// node_modules（条目工作区布局为存放根链接）由本助手推导，调用方不再各自维护存放根路径常量
// （BUG-20261222-008，承接 BUG-20261221-012 的共享装配口径）。主仓布局展开结果与既有
// 「源码根 + litenvi 根」清单等价；透传只多出依赖检查实际遍历的那份 node_modules 子树，
// 依赖之外的真实盘内容与看板业务数据仍隔离在内存卷，不放宽内存隔离边界。
export function i_sourceExcludeRoots(extra = [], source = f_ROOT) {
  return [path.resolve(source), f_LITENVI_DIR, ...i_dependencyExcludeRoots(source), ...extra];
}

// 内部：让本次内存卷获得 atb，并为调用方保留现有环境变量。
export function i_installedAtbEnv(env = {}, source = f_ROOT) {
  const bin = path.join(f_PREFIX, 'bin');
  // 使用内置 npm，避免命令执行用例注入的 npm 替身影响环境装配。
  if (!fs.existsSync(path.join(bin, 'atb'))) {
    const result = childProcess.spawnSync('/usr/local/bin/npm', ['install', '-g', source, '--prefix', f_PREFIX], { cwd: source, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr || result.error?.message || '测试环境安装 atb 失败');
  }
  return { ...env, PATH: env.PATH ? bin + path.delimiter + env.PATH : bin };
}

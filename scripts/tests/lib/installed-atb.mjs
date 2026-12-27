// 测试环境通过标准目录安装获得声明的 atb 命令。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';

const f_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const f_PREFIX = '/mock/atb-test-install';
const f_LITENVI_DIR = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))); // <依赖根>/litenvi-node/scripts

// 内部：依赖实际所在的那份 node_modules。litenvi-node 落在哪份 node_modules，本仓声明的依赖就在
// 哪份：自源码根（f_ROOT）沿父目录逐级向上找装有本仓声明依赖的那份（检查 <目录>/node_modules/
// litenvi-node 存在，existsSync 跟随符号链接）——主仓布局命中源码根内那一份；条目工作区布局
//（REQ-20261125-005 SPEC-01，BUG-20261212-011 起链接建在工作区存放根）命中存放根链接那份
//（BUG-20261221-012 既有约定保持）。不走 import.meta.resolve 解析结果推导：litenvi-node 以
// package.json「//」登记的本地链接工作流安装时，解析对符号链接取真实路径，「向上推两级」会落到
// 依赖包检出目录的上级——不是任何 node_modules，守卫夹具的依赖符号链随之悬空，守卫副本的裸导入
//（espree）解析失败、钩子按放行处理，拦截类用例整体失真（BUG-20261224-005）。推导与文件卷 mock
// 状态无关：首个候选就在源码根内，任何测试世界的排除清单都含源码根（共享助手 i_sourceExcludeRoots
// 或显式 f_REPOSITORY），源码根子树读真实盘，首步即得到真实答案；逐级向上未命中时兜底返回源码根
// 内那份（依赖未安装的布局里本仓测试本就无法启动，兜底只让报错路径可预期）。
export function i_dependencyRoot() {
  let directory = f_ROOT;
  for (;;) {
    const candidate = path.join(directory, 'node_modules');
    if (fs.existsSync(path.join(candidate, 'litenvi-node'))) return candidate;
    const parent = path.dirname(directory);
    if (parent === directory) return path.join(f_ROOT, 'node_modules');
    directory = parent;
  }
}

// 内部：工作区布局下 fs 模拟须额外排除的依赖路径。npm 依赖检查沿源码根逐级向上找依赖（与
// i_dependencyRoot 同一套逐级向上口径），工作区布局的依赖在存放根链接里；该链接路径不在既有
// 排除清单内时会被内存卷遮住，已装依赖被误判缺失（BUG-20261221-012）。主仓布局依赖本就在被
// 排除的源码根内，返回空数组。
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

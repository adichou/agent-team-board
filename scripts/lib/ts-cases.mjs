// REQ-20261216-009 起 TypeScript 关联用例的运行装配（与 swift-cases.mjs 同构：本模块管运行器
// 推导与路径判定，源码解析与用例枚举在 case-source.mjs）。
// code-ref-js 引用块登记的 .ts 用例运行命令形态（SPEC-02）：
//   `node --import tsx --test --test-name-pattern <精确匹配表达式> <文件路径>`，执行目录为项目根。
// 运行器推导顺序（SPEC-04 / SPEC-06）：
//   ① 任务设置 testing.tsTestCommand 显式声明（字符串，如 `node --import tsx --test`）——按空白
//     拆分为命令与实参（不经 shell、不支持引号包裹含空格路径），优先于清单推断；
//   ② 项目清单（package.json dependencies / devDependencies）声明 tsx 时按默认推断形态
//     `node --import tsx --test`；
//   ③ 都不可用时按「无法运行」处理：返回 available:false 与点名 tsx 的原因，由调用方按各自
//     口径明确报错（单条运行拒绝执行、合回验证失败、确认复验据实记录），不代项目安装依赖。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// 私有：显式声明的 TypeScript 测试命令拆分（命令 + 实参数组）：按连续空白切分，
// 不经 shell；声明为空 / 全空白返回 null（跟随清单推断）。
function f_tsTestCommandParts(declared) {
  const parts = String(declared ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  return { command: parts[0], args: parts.slice(1) };
}

// 私有：项目清单是否声明 tsx（dependencies 或 devDependencies 任一即可）：
// package.json 缺失或损坏按未声明处理，不在装配层放大故障。
function f_manifestDeclaresTsx(root) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const deps = { ...manifest.dependencies, ...manifest.devDependencies };
    return Object.hasOwn(deps, 'tsx');
  } catch {
    return false;
  }
}

// 内部：包内协作——.ts 文件是否位于测试目录（登记检查判定 TypeScript 测试文件用）：
// 项目约定测试目录 scripts/tests/，或任务设置 testing.testDirs 声明的目录（SPEC-01 的发现范围；
// testing.testDirs 继续只决定发现范围、不改变运行器选择，见 SPEC-07）。
export function i_isTsTestFilePath(relPath, testDirs = []) {
  const norm = String(relPath ?? '').replace(/\\/g, '/');
  if (!/\.ts$/i.test(norm)) return false;
  if (norm.startsWith('scripts/tests/')) return true;
  return (Array.isArray(testDirs) ? testDirs : []).some((dir) => {
    const prefix = `${String(dir ?? '').trim().replace(/\\/g, '/').replace(/\/+$/, '')}/`;
    return prefix !== '/' && norm.startsWith(prefix);
  });
}

// 内部：包内协作——TypeScript 用例运行器装配（SPEC-02 / SPEC-04 / SPEC-06 的唯一事实源，
// 单条运行、合回验证与确认复验共用同一推导，保证一致运行器）。返回
// { available: true, command, args }（args 为声明或默认形态的加载器实参，调用方在其后追加
// --test 与过滤参数）或 { available: false, error }（原因点名 tsx 与两条声明路径）。
export function i_tsTestRunnerOf(root, { tsTestCommand = '' } = {}) {
  const declared = f_tsTestCommandParts(tsTestCommand);
  if (declared) return { available: true, ...declared };
  if (f_manifestDeclaresTsx(root)) return { available: true, command: 'node', args: ['--import', 'tsx', '--test'] };
  return {
    available: false,
    error: '缺少 tsx 加载器，无法运行 TypeScript 用例：项目清单（package.json dependencies / devDependencies）未声明 tsx，任务设置「测试运行器」也未声明 TypeScript 测试命令。请先在项目清单声明 tsx，或在任务设置声明 TypeScript 测试命令（如 node --import tsx --test）',
  };
}

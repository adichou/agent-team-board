// REQ-20261216-004 依赖库本地调试模式 —— 清单识别与开关动作的唯一核心（服务路由
// GET /api/dep-debug/list、POST /api/dep-debug/toggle 与 atb deps 命令组共用本模块）。
// 机制口径（README 规格）：
// - js/ts（Node 栈）：打开在项目根执行 npm install --no-save <开发目录>（清单与锁文件逐字节
//   不变，node_modules/<库名> 换成本地链接——链接态被依赖一致性预检豁免，BUG-20261215-004）；
//   关闭执行无参数 npm install（仓库根 package.json「//」登记的恢复口径）；关闭后回读校验，
//   链接仍在时定向恢复并复核，仍在不落盘（BUG-20261217-020）。
// - SwiftPM 栈：打开执行 swift package edit <库名> --path <开发目录>，关闭执行
//   swift package end-edit <库名>；Package.swift 逐字节不变。
// - xcode 工程（仅 .xcodeproj/.xcworkspace 而无任何清单）本单不支持：stacks 空、xcodeOnly true。
// - 开关落盘走任务设置 depDebug.deps.<库名>（与设置页同一存储、同一动作通道）；识别结果每次
//   现算、不落盘。机制命令失败或前置不满足（库不在清单、父目录未配置、无开发目录）时动作以
//   失败说明拒绝（含库名），开关保持原状、不产生半截状态。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_AtbError } from './core-base.mjs';
import { i_loadTaskSettings, i_saveTaskSettings } from './task-settings.mjs';

// 私有：把设置里的父目录配置归一为绝对路径（空串 = 未配置；相对路径按项目根解析）。
function f_resolveParentDir(projectRoot, raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  return path.isAbsolute(value) ? path.resolve(value) : path.resolve(projectRoot, value);
}

// 私有：开发目录识别——<父目录>/<库名> 存在且其下有对应栈的清单文件才算（父目录未配置一律
// 未识别）；识别返回完整路径，否则 null。
function f_findDevDir(parentDir, name, manifestFile) {
  if (!parentDir) return null;
  const dir = path.join(parentDir, name);
  try {
    if (fs.existsSync(path.join(dir, manifestFile))) return dir;
  } catch {
    return null; // 目录不可读：按未识别处理，不在识别层放大故障
  }
  return null;
}

// 私有：解析 SwiftPM 清单的 .package(url: ...) 声明——剔除注释后扫描，库名取仓库地址末段并
// 去掉 .git 后缀（按 SwiftPM 识别规则小写归一）；path 本地路径声明已是本地目录，不在此列。
function f_swiftUrlPackageNames(source) {
  const manifest = source.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g, (match, literal) => literal ?? ' ');
  const names = [];
  const seen = new Set();
  const re = /\.package\s*\(\s*url\s*:\s*"([^"]+)"/g;
  let match;
  while ((match = re.exec(manifest)) !== null) {
    const last = match[1].split('/').filter(Boolean).pop() || '';
    const name = last.replace(/\.git$/i, '').toLowerCase();
    if (name && !seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }
  return names;
}

// 私有：Node 栈逐库识别——dependencies 与 devDependencies 两组包名按声明顺序
//（dependencies 先于 devDependencies），file: / link: 本地路径写法不是三方库，排除；
// 两组同名包只列一次（npm 语义单条目）。
function f_nodeDeps(projectRoot, parentDir, debugOf) {
  let manifest = null;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
  } catch {
    return []; // 清单损坏：按空清单处理，不在识别层放大故障
  }
  const deps = [];
  const seen = new Set();
  for (const group of [manifest && manifest.dependencies, manifest && manifest.devDependencies]) {
    if (!group || typeof group !== 'object' || Array.isArray(group)) continue;
    for (const [name, spec] of Object.entries(group)) {
      if (seen.has(name)) continue;
      seen.add(name);
      if (typeof spec === 'string' && /^(file|link):/.test(spec)) continue;
      deps.push({ name, stack: 'node', devDir: f_findDevDir(parentDir, name, 'package.json'), debug: debugOf(name) });
    }
  }
  return deps;
}

// 私有：node_modules/<库名> 当前是否为符号链接（本地调试链接的形态；不存在或不可读按非链接，
// 不在识别层放大故障）。
function f_isLinkedPackage(projectRoot, name) {
  try {
    return fs.lstatSync(path.join(projectRoot, 'node_modules', name)).isSymbolicLink();
  } catch {
    return false;
  }
}

// 内部：依赖清单识别视图（GET /api/dep-debug/list 与 atb deps list --json 的同构数据源）——
// { stacks, xcodeOnly, deps }；deps 元素 { name, stack, devDir, debug }（devDir 为绝对路径或
// null）。debug 是「实际是否在调试中」：任务设置 depDebug.deps 记为打开，或（Node 栈）
// node_modules/<库名> 是本地链接，二者任一成立即为 true。链接由看板之外的方式装入、或关闭动作
// 没有真正解除链接时，设置会与真实状态脱节；按真实状态显示，界面才不会出现「显示已关闭、链接
// 却还在、没有入口可再关」的死局（BUG-20261217-020）。
export function i_depDebugView(projectRoot, dataDir) {
  const depDebug = i_loadTaskSettings(dataDir).depDebug;
  const isDebugOf = (name) => depDebug.deps[name] === true || f_isLinkedPackage(projectRoot, name);
  const parentDir = f_resolveParentDir(projectRoot, depDebug.parentDir);
  const hasPkg = fs.existsSync(path.join(projectRoot, 'package.json'));
  const hasSwift = fs.existsSync(path.join(projectRoot, 'Package.swift'));
  let xcodeOnly = false;
  if (!hasPkg && !hasSwift) {
    try {
      xcodeOnly = fs.readdirSync(projectRoot).some((name) => /\.(xcodeproj|xcworkspace)$/.test(name));
    } catch {
      xcodeOnly = false; // 项目根不可读：按无工程处理
    }
  }
  const stacks = [];
  if (hasPkg) stacks.push('node');
  if (hasSwift) stacks.push('swiftpm');
  const deps = [
    ...(hasPkg ? f_nodeDeps(projectRoot, parentDir, isDebugOf) : []),
    ...(hasSwift
      ? (() => {
        let names = [];
        try {
          names = f_swiftUrlPackageNames(fs.readFileSync(path.join(projectRoot, 'Package.swift'), 'utf8'));
        } catch {
          names = []; // 清单不可读：按空清单处理
        }
        // SwiftPM 栈只认任务设置：swift package edit 不产生 node_modules 链接，链接判定不适用
        return names.map((name) => ({ name, stack: 'swiftpm', devDir: f_findDevDir(parentDir, name, 'Package.swift'), debug: depDebug.deps[name] === true }));
      })()
      : []),
  ];
  return { stacks, xcodeOnly, deps };
}

// 私有：机制命令封装——Node 栈 npm install（--no-save + 开发目录 / 无参数恢复）、SwiftPM 栈
// swift package edit / end-edit；非 0 退出统一抛带库名与「失败」的说明（含工具 stderr 尾部）。
// extraArgv 给出时取代该栈缺省的参数（Node 栈关闭的定向恢复 npm update <库名> 走这里）。
function f_runMechanismCommand(projectRoot, dep, on, extraArgv = null) {
  const argv = extraArgv ?? (dep.stack === 'node'
    ? (on ? ['install', '--no-save', dep.devDir] : ['install'])
    : (on ? ['package', 'edit', dep.name, '--path', dep.devDir] : ['package', 'end-edit', dep.name]));
  const tool = dep.stack === 'node' ? 'npm' : 'swift';
  const r = liteChildProcess.spawnSync(tool, argv, { cwd: projectRoot, encoding: 'utf8' });
  if (r.status !== 0) {
    const detail = String(r.stderr || r.stdout || '').trim().slice(-300);
    throw new i_AtbError(`${dep.name} ${on ? '打开' : '关闭'}调试模式失败：${tool} ${argv.join(' ')} 执行失败（退出码 ${r.status}）${detail ? `：${detail}` : ''}`);
  }
  return argv;
}

// 内部：打开 / 关闭某库的调试模式（设置页开关与 atb deps debug 共用同一通道）——前置校验
// （库在清单中、已识别到开发目录）→ 执行机制命令 → 开关落盘。任一步失败抛 i_AtbError
//（含库名与原因），开关保持原状；机制命令成功后才落盘，不产生半截状态。重复开关幂等
//（重跑机制命令，最终落盘状态与请求一致）。
// BUG-20261217-020：Node 栈关闭后回读校验 node_modules/<库名>——无参数 npm install 不保证
// 解除链接（链接以 file: 写法装入、锁文件留有 link 条目且本地版本号与清单声明相同时，npm 认为
// 现有包已满足要求，裸安装原样保留链接）。链接仍在时按清单声明定向恢复一次（npm update <库名>，
// 不改 package.json）；仍在则判关闭失败，不落盘、不提示「已关闭」。
export function i_setDepDebug(projectRoot, dataDir, name, on) {
  const dep = i_depDebugView(projectRoot, dataDir).deps.find((d) => d.name === name);
  if (!dep) {
    throw new i_AtbError(`${name} 不在项目依赖清单中，无法${on ? '打开' : '关闭'}调试模式：请先在设置「依赖库调试」配置三方库父目录并刷新清单`);
  }
  if (!dep.devDir) {
    throw new i_AtbError(`${name} 未识别到开发目录，${on ? '打开' : '关闭'}调试模式失败：请确认三方库父目录下存在同名目录且其内有${dep.stack === 'node' ? 'package.json' : 'Package.swift'}`);
  }
  f_runMechanismCommand(projectRoot, dep, on);
  if (!on && dep.stack === 'node' && f_isLinkedPackage(projectRoot, name)) {
    f_runMechanismCommand(projectRoot, dep, on, ['update', name]);
    if (f_isLinkedPackage(projectRoot, name)) {
      throw new i_AtbError(`${name} 关闭调试模式失败：npm install 与 npm update ${name} 执行后 node_modules/${name} 仍是本地链接。请在项目根手动恢复：npm install ${name}@<package.json 里声明的版本>`);
    }
  }
  i_saveTaskSettings(dataDir, { depDebug: { deps: { [name]: on } } });
  return { ...dep, debug: on };
}

// REQ-20261216-004 依赖库本地调试模式 —— 清单识别与开关动作的唯一核心（服务路由
// GET /api/dep-debug/list、POST /api/dep-debug/apply、POST /api/dep-debug/toggle 与 atb deps
// 命令组共用本模块）。
// 机制口径（README 规格）：
// - js/ts（Node 栈）：所有「要调试的库」用同一条命令打开——npm install --no-save <开发目录 1>
//   <开发目录 2> …（清单与锁文件逐字节不变，node_modules/<库名> 换成本地链接——链接态被依赖
//   一致性预检豁免，BUG-20261215-004）。必须同一条命令：npm 每条 install 都会重整 node_modules，
//   没带上的库会被换回 npm 版本（BUG-20261217-022）。要关闭的库不带即可，自然恢复。
// - 一个库都不调试时执行无参数 npm install（仓库根 package.json「//」登记的恢复口径）；关闭后
//   回读校验，链接仍在时定向恢复并复核，仍在不落盘（BUG-20261217-020）。打开后同样回读校验，
//   有库不是链接则整批不落盘并点名。
// - SwiftPM 栈：打开执行 swift package edit <库名> --path <开发目录>，关闭执行
//   swift package end-edit <库名>；Package.swift 逐字节不变。
// - xcode 工程（仅 .xcodeproj/.xcworkspace 而无任何清单）本单不支持：stacks 空、xcodeOnly true。
// - 开关落盘走任务设置 depDebug.deps.<库名>（与设置页同一存储、同一动作通道），保存记录是最近
//   一次动作的意图，只供查证、不驱动显示与应用（BUG-20261217-027）：Node 栈的显示与应用都以
//   node_modules 磁盘形态为准；识别结果每次现算、不落盘。机制命令失败或前置不满足（库不在清单、
//   父目录未配置、无开发目录）时动作以失败说明拒绝（含库名），开关保持原状、不产生半截状态。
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
// null）。debug 是「实际是否在调试中」，按栈取信源：Node 栈只看磁盘——node_modules/<库名>
// 是符号链接才是 true，任务设置 depDebug.deps 里保存的值不参与显示（BUG-20261217-027：链接由
// 看板之外的方式装入或换回——无参数 npm install、git 切分支改写 node_modules——时，下一次拉
// 清单立即如实反映，不出现「显示打开、实际跑的是 npm 版本」的脱节）；SwiftPM 栈只认任务设置
//（swift package edit 不产生 node_modules 链接，链接判定不适用）。
export function i_depDebugView(projectRoot, dataDir, { relativeBase } = {}) {
  const depDebug = i_loadTaskSettings(dataDir).depDebug;
  // Node 栈的 debug 只认磁盘（每次拉清单现算，检测不缓存）
  const isDebugOf = (name) => f_isLinkedPackage(projectRoot, name);
  // 父目录的相对路径按「项目根」解析（relativeBase，缺省即入参根）：安装目标可以是条目工作区
  // 这类工作目录，但开发目录在哪里始终相对项目根（BUG-20261222-016 工作区对齐复用本识别）。
  const parentDir = f_resolveParentDir(relativeBase || projectRoot, depDebug.parentDir);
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
// label 是说明里点名的对象（单库是库名，多库是顿号连接的库名清单）。
function f_runToolCommand(projectRoot, tool, argv, label, on) {
  const r = liteChildProcess.spawnSync(tool, argv, { cwd: projectRoot, encoding: 'utf8' });
  if (r.status !== 0) {
    const detail = String(r.stderr || r.stdout || '').trim().slice(-300);
    throw new i_AtbError(`${label} ${on ? '打开' : '关闭'}调试模式失败：${tool} ${argv.join(' ')} 执行失败（退出码 ${r.status}）${detail ? `：${detail}` : ''}`);
  }
  return argv;
}

// 内部：按「打算调试哪些库」统一应用调试模式（设置页「保存」、atb deps debug 与开关接口共用同一
// 通道）。desired 是 { 库名: true/false }；没提到的库按栈取默认——Node 跟随磁盘（node_modules
// 里是链接就保持、不是就不动），SwiftPM 沿用任务设置里已保存的开关（BUG-20261217-027：残留的
// 保存记录不再作为 Node 栈「想打开」的依据，只保存父目录这类不表态的操作不会擅自执行链接命令）。
// 为什么要「统一应用」：npm 每执行一条 install 都会按 package.json 与锁文件重整 node_modules，
// 没出现在本条 --no-save 参数里的库都会被换回 npm 版本。逐库各执行一条命令，后一条必然冲掉前一条
// 的链接（BUG-20261217-022）。所以 Node 栈只用一条命令：
// - 有要打开的库：npm install --no-save <开发目录 1> <开发目录 2> …（全部带上，关掉的库自然恢复）；
// - 一个都不打开、但磁盘上还有链接的：无参数 npm install；关掉的库链接还在时按 BUG-20261217-020 用
//   npm update <库名> 定向恢复并复核。
// 执行完回读校验：要打开的库必须都是本地链接，否则整批不落盘并点名（给手动命令）。SwiftPM 栈的
// swift package edit / end-edit 逐库执行，不涉及 node_modules，不受上述影响。
// 返回 { on: [库名], off: [库名] }（本次落实为打开 / 关闭的库）。校验失败抛 i_AtbError（含库名与
// 原因），开关保持原状；机制命令成功且回读通过后才落盘，不产生半截状态。
// options（均可省，BUG-20261222-016 工作区对齐复用本通道时传入）：
// - relativeBase：父目录相对路径的解析基准，缺省为入参根（工作区对齐传项目根，开发目录识别
//   与项目根同口径）；
// - targetLabel：手动恢复 / 手动执行指引里点名的安装目标（缺省「项目根」；工作区对齐点名工作区）。
export function i_applyDepDebug(projectRoot, dataDir, desired = {}, { relativeBase, targetLabel = '项目根' } = {}) {
  const view = i_depDebugView(projectRoot, dataDir, { relativeBase });
  const saved = i_loadTaskSettings(dataDir).depDebug.deps;
  const byName = new Map(view.deps.map((d) => [d.name, d]));
  for (const [name, on] of Object.entries(desired)) {
    if (typeof on !== 'boolean') throw new i_AtbError(`${name} 的调试开关必须是布尔值（true=打开，false=关闭）`);
    const dep = byName.get(name);
    if (!dep) {
      throw new i_AtbError(`${name} 不在项目依赖清单中，无法${on ? '打开' : '关闭'}调试模式：请先在设置「依赖库调试」配置三方库父目录并刷新清单`);
    }
    if (on && !dep.devDir) {
      throw new i_AtbError(`${name} 未识别到开发目录，打开调试模式失败：请确认三方库父目录下存在同名目录且其内有${dep.stack === 'node' ? 'package.json' : 'Package.swift'}`);
    }
  }
  // 每个库的目标状态：请求给了就用请求的；没提到的库按栈取默认——Node 跟随磁盘链接状态（是
  // 链接就保持，不是就不动），SwiftPM 沿用已保存的开关（BUG-20261217-027）
  const wanted = (dep) => {
    if (Object.hasOwn(desired, dep.name)) return desired[dep.name];
    return dep.stack === 'node' ? f_isLinkedPackage(projectRoot, dep.name) : saved[dep.name] === true;
  };
  const nodeDeps = view.deps.filter((d) => d.stack === 'node');
  const onNode = nodeDeps.filter((d) => wanted(d) && d.devDir);
  // 要关闭的 Node 库 = 不再想要、且 node_modules 里确实是链接（磁盘为准，BUG-20261217-027：
  // 残留的「打开」记录不再触发无参数 npm install；链接由看板之外的方式装入时保存记录可能仍是
  // 关闭，磁盘那一半条件照常覆盖——BUG-20261217-020）
  const offNode = nodeDeps.filter((d) => !wanted(d) && f_isLinkedPackage(projectRoot, d.name));
  const swiftDeps = view.deps.filter((d) => d.stack === 'swiftpm');
  const onSwift = swiftDeps.filter((d) => wanted(d) && d.devDir);
  const offSwift = swiftDeps.filter((d) => !wanted(d) && saved[d.name] === true);

  if (onNode.length) {
    f_runToolCommand(projectRoot, 'npm', ['install', '--no-save', ...onNode.map((d) => d.devDir)], onNode.map((d) => d.name).join('、'), true);
  } else if (offNode.length) {
    f_runToolCommand(projectRoot, 'npm', ['install'], offNode.map((d) => d.name).join('、'), false);
  }
  for (const dep of onSwift) f_runToolCommand(projectRoot, 'swift', ['package', 'edit', dep.name, '--path', dep.devDir], dep.name, true);
  for (const dep of offSwift) f_runToolCommand(projectRoot, 'swift', ['package', 'end-edit', dep.name], dep.name, false);

  // 回读校验一：要关闭的 Node 库不得残留链接（无参数 install 解不开 file: 写法装入的链接）
  for (const dep of offNode) {
    if (f_isLinkedPackage(projectRoot, dep.name)) f_runToolCommand(projectRoot, 'npm', ['update', dep.name], dep.name, false);
    if (f_isLinkedPackage(projectRoot, dep.name)) {
      throw new i_AtbError(`${dep.name} 关闭调试模式失败：npm install 与 npm update ${dep.name} 执行后 node_modules/${dep.name} 仍是本地链接。请在${targetLabel}手动恢复：npm install ${dep.name}@<package.json 里声明的版本>`);
    }
  }
  // 回读校验二：要打开的 Node 库必须都是本地链接，否则整批不落盘
  const notLinked = onNode.filter((d) => !f_isLinkedPackage(projectRoot, d.name));
  if (notLinked.length) {
    const names = notLinked.map((d) => d.name).join('、');
    throw new i_AtbError(`${names} 打开调试模式失败：npm 执行成功后 node_modules 下仍不是本地链接。请在${targetLabel}手动执行：npm install --no-save ${notLinked.map((d) => d.devDir).join(' ')}`);
  }

  const patch = {};
  for (const dep of [...onNode, ...onSwift]) patch[dep.name] = true;
  for (const dep of [...offNode, ...offSwift]) patch[dep.name] = false;
  if (Object.keys(patch).length) i_saveTaskSettings(dataDir, { depDebug: { deps: patch } });
  return { on: [...onNode, ...onSwift].map((d) => d.name), off: [...offNode, ...offSwift].map((d) => d.name) };
}

// 内部：打开 / 关闭某一个库（开关接口与 atb deps debug 的入口）——落成「只对这一个库表态」的统一
// 应用：同一条命令里会带上其余已打开的库，不会冲掉它们的链接（见 i_applyDepDebug）。applied 标记
// 本次是否真的为该库执行了机制命令（本次落实名单 on / off 含它）：磁盘已是要的状态时为 false——
// 关闭面对「磁盘上没有链接」的库是零命令直接成功（BUG-20261217-027），调用方据实组装成功文案。
export function i_setDepDebug(projectRoot, dataDir, name, on) {
  const result = i_applyDepDebug(projectRoot, dataDir, { [name]: on });
  const dep = i_depDebugView(projectRoot, dataDir).deps.find((d) => d.name === name);
  return { ...dep, debug: on, applied: result.on.includes(name) || result.off.includes(name) };
}

// 私有：node_modules/<库名> 是否为「可解析的本地链接」——是符号链接、且能穿过链接读到其内
// 清单文件才算；残链（链接在、目标没了）statSync 抛 ENOENT 按不可解析。比 f_isLinkedPackage
// 的链接形态检查严一步，供工作区对齐完成后的逐库回读（BUG-20261222-016）。
function f_isResolvableLinkedPackage(targetRoot, name) {
  try {
    return fs.lstatSync(path.join(targetRoot, 'node_modules', name)).isSymbolicLink()
      && fs.statSync(path.join(targetRoot, 'node_modules', name, 'package.json')).isFile();
  } catch {
    return false;
  }
}

// 内部：把「项目根处于本地调试中 ∩ 工作区清单声明」的库对齐进条目工作区（BUG-20261222-016）。
// 背景：工作区自己的 node_modules 实体目录会遮蔽认领时建在存放根的共享链接，项目根的调试链接
// 在工作区内不再可见。两个触发点共用本入口：认领 / 续认 / 复工复用已有工作区时的自动对齐
// （scripts/lib/worktree.mjs），与手动命令 atb deps sync <条目ID>（装完依赖后的补救入口）。
// - 对齐对象取信源与设置页同源：项目根 node_modules 磁盘链接形态为准（BUG-20261217-027），
//   且须能识别到开发目录（任务设置 depDebug.parentDir，相对路径按项目根解析）；工作区清单
//   未声明的库不装（不引入清单之外的链接）。
// - 安装走 i_applyDepDebug 统一应用通道（与项目根同一机制）：单条 npm install --no-save 带全部
//   开发目录（逐库多条会互相冲掉，BUG-20261217-022）、清单与锁文件逐字节不变、机制命令失败或
//   回读不过即失败，不产生半截状态（EXPECT-02 / EXPECT-03）。
// - 工作区没有自己的 node_modules 实体目录（不存在或仍是链接）时零命令跳过：解析沿存放根共享
//   链接已命中项目根，能直接看到调试链接；在工作区跑安装反而会造出遮蔽共享链接的实体目录
//  （EXPECT-04）。
// 返回 { action:'align', on:[库名] } 或 { action:'skip', reason:'no-node-modules'|'empty', detail? }
//（skip 供调用方决定说明文案：手动命令附一句无需对齐，认领时刻一律静默）；失败抛 i_AtbError
//（点名库 + 手动指引）。只对 Node 栈生效：SwiftPM 的 swift package edit 不产生工作区遮蔽问题
//（UC-02，不在本单）。
export function i_alignWorktreeDepDebug({ projectRoot, worktreePath, dataDir }) {
  const rootPath = path.resolve(projectRoot);
  const wtPath = path.resolve(worktreePath);
  let ownModules = false;
  try {
    ownModules = fs.lstatSync(path.join(wtPath, 'node_modules')).isDirectory();
  } catch {
    ownModules = false; // 不存在或不可读：按没有自己的 node_modules 处理（零命令跳过）
  }
  if (!ownModules) return { action: 'skip', reason: 'no-node-modules' };
  const debugged = new Map(i_depDebugView(rootPath, dataDir).deps
    .filter((d) => d.stack === 'node' && d.debug && d.devDir)
    .map((d) => [d.name, d.devDir]));
  if (!debugged.size) return { action: 'skip', reason: 'empty', detail: '项目根没有处于本地调试中的库（或三方库父目录未配置）' };
  const declared = new Set(i_depDebugView(wtPath, dataDir, { relativeBase: rootPath }).deps
    .filter((d) => d.stack === 'node').map((d) => d.name));
  const names = [...debugged.keys()].filter((n) => declared.has(n));
  if (!names.length) return { action: 'skip', reason: 'empty', detail: '工作区依赖清单与项目根调试中的库没有交集' };
  i_applyDepDebug(wtPath, dataDir, Object.fromEntries(names.map((n) => [n, true])), { relativeBase: rootPath, targetLabel: `工作区 ${wtPath}` });
  // 机制回读（链接形态）之上再按工作区口径回读一次：链接必须能解析到开发目录（残链按失败点名）
  const broken = names.filter((n) => !f_isResolvableLinkedPackage(wtPath, n));
  if (broken.length) {
    throw new i_AtbError(`${broken.join('、')} 对齐工作区失败：npm 执行成功后工作区 node_modules 下不是可解析的本地链接。`
      + `请在工作区 ${wtPath} 手动执行：npm install --no-save ${broken.map((n) => debugged.get(n)).join(' ')}`);
  }
  return { action: 'align', on: names };
}

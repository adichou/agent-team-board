// BUG-20261211-003 项目深链解析收敛：?project= 的唯一判定与注册表基础读写。
// 此前服务端有四份各判各的项目解析（server.mjs 宽口径 f_resolveProject 与 testing-routes /
// case-routes / demo-embed-routes 三份严口径副本），对同一个已移出项目一处放行一处拒绝——
// 宽口径「过期深链按现状展示」（REQ-20260910-005）放行返回数据，严口径报「项目未注册」，
// 页面呈现「能看不能操作」的半可用状态。本模块把判定合并为一份实现，两种调用口径只差
// 「注册表外目录」这一步的既有约定，已移出项目的拒绝完全一致（本单修复点）：
//   共同结论：注册表 removed 清单中的项目一律统一拒绝（400，projectRemoved: true，文案含
//   「移出」与「重新导入」），拒绝发生在任何登记之前——读取被拒不写注册表。
//   宽口径（registerUnknown=true，看板数据接口沿用）：绝对路径 → 目录存在 → 模式闸门 →
//     removed 统一拒绝 → 清单外目录按既有口径隐式登记后放行（登记机制被 BUG-20261209-003
//     等既有下发流程用例锁定，保留）；removed 从「跳过登记数据仍可读」升级为「直接拒绝」。
//   严口径（缺省，三个路由模块沿用）：绝对路径 → 模式闸门 → removed 统一拒绝 → projects
//     清单放行 → 清单外维持「项目未注册」拒绝（REQ-20261107-003 既有用例口径）→ 目录存在
//     兜底（在册项目目录消失时的明确报错）。
//   注册表装载（严口径）缺失或损坏报「项目注册表不可读」（同上既有用例锁定该文案）。
// 无 ?project= 的默认项目解析不在此收敛：宽口径沿用 server.mjs 既有 defaultProjectRoot（含
// 空表播种回播闸门），三个路由模块保持「缺少 project 参数」的既有入参约定（前端调用恒显式携带）。
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { i_AtbError } from './core.mjs';
// 模式判定与 server.mjs 同源（ATB_MODE 有效值优先，缺失按本模块入口路径自判，失败兜底 default）
import { i_isValidMode, i_launchModeOf, i_MODE_ENV } from './launch-mode.mjs';

// 私有：注册表路径逐请求解析（与生产 REGISTRY_PATH 同源；测试假主目录下落到同一份文件）。
// ATB_REGISTRY 取值三级：请求期进程环境优先（lite 世界进程内装配的看板经宿主环境逐请求
// 切换注册表——req-ui-demo-embed-routes 用例口径）；回退 server.mjs 装配期注入的环境值
//（i_setProjectRegistryPath——lite 世界 spawn 出的看板只在入口模块静态导入阶段合并 spawn
// env，请求期 handler 跑在宿主上下文读不到该值；BUG-20261211-002 复工合并回归修复：显式
// ATB_REGISTRY 起的看板请求期两级都空时误落默认主目录路径，空表播种 cwd 污染下发列表。
// 按入口注入而非本模块加载期固化：安装形态经软链共享本模块，模块级常量会被首个守护固化、
// 串到后续守护）；两级都空再落默认主目录。生产进程 env 恒定，三级与旧行为完全一致。
let f_registryPathFromEntry = null;

// 内部：server.mjs 装配注入注册表路径（入口模块加载期从 spawn env 固化，每个服务实例一份）。
export function i_setProjectRegistryPath(p) {
  f_registryPathFromEntry = typeof p === 'string' && p ? p : null;
}

function f_projectRegistryPath() {
  return process.env.ATB_REGISTRY || f_registryPathFromEntry || path.join(os.homedir(), '.agent-team-board', 'projects.json');
}

// 内部：注册表装载（宽容口径）——缺失或损坏按空注册表处理（首启自愈，读取失败不拖垮整板）
export function i_loadProjectRegistry() {
  let j = null;
  try {
    j = JSON.parse(fs.readFileSync(f_projectRegistryPath(), 'utf8'));
  } catch {
    j = null;
  }
  if (j && Array.isArray(j.projects)) return j;
  return { version: 1, projects: [] };
}

// 内部：注册表落盘（与既有格式一致：两空格缩进 + 尾换行）
export function i_saveProjectRegistry(reg) {
  fs.mkdirSync(path.dirname(f_projectRegistryPath()), { recursive: true });
  fs.writeFileSync(f_projectRegistryPath(), JSON.stringify(reg, null, 2) + '\n');
}

// 内部：removed 记录——用户显式移出的真实路径（移出仅改注册表，目录与条目数据保留）
export function i_removedProjects(reg) {
  return Array.isArray(reg.removed) ? reg.removed : [];
}

// 内部：登记——projects 去重追加；explicit（导入/初始化语义）同时清除 removed 标记（重新导入）。
// 被移出项目经显式入口重新导入即恢复：removed 不再记录、projects 恢复包含。
// 深链隐式登记（宽口径，非 explicit）不清除 removed——已移出项目在登记前已被统一拒绝，
// 不会走到这里（removed 清除只属于显式导入 / 初始化的用户意图）。
export function i_registerProject(root, opts = {}) {
  const reg = i_loadProjectRegistry();
  const removed = new Set(i_removedProjects(reg));
  let changed = false;
  if (!reg.projects.includes(root)) {
    reg.projects.push(root);
    changed = true;
  }
  if (opts.explicit && removed.has(root)) {
    removed.delete(root);
    changed = true;
  }
  if (!changed) return;
  if (removed.size) reg.removed = [...removed];
  else delete reg.removed;
  i_saveProjectRegistry(reg);
}

// 私有：server.mjs 装配时注入的模式结论（与 server.mjs 的 SERVER_MODE 同一判定：ATB_MODE
// 有效值优先，缺失按其入口路径自判）。模式结论只在服务进程装配期确定一次，深链解析、
// 导入、初始化共享同一结论；未注入时走 f_fallbackMode 兜底。
let f_modeFromEntry = null;

// 内部：server.mjs 装配注入模式结论（REQ-20261206-002 同一口径）。此后本模块的模式闸门
// 与宽口径历史行为完全同源——四个调用点共用一份结论，不再各自按自身模块路径判定。
export function i_setProjectResolveMode(mode) {
  f_modeFromEntry = i_isValidMode(mode) ? mode : null;
}

// 私有：兜底模式判定——ATB_MODE 有效值优先，缺失按本模块入口路径自判，失败按默认模式。
function f_fallbackMode() {
  const passed = process.env[i_MODE_ENV];
  if (i_isValidMode(passed)) return passed;
  try {
    return i_launchModeOf(fileURLToPath(import.meta.url), process.env);
  } catch {
    return 'default'; // 判定失败按默认模式兜底（与 server.mjs 同口径）
  }
}

// 内部：目录是否为 agent-team-board 项目（只读项目根 package.json 的 name 字段判定）。
// package.json 缺失 / 不可读 / 解析失败一律按普通项目处理（既有口径）。BUG-20261211-002：
// 模式项目闸门与默认模式下发列表过滤共用本判定，避免两处口径漂移。
export function i_isAtbProjectRoot(root) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    return !!(pkg && pkg.name === 'agent-team-board');
  } catch {
    return false;
  }
}

// 私有：模式项目闸门（REQ-20261206-002 口径，server.mjs 与三个路由模块经本判定共用）——
// BUG-20261211-002 调整 beta 项目范围：beta 模式可查看和使用所有项目（普通项目与
// agent-team-board 一律放行，便于开发调试），原「beta 仅支持 agent-team-board 项目」的拒绝
// 取消；默认模式不收 agent-team-board 本体（普通项目不受影响，拒绝行为与文案不变）。
// 抛 i_AtbError → 统一 400；被拒请求不写注册表、不创建目录数据。
export function i_assertProjectAllowedByMode(abs, raw) {
  const isAtb = i_isAtbProjectRoot(abs);
  // 模式结论优先取 server.mjs 装配时注入的权威值（与宽口径历史行为完全同源）；未注入
  //（极端路径）再按环境变量 / 入口自判兜底。
  const mode = f_modeFromEntry ?? f_fallbackMode();
  if (mode !== 'beta' && isAtb) {
    throw new i_AtbError(`默认模式不支持导入 agent-team-board 项目：${raw || abs} 是 agent-team-board 本体，请在源码工作区以 node scripts/atb.mjs serve 启动 beta 看板开发本仓库`);
  }
}

// 私有：已移出项目统一拒绝错误——文案含「移出」「重新导入」两个关键词（验收口径），
// projectRemoved 标记随错误上抛，响应层据此附加标记字段、前端据此渲染提示卡。
function f_projectRemovedError(root) {
  const e = new i_AtbError(`项目已被移出项目列表：${root}，请到「管理项目」重新导入`);
  e.projectRemoved = true;
  return e;
}

// 私有：realpath 宽容解析——目标存在时归一到真实路径（注册表按 realpath 比对），
// 解析失败（竞态删除等）保留规范化路径，交由存在性检查统一报错。
function f_realPath(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return p;
  }
}

// 私有：注册表装载（深链判定用）——缺失或损坏明确报「项目注册表不可读」，不按空注册表
// 自愈（REQ-20261107-003 既有用例锁定该文案；读取失败不应伪装成「未注册」误导排查）。
function f_loadRegistryStrict() {
  try {
    return JSON.parse(fs.readFileSync(f_projectRegistryPath(), 'utf8'));
  } catch {
    throw new i_AtbError('项目注册表不可读');
  }
}

// 私有：目录存在性检查（判定收尾）——不可读或不是目录按「项目目录不存在」统一报错。
function f_assertDirectoryExists(root, raw) {
  let st = null;
  try {
    st = fs.statSync(root);
  } catch { st = null; }
  if (!st || !st.isDirectory()) {
    throw new i_AtbError(`项目目录不存在：${raw}`);
  }
}

// 内部：显式 ?project= 的唯一判定（四处调用共用）。返回 realpath 后的项目根；
// 拒绝一律抛 i_AtbError（统一 400）。
// removed 清单的统一拒绝（文案 / projectRemoved 标记）在两口径完全一致，且发生在任何登记
// 之前——读取被拒不写注册表，removed 不被深链回播。其余步骤保留各口径既有顺序：
// registerUnknown=true（宽口径，server.mjs 看板数据接口）：绝对路径 → 目录存在 → 模式闸门 →
//   removed 统一拒绝 → 清单外目录按既有口径隐式登记后放行（首次命中即登记；登记机制被
//   BUG-20261209-003 等既有下发流程用例锁定，保留）。
// 缺省（严口径，三个路由模块）：绝对路径 → 模式闸门 → removed 统一拒绝 → projects 清单放行 →
//   清单外维持「项目未注册」拒绝（REQ-20261107-003 既有用例口径：未注册路径含目录不存在的
//   路径，一律先落「未注册」）→ 目录存在兜底（在册项目目录消失时的明确报错，不按崩溃处理）。
export function i_resolveProjectDeepLink(raw, { registerUnknown = false } = {}) {
  if (typeof raw !== 'string' || !raw || !path.isAbsolute(raw)) {
    throw new i_AtbError(`project 必须是项目根的绝对路径，得到：${raw}`);
  }
  const root = f_realPath(path.resolve(raw));
  if (registerUnknown) {
    // 宽口径（既有顺序：存在性先行）：removed 统一拒绝（升级自「跳过登记数据仍可读」），其余隐式登记后放行
    f_assertDirectoryExists(root, raw);
    i_assertProjectAllowedByMode(root, raw);
    const removed = i_removedProjects(i_loadProjectRegistry());
    if (removed.includes(root)) throw f_projectRemovedError(root);
    i_registerProject(root);
    return root;
  }
  // 严口径：注册表判定先行（严格装载），在册放行、清单外「项目未注册」拒绝
  i_assertProjectAllowedByMode(root, raw);
  const reg = f_loadRegistryStrict();
  const projects = Array.isArray(reg.projects) ? reg.projects : [];
  if (i_removedProjects(reg).includes(root)) throw f_projectRemovedError(root);
  if (!projects.includes(root)) throw new i_AtbError(`项目未注册：${raw}`);
  f_assertDirectoryExists(root, raw);
  return root;
}

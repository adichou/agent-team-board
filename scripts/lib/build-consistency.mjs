// BUG-20261218-013 构建身份与调度执行一致性校验——server.mjs 与 batch.mjs 共用的叶子模块。
// 同一台机器可能并存多份 ATB 代码（全局安装版 / 源码检出版，版本号相同、行为不同），此前
// 调度执行入口（合回 / 全量测试 / 自动提交）不校验「执行代码与被操作项目是否同一份构建」，
// 旧构建可以静默执行合回验证与全量测试判定并写账本。本模块提供两件事：
//   · 构建身份：构建根（scripts/ 目录上级的绝对真实路径）+ git 提交 / 脏标记 + package.json
//     真实版本（读不到为 null）。CLI 与看板服务同源同口径——两者都以本模块所在文件的位置
//     推导自身构建，git 经 lite-child_process 门面（测试世界取不到时为 null，不阻断）。
//   · 调度执行一致性校验：所操作项目根本身是一份 ATB 构建（清单名 agent-team-board 且
//     scripts/atb.mjs 在位，与 project-resolve 的 i_isAtbProjectRoot 同口径再加入口存在性）
//     时，执行构建根必须与项目根同源；否则探测本机看板服务：先探执行环境 ATB_PORT 指向的端口
//     （是 1–65535 的合法端口整数时，与 serve 命令解析端口的优先级一致，ATB_PORT 高于模式缺省
//     值），再按 launch-mode 的模式缺省端口（i_modeDefaultPort，beta 在前、default 在后）探测，
//     端口不在本模块定义——改缺省端口只动 launch-mode。项目由其中某个服务承载（health.projects
//     含项目根）时，服务构建根（health.build.root）必须与执行构建根同源。不一致抛 i_AtbError
//     （命令非 0 退出 / 回执拒绝），文案点名两侧构建根与修正方式；探测不到服务或项目不在任何
//     服务列表里时放行——离线操作不受阻碍，`atb serve --port N` 显式端口的端口号只存在于那次
//     启动参数里、其他 CLI 执行探测不到，同样不受阻碍（EXPECT-03 降级口径与已知限制）。
// 本模块不导入 core / batch（避免依赖环）；i_AtbError 取自叶子模块 core-base。

import fs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { i_AtbError, i_projectRootOfBoard } from './core-base.mjs';
import { i_modeDefaultPort } from './launch-mode.mjs';

// 私有：执行环境 ATB_PORT 的端口值——是 1–65535 的合法端口整数时返回该值，未设置或取值不合法
// 返回 null（忽略、不报错）。优先级与 serve 命令解析端口一致（ATB_PORT 高于模式缺省值）；serve
// 还接受 --port 参数，那个端口号只存在于当次启动参数里、其他 CLI 执行看不到，不参与探测。
function f_envPortOf() {
  const n = Number(process.env.ATB_PORT);
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : null;
}

// 私有：本次探测的端口序列——执行环境 ATB_PORT（合法时最优先）+ launch-mode 的模式缺省端口
// （beta 在前、default 在后）。缺省端口只在 launch-mode 定义一处（i_modeDefaultPort），本模块
// 不保留端口字面量；每次调用现取——模块是进程级单例，同一进程串行处理多个执行时环境可能变化，
// 不能在模块加载期固定。探测按端口做，不判模式——服务自报的 build.root 才是同源比对依据。
function f_boardPorts() {
  const envPort = f_envPortOf();
  return [
    ...(envPort === null ? [] : [envPort]),
    i_modeDefaultPort('beta'),
    i_modeDefaultPort('default'),
  ];
}

// 服务健康探测超时：本地回环连接拒绝立即返回，超时只覆盖「端口被无关进程监听且不应答」，
// 保持短超时避免给放行路径增加可感知延迟（EXPECT-05）
const f_PROBE_TIMEOUT_MS = 1500;
// 构建身份的 git 读取超时：身份是只读元信息，取不到降级为 null，不允许长时间阻塞调度入口
const f_GIT_TIMEOUT_MS = 10_000;

// 模块级缓存：同一进程（一次 CLI 执行 / 一个服务进程）内构建身份恒定，首次计算后复用。
// 测试世界里的 lite-fs / lite-child_process mock 不改变结论——构建根按模块自身位置推导，
// 真实检出在黑名单外走真实盘；git 取不到时按 null 缓存，不影响路径比对。
let f_identityCache = null;

// 私有：归一路径用于同源比对——去尾部路径分隔符（目录展示习惯带尾斜杠，如 fileURLToPath
// 对目录 URL 的结果；比对该目录与不带斜杠写法必须等价）。
function f_normalizeRoot(p) {
  let s = String(p || '');
  while (s.length > 1 && (s.endsWith('/') || s.endsWith(path.sep))) s = s.slice(0, -1);
  return s;
}

function f_sameRoot(a, b) {
  if (!a || !b) return false;
  return f_normalizeRoot(a) === f_normalizeRoot(b);
}

// 私有：宽容 realpath——目标不存在（极端场景）时保留规范化路径，不阻断身份计算。
function f_realpath(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

// 私有：两目录是否同一 git 仓库的检出（git-common-dir 一致）。ATB 本身的开发形态就是多检出：
// 条目工作区是主仓的 git worktree（共享同一 .git），工作区构建在收口时把本单改动合回主仓 dev
// 是认领工作流的基础动作——同一仓库的检出共享同一份分支历史，工作区构建对主仓的操作就是把
// 工作区增量合回主仓，不属于「另一份代码操作别的项目」的事故场景。跨仓库（common dir 不同，
// 如全局安装版对源码检出版）不宽限，仍按构建不一致拒绝。取不到 git 结论（非仓库 / git 不可用）
// 返回 null，不参与宽限。
function f_gitCommonDirOf(root) {
  try {
    const r = liteChildProcess.spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', timeout: f_GIT_TIMEOUT_MS });
    if (r.status !== 0) return null;
    let dir = String(r.stdout || '').trim();
    if (!dir) return null;
    if (!path.isAbsolute(dir)) dir = path.resolve(root, dir);
    return f_normalizeRoot(f_realpath(dir));
  } catch {
    return null; // git 不可用：取不到共同目录结论，不参与宽限
  }
}

function f_sameGitRepo(a, b) {
  const da = f_gitCommonDirOf(a);
  const db = f_gitCommonDirOf(b);
  return Boolean(da && db) && da === db;
}

// 私有：构建根的 git 身份（提交号 + 脏标记）。目录不是 git 仓库（如 npm 全局安装产物）、
// git 不可用或超时都按 null 处理——身份只用于展示与比对参考，不因元信息缺失而失败。
function f_gitIdentityOf(buildRoot) {
  let commit = null;
  let dirty = null;
  try {
    const head = liteChildProcess.spawnSync('git', ['rev-parse', 'HEAD'], { cwd: buildRoot, encoding: 'utf8', timeout: f_GIT_TIMEOUT_MS });
    if (head.status === 0) commit = String(head.stdout || '').trim() || null;
  } catch {
    commit = null; // git 不可用：身份按「取不到」降级，不阻断校验
  }
  try {
    const st = liteChildProcess.spawnSync('git', ['status', '--porcelain'], { cwd: buildRoot, encoding: 'utf8', timeout: f_GIT_TIMEOUT_MS });
    if (st.status === 0) dirty = String(st.stdout || '').trim().length > 0;
  } catch {
    dirty = null; // 同上：取不到不阻断
  }
  return { commit, dirty };
}

// 私有：构建自身 package.json 的真实版本（替代 health 里写死的 0.1.1）。缺失 / 不可读 / 无
// version 字段按 null——下游展示「未知」，不做任何写死兜底。
function f_packageVersionOf(buildRoot) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(buildRoot, 'package.json'), 'utf8'));
    return typeof pkg.version === 'string' && pkg.version ? pkg.version : null;
  } catch {
    return null; // 清单缺失或损坏：版本按「取不到」降级
  }
}

// 内部：执行构建身份——按本模块所在位置推导（<构建根>/scripts/lib/ 本文件），构建根为
// scripts/ 目录上级的绝对真实路径。服务进程与 CLI 进程各自加载自身构建的本模块，结论即
// 「本次执行的构建」；惰性 + 缓存，全进程只算一次。
export function i_executingBuildIdentity() {
  if (f_identityCache) return f_identityCache;
  const scriptsLibDir = path.dirname(fileURLToPath(import.meta.url));
  const root = f_realpath(path.resolve(scriptsLibDir, '..', '..'));
  const { commit, dirty } = f_gitIdentityOf(root);
  f_identityCache = { root, commit, dirty, version: f_packageVersionOf(root) };
  return f_identityCache;
}

// 私有：构建身份的人类可读尾注——git 提交与脏标记「取到的才显示」（规格口径），取不到
// （非 git 目录、测试世界）时返回空串，不显示占位。
function f_identityNote(identity) {
  const parts = [];
  if (identity && identity.commit) parts.push(`git 提交 ${String(identity.commit).slice(0, 12)}`);
  if (identity && identity.dirty === true) parts.push('有未提交改动');
  if (identity && identity.dirty === false) parts.push('工作区干净');
  return parts.length ? `（${parts.join('，')}）` : '';
}

// 私有：项目根是否为一份 ATB 构建（EXPECT-02 触发前提）——清单名 agent-team-board 且
// scripts/atb.mjs 在位。清单判定与 project-resolve 的 i_isAtbProjectRoot 同一口径（那里
// 静态导入会经 core 拉进整条编排链，此处按同一口径独立实现，两侧字段与缺失处理一致）；
// 存在性用 statSync 而非 existsSync（litenvi 内存卷对符号链接路径的 existsSync 恒为 false）。
function f_isAtbBuildRoot(projectRoot) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
    if (!(pkg && pkg.name === 'agent-team-board')) return false;
  } catch {
    return false; // 清单缺失 / 不可读 / 解析失败按普通项目处理（与 i_isAtbProjectRoot 同口径）
  }
  try {
    return fs.statSync(path.join(projectRoot, 'scripts', 'atb.mjs')).isFile();
  } catch {
    return false;
  }
}

// 私有：探测缺省端口上的看板服务健康载荷。返回解析后的 JSON 对象；连接拒绝 / 超时 / 非 200 /
// 响应不是合法 JSON 对象一律按「无服务」返回 null（放行方向的降级口径）。
function f_probeBoardHealth(port) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    try {
      const req = liteHttp.request({ hostname: '127.0.0.1', port, path: '/api/health', method: 'GET', timeout: f_PROBE_TIMEOUT_MS }, (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          let json = null;
          try {
            const parsed = JSON.parse(data);
            json = parsed && typeof parsed === 'object' ? parsed : null;
          } catch {
            json = null; // 响应不是合法 JSON：按无服务处理
          }
          done(res.statusCode === 200 ? json : null);
        });
      });
      req.on('error', () => done(null)); // 连接拒绝等：端口上无可用看板服务
      req.on('timeout', () => {
        req.destroy();
        done(null); // 不应答：按无服务处理，不给放行路径挂起
      });
      req.end();
    } catch {
      done(null); // 请求构造失败（极端环境）：按无服务处理
    }
  });
}

// 私有：构建不一致的拒绝文案——点名两侧构建根（路径、git 提交与脏标记取到的才显示）并给
// 出修正方式（EXPECT-02 / EXPECT-03 验收口径）。执行构建根展示带目录尾斜杠，与目录路径的
// 常规展示一致。错误带 buildConsistency 标记：合回实现（worktree）的外层兜底 catch 据此把
// 构建不一致原样上抛（回执拒绝 / 命令非 0），不转成合回失败留痕。
function f_mismatchError({ action, servicePort = null, serviceRoot = null, projectRoot, execIdentity }) {
  const execShown = `${execIdentity.root}${path.sep}`;
  const servicePart = servicePort != null
    ? `承载项目的看板服务在端口 ${servicePort}，服务构建根 ${serviceRoot == null ? '未上报（该服务是缺少构建身份的旧版本）' : serviceRoot}`
    : `项目根 ${projectRoot} 是一份 ATB 构建（项目构建根 ${projectRoot}）`;
  const error = new i_AtbError(
    `构建不一致，已拒绝${action}：${servicePart}；本次执行的构建根 ${execShown}${f_identityNote(execIdentity)}。` +
    '合回与全量测试必须由与项目（或其承载服务）同一份构建执行：请在项目根用 node scripts/atb.mjs 执行同一命令，' +
    '或纠正 PATH 上 atb 指向的构建后再试。'.trim()
  );
  error.buildConsistency = true;
  return error;
}

// 进程内放行缓存：同一次 CLI 执行 / 服务进程里，对同一看板数据目录校验通过过一次即不再
// 重复探测——串行合回逐条处理 N 个条目时避免 2N 次端口探测（EXPECT-05 不增加可感知延迟）。
// 拒绝不缓存：修正构建（或重启同源服务）后同一进程内的下一次校验重新判定。
const f_consistencyOkCache = new Set();

// 内部：调度执行入口的构建一致性校验（EXPECT-02 / EXPECT-03）。四个入口（loop mergeback、
// run autocommit、串行上报即合回的回执、loop fulltest --rerun）在执行任何验证或 git 写操作
// 前调用；不一致抛带 buildConsistency 标记的 i_AtbError（命令非 0 退出 / 回执拒绝），受管
// 工作区、账本与 loop 相位不因拒绝而变化。同源或无法判定冲突时放行（行为与既有完全一致）。
export async function i_assertDispatchBuildConsistency(dataDir, { action = '调度执行' } = {}) {
  if (f_consistencyOkCache.has(dataDir)) return;
  const projectRoot = f_realpath(i_projectRootOfBoard(dataDir));
  const exec = i_executingBuildIdentity();
  // 第一优先：项目根本身是一份 ATB 构建——只允许同源构建操作本体（本体项目的账本与 git
  // 由项目自己的构建独占，跨构建写入正是事故里误判的来源）。同一 git 仓库的检出（如条目
  // 工作区构建收口合回主仓 dev）共享同一份分支历史，是 ATB 自身开发流程的基础动作，宽限放行。
  if (f_isAtbBuildRoot(projectRoot)) {
    if (!f_sameRoot(projectRoot, exec.root) && !f_sameGitRepo(projectRoot, exec.root)) {
      throw f_mismatchError({ action, projectRoot, execIdentity: exec });
    }
    f_consistencyOkCache.add(dataDir);
    return;
  }
  // 普通受管项目：按 f_boardPorts 的端口序列探测（ATB_PORT 合法时最优先，其次 beta、default
  // 的模式缺省端口）。项目由其中某个服务承载（projects 含项目根）时，服务构建根必须与执行
  // 构建根同源；探测不到服务或项目不在任何服务列表里 → 放行。
  for (const port of f_boardPorts()) {
    const health = await f_probeBoardHealth(port);
    if (!health) continue;
    const projects = Array.isArray(health.projects) ? health.projects : [];
    if (!projects.some((p) => f_sameRoot(p, projectRoot))) continue;
    const serviceRoot = health.build && typeof health.build.root === 'string' ? health.build.root : null;
    if (!f_sameRoot(serviceRoot, exec.root)) {
      throw f_mismatchError({ action, servicePort: port, serviceRoot, projectRoot, execIdentity: exec });
    }
    f_consistencyOkCache.add(dataDir);
    return; // 命中承载服务且同源：放行
  }
  f_consistencyOkCache.add(dataDir);
}

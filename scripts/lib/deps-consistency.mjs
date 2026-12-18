import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { i_stackOf } from './stack-support/lang-router.mjs';

// BUG-20261215-004 依赖一致性防御预检：核对项目根 node_modules 里实际安装的依赖版本与
// package-lock.json 声明是否一致。ATB 在两个动手时点前调用本检查——发起项目根全量测试之前
// （batch.mjs f_runRoundFullTest 与 cron-tasks.mjs 定时运行链路）、收口合回之前（worktree.mjs
// 的 f_mergeBack / f_mergeBackAsync 孪生入口）——装错版本时不往下执行，提示点名包名、实际
// 安装版本、锁文件声明版本与修复命令，避免带着旧版本跑测试与合回后大片失败且报错指向业务。
// 核对只读两个已知位置的 JSON 并比较版本字符串，无网络访问；本项目约定依赖写精确版本，
// 因此锁文件声明也等于清单声明。核对范围只限「项目根必须自己提供的包」：从根清单出发沿
// 锁文件做可达性遍历——依赖库调试模式（node_modules 里包是本地链接）时，链接包的传递
// 依赖由链接目标自己的 node_modules 提供，npm 会把它们从项目根移除，这些包不进核对集合，
// 避免把正常状态误报成「未安装」挡住收口合回（BUG-20261217-025）。

// 提示固定前缀：拒绝原因都以它开头，供 fulltest 复测入口识别「依赖核对拒绝」这类启动前拦截
//（复用既有 start-failed 展示位，不新增留痕字段）。
export const i_DEPS_CONSISTENCY_PREFIX = '依赖一致性核对未通过';

// 内部：按 npm 提升规则在锁文件 packages 映射里找依赖的安装条目键：先找当前包路径下的
// node_modules/<依赖>，没有再逐级向上直到顶层 node_modules/<依赖>；都找不到返回 null
//（锁文件里没有的依赖无法核对，原口径也不报）。
function f_resolveLockKey(packages, fromKey, name) {
  let key = fromKey;
  for (;;) {
    const candidate = key ? `${key}/node_modules/${name}` : `node_modules/${name}`;
    if (Object.prototype.hasOwnProperty.call(packages, candidate)) return candidate;
    if (!key) return null;
    const cut = key.lastIndexOf('/node_modules/');
    key = cut >= 0 ? key.slice(0, cut) : (key.startsWith('node_modules/') ? '' : null);
    if (key === null) return null;
  }
}

// 内部：算出「项目根必须自己提供的包」的顶层安装键集合（BUG-20261217-025）。从锁文件根
// 条目（packages[""]）的 dependencies / devDependencies / optionalDependencies 出发，沿每个包
// 条目的 dependencies / peerDependencies / optionalDependencies 做可达性遍历，依赖解析按
// f_resolveLockKey 的提升规则。遇到实装目录是符号链接的包（含锁文件 link: true 条目，即
// npm install --no-save 本地链接等调试形态）不展开它的依赖——它的传递依赖由链接目标自己的
// node_modules 提供，它自己也不进集合；锁文件条目 optional: true 照常展开（它的普通依赖
// 仍会被核对），条目本身由循环的既有口径跳过。环状依赖用已访问集合防重复展开。
function f_requiredTopKeys(packages, projectRoot) {
  const required = new Set();
  const visited = new Set();
  const root = packages[''];
  const queue = [];
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    const deps = root && typeof root === 'object' ? root[field] : null;
    for (const name of Object.keys(deps && typeof deps === 'object' ? deps : {})) {
      const key = f_resolveLockKey(packages, '', name);
      if (key) queue.push(key);
    }
  }
  while (queue.length) {
    const key = queue.pop();
    if (visited.has(key)) continue;
    visited.add(key);
    const entry = packages[key];
    if (!entry || typeof entry !== 'object') continue;
    let linked = entry.link === true;
    if (!linked) {
      try {
        linked = fs.lstatSync(path.join(projectRoot, key)).isSymbolicLink();
      } catch {
        linked = false; // 实装目录不存在：当普通包处理，是否安装由循环核对
      }
    }
    if (linked) continue; // 链接包：依赖由链接目标提供，不展开、不进集合
    if (!key.includes('/node_modules/')) required.add(key); // 只核对顶层实装，嵌套安装不核对
    for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      const deps = entry[field];
      for (const name of Object.keys(deps && typeof deps === 'object' ? deps : {})) {
        const depKey = f_resolveLockKey(packages, key, name);
        if (depKey) queue.push(depKey);
      }
    }
  }
  return required;
}

// 内部：核对项目根依赖一致性。返回 { ok: true, problems: [] }（一致或按约定跳过）或
// { ok: false, problems }；problems 元素为 { name, declared, installed }，installed 为 null
// 表示该包目录未安装。跳过口径（与 design 风险边界一致）：
// - 项目没有 package.json（根清单存在性判断经 stack-support 的 package-info，REQ-20261218-003）、
//   没有 package-lock.json、或锁文件解析失败 / 无 packages 映射：跳过；
// - 锁文件条目 optional: true（可选依赖未安装是合法状态）与 link: true（工作区/本地链接，
//   锁内无版本可比）的条目：跳过；
// - 实装目录是符号链接（npm install --no-save 本地链接等本地开发状态，版本随链接目标走）：
//   跳过，不当作漂移证据；
// - 只经由本地链接包引入的传递依赖不核对：核对集合按 f_requiredTopKeys 的可达性计算，
//   链接包不展开，只经它引入的包（含多级传递、peerDependencies / optionalDependencies 声明）
//   不在集合里，不要求装在项目根（BUG-20261217-025）；
// - 只看顶层 node_modules/<包名> 条目，嵌套安装（node_modules/a/node_modules/b）不属项目根顶层。
// 只认 npm 的 package-lock.json：pnpm / yarn / bun 的锁文件不是它，按「无锁文件」跳过。
export function i_depsConsistencyOf(projectRoot) {
  const f_consistent = { ok: true, problems: [] };
  try {
    // 根清单存在性判断经 stack-support 的 package-info（REQ-20261218-003）：经 lang-router 静态
    // 路由取得栈对象用裸名方法 hasManifest，不直接导入契约文件取用 i_ 导出。
    if (!i_stackOf('js')['package-info'].hasManifest(projectRoot)) return f_consistent;
    const lock = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package-lock.json'), 'utf8'));
    const packages = lock && typeof lock === 'object' ? lock.packages : null;
    if (!packages || typeof packages !== 'object') return f_consistent;
    const problems = [];
    const required = f_requiredTopKeys(packages, projectRoot);
    for (const [key, entry] of Object.entries(packages)) {
      if (!required.has(key)) continue; // 只核对项目根必须自己提供的包
      if (!key.startsWith('node_modules/')) continue;
      const name = key.slice('node_modules/'.length);
      if (!name || name.includes('/node_modules/')) continue;
      if (!entry || typeof entry !== 'object' || entry.optional === true || entry.link === true) continue;
      const declared = typeof entry.version === 'string' ? entry.version : null;
      if (!declared) continue;
      const installedDir = path.join(projectRoot, 'node_modules', name);
      let linked = false;
      try {
        linked = fs.lstatSync(installedDir).isSymbolicLink();
      } catch {
        linked = false; // 目录不存在：走下方「未安装」分支
      }
      if (linked) continue;
      let installed = null;
      try {
        const pkg = JSON.parse(fs.readFileSync(path.join(installedDir, 'package.json'), 'utf8'));
        if (pkg && typeof pkg.version === 'string') installed = pkg.version;
      } catch {
        installed = null; // 目录缺失或实装清单损坏：按未安装处理
      }
      if (installed === null || installed !== declared) problems.push({ name, declared, installed });
    }
    return problems.length ? { ok: false, problems } : f_consistent;
  } catch {
    return f_consistent; // 读取过程的意外失败不阻塞动手，按跳过处理
  }
}

// 内部：把核对结果拼成人话提示——多个包不一致时逐个列出（不只在第一个截断），四要素齐备：
// 包名、实际安装版本（或「未安装」）、锁文件声明版本、修复命令（npm install / npm ci）。
export function i_depsConsistencyMessage(problems) {
  const lines = (problems || []).map((p) => (p.installed
    ? `${p.name} 实际安装 ${p.installed}，与 package-lock.json 声明的 ${p.declared} 不一致`
    : `${p.name} 在 package-lock.json 声明为 ${p.declared}，但项目根 node_modules 里未安装`));
  return `${i_DEPS_CONSISTENCY_PREFIX}：${lines.join('；')}。请先在项目根执行 npm install 或 npm ci 修复依赖后再重试`;
}

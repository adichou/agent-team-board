import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// BUG-20261215-004 依赖一致性防御预检：核对项目根 node_modules 里实际安装的依赖版本与
// package-lock.json 声明是否一致。ATB 在两个动手时点前调用本检查——发起项目根全量测试之前
// （batch.mjs f_runRoundFullTest 与 cron-tasks.mjs 定时运行链路）、收口合回之前（worktree.mjs
// 的 f_mergeBack / f_mergeBackAsync 孪生入口）——装错版本时不往下执行，提示点名包名、实际
// 安装版本、锁文件声明版本与修复命令，避免带着旧版本跑测试与合回后大片失败且报错指向业务。
// 核对只读两个已知位置的 JSON 并比较版本字符串，无网络访问；本项目约定依赖写精确版本，
// 因此锁文件声明也等于清单声明。

// 提示固定前缀：拒绝原因都以它开头，供 fulltest 复测入口识别「依赖核对拒绝」这类启动前拦截
//（复用既有 start-failed 展示位，不新增留痕字段）。
export const i_DEPS_CONSISTENCY_PREFIX = '依赖一致性核对未通过';

// 内部：核对项目根依赖一致性。返回 { ok: true, problems: [] }（一致或按约定跳过）或
// { ok: false, problems }；problems 元素为 { name, declared, installed }，installed 为 null
// 表示该包目录未安装。跳过口径（与 design 风险边界一致）：
// - 项目没有 package.json、没有 package-lock.json、或锁文件解析失败 / 无 packages 映射：跳过；
// - 锁文件条目 optional: true（可选依赖未安装是合法状态）与 link: true（工作区/本地链接，
//   锁内无版本可比）的条目：跳过；
// - 实装目录是符号链接（npm install --no-save 本地链接等本地开发状态，版本随链接目标走）：
//   跳过，不当作漂移证据；
// - 只看顶层 node_modules/<包名> 条目，嵌套安装（node_modules/a/node_modules/b）不属项目根顶层。
// 只认 npm 的 package-lock.json：pnpm / yarn / bun 的锁文件不是它，按「无锁文件」跳过。
export function i_depsConsistencyOf(projectRoot) {
  const f_consistent = { ok: true, problems: [] };
  try {
    if (!fs.existsSync(path.join(projectRoot, 'package.json'))) return f_consistent;
    const lock = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package-lock.json'), 'utf8'));
    const packages = lock && typeof lock === 'object' ? lock.packages : null;
    if (!packages || typeof packages !== 'object') return f_consistent;
    const problems = [];
    for (const [key, entry] of Object.entries(packages)) {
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

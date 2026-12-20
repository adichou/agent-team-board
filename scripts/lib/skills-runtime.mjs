// 技能运行时复制（技能统一从 runtime/skills 读取）：项目内 agent-team-board/runtime/skills/ 是
// 技能与参考文档的唯一运行时位置，根目录 skills/ 只是复制来源。atb 项目从项目根 skills/ 全量
// 复制；其他项目先复制 atb 安装目录的 skills/，再并入项目根 skills/ 的独有文件（同名不覆盖，
// 以安装目录为准并在输出列出跳过清单）。复制是覆盖式刷新，失败只输出警告、不阻断命令主流程。
// 触发时机：atb init / serve / refine next / loop next / loop prompt 五个命令先刷新再执行主流程。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { i_BOARD_REL_DIR } from './core-base.mjs';

// 私有：atb 安装目录里的 skills/（运行中的 atb 脚本所在仓库根下的 skills/，复制第一步的来源）。
const f_INSTALL_SKILLS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'skills');

// 私有：递归收集目录下全部文件的相对路径（POSIX 风格分隔，供同名比对与复制遍历）。
function f_walkFiles(dir, prefix = '') {
  const files = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (fs.statSync(full).isDirectory()) files.push(...f_walkFiles(full, rel));
    else files.push(rel);
  }
  return files;
}

// 私有：把 source 目录整树覆盖复制到 target 目录（逐文件替换，目录按需创建）。
function f_copyTree(source, target) {
  for (const rel of f_walkFiles(source)) {
    const dest = path.join(target, ...rel.split('/'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(source, ...rel.split('/')), dest);
  }
}

// 内部：刷新项目内 runtime/skills/，返回 { ok, skipped, warning }；任何失败不抛错——复制失败
// 输出「未能刷新」警告后命令主流程照常执行。skipped 是项目根 skills/ 里与 atb 安装目录同名、
// 未被复制生效的文件清单（项目根相对路径，如 skills/atb-req/SKILL.md）。
export function i_refreshRuntimeSkills(projectRoot) {
  const runtimeSkillsDir = path.join(projectRoot, i_BOARD_REL_DIR, 'runtime', 'skills');
  const projectSkillsDir = path.join(projectRoot, 'skills');
  const skipped = [];
  try {
    // 第一步：判定项目形态并复制主来源。atb 项目（清单 name=agent-team-board）以项目根
    // skills/ 为准全量复制；其他项目先复制 atb 安装目录的 skills/。
    let manifest = null;
    try {
      manifest = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
    } catch {
      manifest = null; // 清单缺失或损坏：按非 atb 项目处理
    }
    const isAtbRepo = manifest?.name === 'agent-team-board';
    const installedRels = new Set();
    if (isAtbRepo) {
      if (!fs.existsSync(projectSkillsDir)) throw new Error(`来源目录缺失：${projectSkillsDir}`);
      f_copyTree(projectSkillsDir, runtimeSkillsDir);
    } else {
      if (!fs.existsSync(f_INSTALL_SKILLS_DIR)) throw new Error(`来源目录缺失：${f_INSTALL_SKILLS_DIR}`);
      f_copyTree(f_INSTALL_SKILLS_DIR, runtimeSkillsDir);
      for (const rel of f_walkFiles(f_INSTALL_SKILLS_DIR)) installedRels.add(rel);
      // 第二步：并入项目根 skills/ 的独有文件；与安装目录同名的文件不覆盖（安装目录版本为准），
      // 以项目根相对路径列出跳过清单，提示这些文件不会生效。
      if (fs.existsSync(projectSkillsDir)) {
        for (const rel of f_walkFiles(projectSkillsDir)) {
          if (installedRels.has(rel)) {
            skipped.push(`skills/${rel}`);
            continue;
          }
          const dest = path.join(runtimeSkillsDir, ...rel.split('/'));
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(path.join(projectSkillsDir, ...rel.split('/')), dest);
        }
      }
    }
  } catch (error) {
    const warning = `⚠ runtime/skills 未能刷新：${error.message}（技能与参考文档提示词引用的路径可能不是最新，可排查 ${runtimeSkillsDir} 后重试）`;
    console.warn(warning);
    return { ok: false, skipped, warning };
  }
  if (skipped.length) {
    console.warn('⚠ 以下项目根 skills/ 文件与 atb 安装目录同名，runtime/skills 保留安装目录版本，项目根同名文件不会生效：');
    for (const rel of skipped) console.warn(`  - ${rel}`);
  }
  return { ok: true, skipped, warning: null };
}

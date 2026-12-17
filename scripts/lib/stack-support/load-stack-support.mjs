// 栈目录加载校验（REQ-20261218-002 SPEC-04 / SPEC-05 / SPEC-09）：栈目录是否写全、写对的
// 唯一事实源——契约测试（SPEC-06）复用本函数，不另写第二套判断。
// 加载即校验：登记表形态、语言不重复、目录名与语言名一致、每个登记栈文件 version 为 1
// 且必选方法齐全；任一不合规抛错并指出文件相对路径、实际值与原因（不允许带着不合规的
// 栈目录运行）；全部通过返回 { stackDir, languages }。
import { createRequire } from 'node:module';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 私有：内置栈目录——本模块所在目录（scripts/lib/stack-support/）。
const f_BUILTIN_STACK_DIR = path.dirname(fileURLToPath(import.meta.url));

// 私有：各栈文件类型的必选方法表（本期已确认，README SPEC-05）：version 加必选导出方法。
// 其余栈文件类型的必选方法在后续接入条目登记时按同一机制在此补充。
const f_REQUIRED_METHODS = {
  'package-info': ['getName', 'getVersion', 'setVersion', 'getLitenviDependency', 'getLintDependency', 'getLintConfigFile'],
  'code-parser': ['locate', 'listMethods', 'extensions'],
};

// 私有：目录内是否恰好存在某个名字的条目——按目录列表精确比对（大小写敏感），kind 为
// 'dir' 或 'file' 对应 statSync 的类型核对。macOS 等大小写不敏感文件系统上 existsSync /
// require 会把 js 当成 JS 命中，目录名与语言名一致性（SPEC-05）必须用精确列表比对守护。
function f_exactEntry(dir, name, kind) {
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return false; // 目录不存在或不可读：按不存在处理，由调用方给出不合规错误
  }
  if (!names.includes(name)) return false;
  try {
    const stat = fs.statSync(path.join(dir, name));
    return kind === 'dir' ? stat.isDirectory() : stat.isFile();
  } catch {
    return false;
  }
}

// 公开：加载并校验一个栈目录（默认内置目录），同步返回 { stackDir, languages }——languages
// 为登记的语言名数组。栈文件经同步 ESM 加载（Node 22 require(esm)），目录与文件读取经
// lite-fs（与识别层同口径）。
export function loadStackSupport(stackDir = f_BUILTIN_STACK_DIR) {
  const requireModule = createRequire(import.meta.url);
  const registryFile = path.join(stackDir, 'registry.mjs');
  let registry;
  try {
    // eslint-disable-next-line atb/no-business-imports-in-lib -- 人工批准：运行时目录装栈（REQ-20261218-002 待人工决策，2026-12-18），待 atb-eslint-plugin 补豁免口径并升级依赖后移除
    registry = requireModule(registryFile);
  } catch (error) {
    throw new Error(`栈目录加载失败：无法加载登记表 ${registryFile}（原因：${error?.message ?? error}）。`);
  }
  const registryTable = registry?.LANGUAGES;
  if (!Array.isArray(registryTable)) {
    throw new Error(`栈目录不合规：${registryFile} 导出的 LANGUAGES 不是数组（实际类型：${typeof registryTable}），登记表必须是数组。`);
  }
  const seen = new Set();
  for (const entry of registryTable) {
    const language = entry?.language;
    if (typeof language !== 'string' || !language) {
      throw new Error(`栈目录不合规：${registryFile} 的 LANGUAGES 存在缺少 language（非字符串或为空）的登记项。`);
    }
    if (!Array.isArray(entry.files)) {
      throw new Error(`栈目录不合规：${registryFile} 中语言 ${language} 的登记项 files 不是数组。`);
    }
    if (seen.has(language)) {
      throw new Error(`栈目录不合规：${registryFile} 的 LANGUAGES 重复登记语言 ${language}，登记表语言不得重复。`);
    }
    seen.add(language);
    // 目录名必须与语言名的小写形式一致（SPEC-05）：按栈目录列表精确比对——语言目录名
    // 必须恰好是语言的小写名（大小写不一致的兄弟目录也算不合规；macOS 等大小写不敏感
    // 文件系统上按路径读取无法区分 js 与 JS，只能靠顶层列表精确比对）。
    const languageName = language.toLowerCase();
    const languageDir = path.join(stackDir, languageName);
    let topNames = [];
    try {
      topNames = fs.readdirSync(stackDir);
    } catch {
      topNames = []; // 栈目录不可读：按不合规处理
    }
    const sameNameDirs = topNames.filter(name => name.toLowerCase() === languageName);
    if (sameNameDirs.length !== 1 || sameNameDirs[0] !== languageName
      || !f_exactEntry(stackDir, languageName, 'dir')) {
      throw new Error(`栈目录不合规：语言 ${language} 应有同名（小写 ${languageName}）目录，实际不存在或目录名不一致：${languageDir}。`);
    }
    for (const fileType of entry.files) {
      const stackFile = path.join(languageDir, `${fileType}.mjs`);
      // 栈文件按精确名字核对存在性（大小写敏感），再经同步 ESM 加载读导出。
      if (!f_exactEntry(languageDir, `${fileType}.mjs`, 'file')) {
        throw new Error(`栈目录不合规：语言 ${language} 登记的栈文件缺失或名字不一致：${stackFile}。`);
      }
      let mod;
      try {
        // eslint-disable-next-line atb/no-business-imports-in-lib -- 人工批准：运行时目录装栈（REQ-20261218-002 待人工决策，2026-12-18），待 atb-eslint-plugin 补豁免口径并升级依赖后移除
        mod = requireModule(stackFile);
      } catch (error) {
        throw new Error(`栈目录加载失败：无法加载栈文件 ${stackFile}（原因：${error?.message ?? error}）。`);
      }
      // 接口版本号（SPEC-04）：version 不为 1 报错，指出文件与实际版本。
      if (mod?.version !== 1) {
        throw new Error(`栈文件版本不合规：${stackFile} 的 version 应为 1，实际为 ${JSON.stringify(mod?.version)}。`);
      }
      // 必选方法齐全（SPEC-05）：缺失报错并指出文件与方法名。
      for (const method of f_REQUIRED_METHODS[fileType] ?? []) {
        if (typeof mod[method] !== 'function') {
          throw new Error(`栈文件不合规：${stackFile} 缺少必选方法 ${method}（${fileType} 必选方法须齐全）。`);
        }
      }
    }
  }
  return { stackDir, languages: registryTable.map(entry => entry.language) };
}

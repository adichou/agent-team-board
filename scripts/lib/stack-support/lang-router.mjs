// 语言路由（REQ-20261218-002 SPEC-01 / SPEC-02）：当前项目主技术栈语言名的唯一定点——
// 其他模块按扩展名或清单文件名判断技术栈的口径统一收敛到这里，不再各自判断。
// 语言名采用 js / ts / swift（node → js、typescript → ts），与栈目录登记表同名；
// 输出给 Agent 的技术栈标注文字（Node.js / TypeScript / Swift）由调用方（litenvi-policy.mjs）
// 做语言名到标注名的映射，路由本身不输出标注文字（SPEC-03，防止映射扩散）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// 私有：项目 package.json 的 dependencies 或 devDependencies 是否声明 typescript 依赖。
// 清单读取或解析失败按「未声明」处理，不抛错（与 litenvi-policy.mjs 的宽松读口径一致，
// REQ-20261218-002 SPEC-02：清单损坏只影响 ts 是否命中，不影响 js 与整个识别）。
function f_manifestDeclaresTypeScript(projectRoot) {
  try {
    const packageFile = path.join(projectRoot, 'package.json');
    if (!fs.existsSync(packageFile)) return false;
    const manifest = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
    const deps = { ...manifest.dependencies, ...manifest.devDependencies };
    return Object.hasOwn(deps, 'typescript');
  } catch {
    return false; // 清单读取/解析失败：按未声明处理，不在识别层放大故障
  }
}

// 私有：主栈优先序（SPEC-02）：getLanguage 按 swift → ts → js 取第一个命中的语言。
const f_MAIN_LANGUAGE_ORDER = ['swift', 'ts', 'js'];

// 公开：返回项目根命中的全部技术栈语言（SPEC-01 / SPEC-02，识别结果与现行
// litenvi-policy.mjs 一致，仅语言名不同）：
//   · 根目录有 package.json → 命中 js；清单声明 typescript 依赖 → 同时命中 ts；
//   · 根目录有 Package.swift 或 .xcodeproj / .xcworkspace → 命中 swift；
//   · 混合项目全部命中；未识别返回空数组。不抛错。
export function getLanguages(projectRoot) {
  const languages = [];
  if (fs.existsSync(path.join(projectRoot, 'package.json'))) {
    languages.push('js');
    if (f_manifestDeclaresTypeScript(projectRoot)) languages.push('ts');
  }
  let swiftMarker = false;
  try {
    swiftMarker = fs.existsSync(path.join(projectRoot, 'Package.swift'))
      || fs.readdirSync(projectRoot).some(name => /\.(xcodeproj|xcworkspace)$/.test(name));
  } catch {
    swiftMarker = false; // 目录读取失败：Swift 标记按不存在处理，与宽松读口径一致
  }
  if (swiftMarker) languages.push('swift');
  return languages;
}

// 公开：返回当前项目的主技术栈语言名（SPEC-01）：按 swift → ts → js 取第一个命中的；
// 未识别返回空字符串（调用方据此走「未识别到支持的技术栈」提示与 V1 模式，SPEC-08）。
export function getLanguage(projectRoot) {
  const languages = getLanguages(projectRoot);
  return f_MAIN_LANGUAGE_ORDER.find(language => languages.includes(language)) ?? '';
}

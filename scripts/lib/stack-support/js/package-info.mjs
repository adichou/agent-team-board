// REQ-20261218-003 技术栈单文件接入：JS / TS 栈的 package-info——「包配置文件在哪、怎么读」
// 的唯一入口。契约（README「文件与方法」）：导出 i_version（=1，与 REQ-20261218-002 的接口版本
// 口径一致）与七个方法，入参为项目根目录。清单缺失或损坏按未声明返回空，不抛错；文件读写经
// litenvi-node/lite-fs.mjs 门面（与 lib 其他模块同一环境边界，测试经内存卷播种）。
// REQ-20261218-011：模块导出统一 i_ 前缀（包内协作），由 lang-router 静态导入并装配成裸名方法
// 的栈对象，调用方经路由取栈对象使用，不直接导入契约文件取用 i_ 导出。
// 读取方迁移（REQ-20261218-003）：litenvi-policy（litenvi 引入判定）与 deps-consistency（根清单
// 存在性）的根 package.json 直读统一改走本模块（经路由）；ts 目录同契约复用本实现。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// 受控依赖分组与遍历顺序（沿用 build-dep-versions.mjs 的 DEP_GROUPS 口径）
const DEP_GROUPS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
// lint 配置文件探测顺序（README「JS / TS 的默认行为」）：返回第一个存在的
const LINT_CONFIG_CANDIDATES = ['eslint.config.mjs', 'eslint.config.js', 'eslint.config.cjs'];

// 私有：读根目录 package.json 并解析为对象；缺失、不可读、非法 JSON 或顶层不是对象一律返回
// null（按未声明处理，不在读取方放大故障）。
function f_readManifest(projectRoot) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
    return manifest && typeof manifest === 'object' && !Array.isArray(manifest) ? manifest : null;
  } catch {
    return null;
  }
}

// 内部导出：package-info 接口版本（栈目录契约，REQ-20261218-002 SPEC-04 口径；REQ-20261218-011
// 起模块导出统一 i_ 前缀）。
export const i_version = 1;

// 内部导出：包名；清单读不到或损坏返回空字符串
export function i_getName(projectRoot) {
  const manifest = f_readManifest(projectRoot);
  return manifest && typeof manifest.name === 'string' ? manifest.name : '';
}

// 内部导出：版本号字符串；读不到或损坏返回空字符串
export function i_getVersion(projectRoot) {
  const manifest = f_readManifest(projectRoot);
  return manifest && typeof manifest.version === 'string' ? manifest.version : '';
}

// 内部导出：依赖声明清单 [{ name, spec, group }]——受控四分组依序遍历、组内按声明顺序，spec 取
// 清单原值；清单读不到或损坏返回空数组
export function i_getDependencies(projectRoot) {
  const manifest = f_readManifest(projectRoot);
  const deps = [];
  if (!manifest) return deps;
  for (const group of DEP_GROUPS) {
    const entries = manifest[group];
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) continue;
    for (const name of Object.keys(entries)) deps.push({ name, spec: entries[name], group });
  }
  return deps;
}

// 私有：在清单原文上定位顶层 "version" 键的字符串值（返回字面量内容区间 [start, end)，不含
// 引号），找不到返回 null。只跟踪对象 / 数组嵌套深度并跳过字符串字面量内容，深度 1（根对象
// 直下）的键与字符串值才参与定位——嵌套对象里的同名键不算；version 值不是字符串（数字、
// null、对象等）同样定位不到，由调用方按「无法定点写回」处理。
function f_locateTopLevelVersionValue(text) {
  const n = text.length;
  let i = 0;
  const stack = [];
  let currentKey = null;
  while (i < n) {
    const ch = text[i];
    if (ch === '"') {
      const start = i + 1;
      i++;
      while (i < n && text[i] !== '"') {
        if (text[i] === '\\') i++;
        i++;
      }
      if (i >= n) return null; // 字符串未闭合：清单已损坏，无法定点定位
      const end = i;
      i++;
      let j = i;
      while (j < n && (text[j] === ' ' || text[j] === '\t' || text[j] === '\n' || text[j] === '\r')) j++;
      if (stack.length === 1 && stack[0] === '{') {
        if (text[j] === ':') currentKey = text.slice(start, end);
        else if (currentKey === 'version') return { start, end };
      }
      continue;
    }
    if (ch === '{' || ch === '[') {
      stack.push(ch);
      i++;
      continue;
    }
    if (ch === '}' || ch === ']') {
      stack.pop();
      if (stack.length === 1 && stack[0] === '{') currentKey = null; // 嵌套对象闭合：回到顶层键序列
      i++;
      continue;
    }
    i++;
  }
  return null;
}

// 内部导出：把版本号写回包配置文件，保留文件原有格式——只定点替换顶层 version 字段的字符串值
//（其余字节不动，不做解析重排再序列化），写回后清单仍是合法 JSON、缩进与键顺序不变。成功
// 返回 { ok: true }；写入失败返回 { ok: false, reason: 原因 }，原文件内容保持不变；清单没有
// 可定点写回的 version 字段（缺失、非字符串或清单损坏）同样按失败返回原因。
export function i_setVersion(projectRoot, value) {
  if (typeof value !== 'string' || !value) return { ok: false, reason: 'version 值必须是非空字符串' };
  const file = path.join(projectRoot, 'package.json');
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return { ok: false, reason: `清单读取失败：${e && e.message ? e.message : e}` };
  }
  const range = f_locateTopLevelVersionValue(text);
  if (!range) return { ok: false, reason: '清单没有可定点写回的 version 字段（缺失、不是字符串值或清单损坏）' };
  const next = text.slice(0, range.start) + JSON.stringify(value).slice(1, -1) + text.slice(range.end);
  try {
    fs.writeFileSync(file, next, 'utf8');
  } catch (e) {
    return { ok: false, reason: `清单写回失败：${e && e.message ? e.message : e}` };
  }
  return { ok: true };
}

// 内部导出：本栈 litenvi 库依赖名（栈常量，不读清单——清单缺失或损坏时照常返回固定名）
export function i_getLitenviDependency() {
  return 'litenvi-node';
}

// 内部导出：本栈 lint 库依赖名（栈常量，不读清单）
export function i_getLintDependency() {
  return 'eslint';
}

// 内部导出：项目实际使用的 lint 配置文件（根目录相对路径）——按候选顺序取第一个存在的，没有返回空字符串
export function i_getLintConfigFile(projectRoot) {
  for (const name of LINT_CONFIG_CANDIDATES) {
    if (fs.existsSync(path.join(projectRoot, name))) return name;
  }
  return '';
}

// 内部导出：包内协作（deps-consistency 根清单存在性判断等，经路由栈对象的 hasManifest 裸名
// 方法取用）——项目根是否存在 package.json。存在性判断统一走本模块，「包配置文件在哪」的
// 知识不再散在调用方（REQ-20261218-003）。
export function i_hasManifest(projectRoot) {
  return fs.existsSync(path.join(projectRoot, 'package.json'));
}

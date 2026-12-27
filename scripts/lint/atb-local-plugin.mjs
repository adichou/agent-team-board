// ATB 本地 lint 规则（REQ-20261218-002 SPEC-07）：本仓库项目内 plugin 对象，不经
// atb-eslint-plugin 提供、不新增插件条目；由根配置 eslint.config.mjs 以 atb-local 注入接线。
//
// no-stack-detection-outside-stack-support：scripts/lib/ 内、scripts/lib/stack-support/ 以外
// 不允许出现按测试文件扩展名（.swift / .ts / .tsx / .mts / .cts）或栈清单文件名
//（Package.swift / .xcodeproj / .xcworkspace）判断技术栈的代码——技术栈识别统一收敛到
// scripts/lib/stack-support/（lang-router）。package.json 文件名与 .mjs / .js 扩展名不属
// 拦截面（清单读取与 ATB 自身 JS 形态有大量与技术栈识别无关的合法用途）。
// 现有违规经规则 options 的 allowedFiles 豁免（相对项目根路径清单），由后续条目逐个消除。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { parse as f_espreeParse } from 'espree';

// 私有：栈清单文件名标记——字面量出现即按「清单名分流」拦截。
const f_STACK_MANIFEST_MARKERS = ['Package.swift', '.xcodeproj', '.xcworkspace'];

// 私有：测试文件扩展名标记——字面量以其判断测试文件语言即按「扩展名分流」拦截；
// .mjs / .js 与 package.json 明确不拦（README SPEC-07）。
const f_TEST_FILE_EXTENSIONS = ['.swift', '.ts', '.tsx', '.mts', '.cts'];

// 私有：字符串字面量是否含栈识别标记。
function f_literalHitsMarker(value) {
  const text = String(value);
  if (f_STACK_MANIFEST_MARKERS.some(marker => text.includes(marker))) return 'stack-manifest';
  if (f_TEST_FILE_EXTENSIONS.some(ext => text === ext || text.endsWith(ext))) return 'test-extension';
  return null;
}

// 私有：本地规则——拦截字符串字面量与正则字面量中的栈识别标记。
function f_makeNoStackDetectionRule(context) {
  // 豁免清单：options[0].allowedFiles，相对项目根的路径；命中即不报。
  const allowedFiles = Array.isArray(context.options?.[0]?.allowedFiles)
    ? context.options[0].allowedFiles : [];
  const filename = context.filename ?? context.getFilename();
  const relFromRoot = path.relative(context.cwd ?? process.cwd(), filename).split(path.sep).join('/');
  if (allowedFiles.includes(relFromRoot)) return {};
  return {
    Literal(node) {
      if (typeof node.value === 'string') {
        const kind = f_literalHitsMarker(node.value);
        if (kind) {
          context.report({
            node,
            message: `技术栈识别不得在 stack-support 目录外按${kind === 'stack-manifest' ? '栈清单文件名' : '测试文件扩展名'}分流（REQ-20261218-002 SPEC-07）：识别统一收敛到 scripts/lib/stack-support/lang-router.mjs；如属历史遗留，请在规则 options 的 allowedFiles 登记豁免。`,
          });
        }
      }
    },
  };
}

// ===== REQ-20261221-005 SPEC-02 / SPEC-03：公共接口清单一致性（stack-api-manifest-consistency）=====
// 清单 arch/stack-public-api.json、lang-router.mjs 实际导出、i_stackOf 对清单里每种语言实际装配的
// 分组与方法，三者必须完全一致——多一项、少一项、名字对不上都报 error 并指出是哪一项、在哪一处
// 多出来或缺失。原启动门禁（scripts/atb.mjs 的 f_ensureStackSupport，已随本单删除）的三项检查并入
// 本规则：每个分组的 version 常量必须是 1（读代码里的 version，版本期望不来自清单）；清单里标为
// 必选的分组和方法每种语言都要有；code-parser 声明的扩展名跨语言不得重复。核对全部静态进行
//（espree 读源码字面量），不 import 生产模块、不执行被检代码；结构读不出时报错而不是跳过。
// 接线见根配置 eslint.config.mjs：scripts/lib/stack-support/ 目录（lang-router.mjs 与各语言契约
// 文件都在检查范围内——扩展名比对需要读到各语言 code-parser 的声明）。

// 私有：仓库根推导——本规则只接线到 scripts/lib/stack-support/ 内文件，按路径反推仓库根；
// 推导不出（异常接线）时回落 ESLint 的 cwd。
function f_repoRootOf(filename, cwd) {
  const parts = path.resolve(filename).split(path.sep);
  const idx = parts.lastIndexOf('stack-support');
  if (idx >= 2 && parts[idx - 1] === 'lib' && parts[idx - 2] === 'scripts') {
    return parts.slice(0, idx - 2).join(path.sep);
  }
  return cwd;
}

// 私有：AST 通用子节点枚举（跳过父引用与位置元数据）。
function f_astChildren(node) {
  return Object.entries(node).flatMap(([key, value]) => ['parent', 'loc', 'range', 'tokens', 'comments'].includes(key) ? [] : Array.isArray(value) ? value.filter(item => item?.type) : value?.type ? [value] : []);
}

// 私有：按名字找函数声明（i_stackOf / i_extensions 都在模块顶层，先序遍历足够）。
function f_findFunctionDeclaration(node, name) {
  if (node.type === 'FunctionDeclaration' && node.id?.name === name) return node;
  for (const child of f_astChildren(node)) {
    const hit = f_findFunctionDeclaration(child, name);
    if (hit) return hit;
  }
  return null;
}

// 私有：模块具名导出名清单（函数 / 类声明、变量绑定与 export 列表三者都收）。
function f_exportNames(ast) {
  const names = [];
  for (const node of ast.body) {
    if (node.type !== 'ExportNamedDeclaration') continue;
    const declaration = node.declaration;
    if (declaration?.id?.name) names.push(declaration.id.name);
    if (declaration?.type === 'VariableDeclaration') {
      for (const declarator of declaration.declarations) {
        if (declarator.id?.type === 'Identifier') names.push(declarator.id.name);
      }
    }
    for (const spec of node.specifiers ?? []) {
      const exported = spec.exported?.type === 'Identifier' ? spec.exported.name : spec.exported?.value;
      if (exported) names.push(exported);
    }
  }
  return names;
}

// 私有：具名导入映射（本地名 → { source, imported }）——version 标识符沿它解析到契约文件。
function f_importMap(ast) {
  const map = new Map();
  for (const node of ast.body) {
    if (node.type !== 'ImportDeclaration') continue;
    for (const spec of node.specifiers ?? []) {
      if (spec.type === 'ImportSpecifier') {
        map.set(spec.local.name, { source: node.source.value, imported: spec.imported.name });
      }
    }
  }
  return map;
}

// 私有：i_stackOf 的 switch 装配静态提取——{ 语言: { 分组: { methods: Set, version 节点 } } }；
// 结构读不出（找不到函数 / switch / return 对象字面量）返回 null，由调用方报错而不是跳过。
function f_assemblyOf(ast) {
  const fn = f_findFunctionDeclaration(ast, 'i_stackOf');
  if (!fn) return null;
  const sw = fn.body.body.find(statement => statement.type === 'SwitchStatement');
  if (!sw) return null;
  const languages = {};
  for (const arm of sw.cases) {
    if (arm.test?.type !== 'Literal' || typeof arm.test.value !== 'string') continue; // default 分支不带语言
    const returned = (arm.consequent ?? []).find(statement => statement.type === 'ReturnStatement' && statement.argument?.type === 'ObjectExpression');
    if (!returned) return null;
    const groups = {};
    for (const prop of returned.argument.properties ?? []) {
      if (prop.type !== 'Property' || prop.value?.type !== 'ObjectExpression') return null;
      const group = prop.key?.name ?? prop.key?.value;
      const methods = new Set();
      let version = null;
      for (const item of prop.value.properties ?? []) {
        if (item.type !== 'Property') return null;
        const name = item.key?.name ?? item.key?.value;
        if (name === 'version') {
          version = item.value; // version 常量不是方法、不入清单，单独留节点做版本检查
          continue;
        }
        methods.add(name);
      }
      groups[group] = { methods, version };
    }
    languages[arm.test.value] = groups;
  }
  return languages;
}

// 私有：契约文件里导出常量的字面量值——本文件 `export const <名> = 字面量` 直接读；经
// `export { x } from '…'` 或「import + export { x }」具名再导出的，沿再导出链到来源文件读
//（ts 的 package-info / release-info 就是 js 实现的具名再导出）。读不出返回 undefined；
// 只沿栈目录内的相对导入解析，越出栈目录不跟。
function f_exportedConstValue(source, name, contractDir, stackDirAbs, depth = 0) {
  if (depth > 4) return undefined;
  let ast;
  try {
    ast = f_espreeParse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  } catch {
    return undefined;
  }
  for (const node of ast.body) {
    if (node.type !== 'ExportNamedDeclaration') continue;
    const declaration = node.declaration;
    if (declaration?.type === 'VariableDeclaration') {
      for (const declarator of declaration.declarations) {
        if (declarator.id?.name === name && declarator.init?.type === 'Literal') return declarator.init.value;
      }
    }
    if (node.source?.value) {
      for (const spec of node.specifiers ?? []) {
        if ((spec.exported?.name ?? spec.exported?.value) === name && spec.local?.name) {
          const hit = f_constValueFromModule(node.source.value, spec.local.name, contractDir, contractDir, stackDirAbs, depth);
          if (hit !== undefined) return hit;
        }
      }
    }
  }
  // import { x } from 'src' + export { x as <名> }：沿 import 来源读。
  const imports = f_importMap(ast);
  for (const node of ast.body) {
    if (node.type !== 'ExportNamedDeclaration' || node.source?.value || node.declaration) continue;
    for (const spec of node.specifiers ?? []) {
      if ((spec.exported?.name ?? spec.exported?.value) !== name) continue;
      const imported = imports.get(spec.local?.name);
      if (imported) {
        const hit = f_constValueFromModule(imported.source, imported.imported, contractDir, stackDirAbs, depth);
        if (hit !== undefined) return hit;
      }
    }
  }
  return undefined;
}

// 私有：按模块相对路径与导出名读常量值（来源越出栈目录或读不到返回 undefined）。
function f_constValueFromModule(moduleSource, exportName, contractDir, fallbackDir, stackDirAbs, depth) {
  const abs = path.resolve(contractDir ?? fallbackDir, moduleSource);
  const rel = path.relative(stackDirAbs, abs).split(path.sep).join('/');
  if (rel.startsWith('..')) return undefined;
  let source;
  try {
    source = fs.readFileSync(abs, 'utf8');
  } catch {
    return undefined;
  }
  return f_exportedConstValue(source, exportName, path.dirname(abs), stackDirAbs, depth + 1);
}

// 私有：code-parser 源码里 i_extensions 的返回数组字面量（字符串清单）；读不出返回 null。
function f_extensionsOf(source) {
  let ast;
  try {
    ast = f_espreeParse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  } catch {
    return null;
  }
  const fn = f_findFunctionDeclaration(ast, 'i_extensions');
  if (!fn) return null;
  const returned = fn.body.body.find(statement => statement.type === 'ReturnStatement' && statement.argument?.type === 'ArrayExpression');
  if (!returned) return null;
  const extensions = [];
  for (const element of returned.argument.elements ?? []) {
    if (element?.type !== 'Literal' || typeof element.value !== 'string') return null;
    extensions.push(element.value);
  }
  return extensions;
}

// 私有：装配里 version 的静态取值——数字字面量直接取；标识符沿静态导入解析到栈契约文件的
// 导出常量。返回 { value } 或 { error }（读不出时报错，不跳过）。
function f_versionValueOf(versionNode, imports, routerDir, stackDirAbs) {
  if (versionNode?.type === 'Literal') return { value: versionNode.value };
  if (versionNode?.type !== 'Identifier') return { error: 'version 装配值不是数字字面量或可静态解析的版本常量标识符' };
  const imported = imports.get(versionNode.name);
  if (!imported) return { error: `version 装配值 ${versionNode.name} 解析不到静态导入` };
  const contractAbs = path.resolve(routerDir, imported.source);
  const contractRel = path.relative(stackDirAbs, contractAbs).split(path.sep).join('/');
  if (contractRel.startsWith('..')) return { error: `version 装配值 ${versionNode.name} 的导入来源 ${imported.source} 不在栈目录内` };
  let source;
  try {
    source = fs.readFileSync(contractAbs, 'utf8');
  } catch {
    return { error: `version 装配值 ${versionNode.name} 指向的契约文件 ${contractRel} 读不到` };
  }
  const value = f_exportedConstValue(source, imported.imported, path.dirname(contractAbs), stackDirAbs, 0);
  if (value === undefined) return { error: `契约文件 ${contractRel} 里读不到导出常量 ${imported.imported} 的字面量值` };
  return { value };
}

// 私有：路由文件（lang-router.mjs）的三方一致性核对——清单 vs 导出 vs 装配，加版本与必选检查。
function f_checkStackApiRouterConsistency(report, source, stackDirAbs) {
  let ast;
  try {
    ast = f_espreeParse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  } catch (error) {
    report(`lang-router.mjs 解析失败，公共接口清单一致性无法核对：${String(error?.message ?? error)}`);
    return;
  }
  // 清单读取：缺失或坏 JSON 直接报错（清单是公共接口的唯一事实源，没有它一致性无从谈起）。
  let manifest = null;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(stackDirAbs, '..', '..', '..', 'arch', 'stack-public-api.json'), 'utf8'));
  } catch {
    manifest = null;
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    report('公共接口清单缺失或不可读：arch/stack-public-api.json 必须存在且为合法 JSON 对象（清单是公共接口的唯一事实源，一致性核对无法进行）。');
  }
  const exports = f_exportNames(ast);
  const assembly = f_assemblyOf(ast);
  if (!assembly) {
    report('lang-router.mjs 结构突变：找不到 i_stackOf 的 switch 装配对象字面量，公共接口一致性无法静态核对（装配必须保持「按语言 switch + 分组对象字面量」形态）。');
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) || !assembly) return;

  // —— 门面导出比对：清单 exports 与 lang-router.mjs 实际导出互为镜像 ——
  const listedExports = Array.isArray(manifest.exports) ? manifest.exports : null;
  if (!listedExports) {
    report('清单结构不合规：arch/stack-public-api.json 顶层 exports 应为字符串数组（门面全部导出函数名）。');
  } else {
    for (const name of exports) {
      if (!listedExports.includes(name)) {
        report(`公共接口清单不一致（多一项）：lang-router.mjs 导出了 ${name}，清单 exports 没有登记它——新增接口须先在清单登记（流程见技术栈接入指南）。`);
      }
    }
    for (const name of listedExports) {
      if (!exports.includes(name)) {
        report(`公共接口清单不一致（少一项）：清单 exports 登记了 ${name}，lang-router.mjs 没有这个导出——清单与代码必须同步修改。`);
      }
    }
  }

  // —— 分组与方法比对（清单 methods 为「语言 → 方法名 → 布尔」对象口径）——
  const groups = manifest.groups && typeof manifest.groups === 'object' && !Array.isArray(manifest.groups) ? manifest.groups : null;
  if (!groups) {
    report('清单结构不合规：arch/stack-public-api.json 顶层 groups 应为对象（键为分组名，methods 按语言列「方法名 → 布尔」）。');
    return;
  }
  const imports = f_importMap(ast);
  const routerDir = path.dirname(path.join(stackDirAbs, 'lang-router.mjs'));
  // 装配侧 → 清单：多出的分组 / 方法，逐项版本检查（版本期望固定为 1，不来自清单）。
  for (const [language, languageGroups] of Object.entries(assembly)) {
    for (const [group, groupDef] of Object.entries(languageGroups)) {
      const listedGroup = groups[group];
      const listedMethods = listedGroup?.methods?.[language];
      if (!listedGroup) {
        report(`公共接口清单不一致（多一项）：lang-router.mjs 为 ${language} 语言装配了分组 ${group}，清单 groups 没有登记这个分组——新增接口须先在清单登记。`);
      } else if (listedMethods === undefined) {
        report(`公共接口清单不一致（少一项）：清单 groups.${group}.methods 没有为 ${language} 语言登记，lang-router.mjs 却装配了该分组。`);
      } else if (listedMethods !== null && typeof listedMethods === 'object' && !Array.isArray(listedMethods)) {
        for (const method of groupDef.methods) {
          if (!(method in listedMethods)) {
            report(`公共接口清单不一致（多一项）：lang-router.mjs 为 ${language} 的 ${group} 装配了方法 ${method}，清单没登记它——新增接口须先在清单登记。`);
          }
        }
        for (const [method, required] of Object.entries(listedMethods)) {
          if (!groupDef.methods.has(method)) {
            report(`公共接口清单不一致（少一项）：清单为 ${language} 的 ${group} 登记了方法 ${method}${required === true ? '（标为必选）' : ''}，i_stackOf 没有装配它${required === true ? '——清单标为必选的方法每种语言都必须有' : ''}。`);
          }
        }
      } else {
        report(`清单结构不合规：groups.${group}.methods.${language} 应为「方法名 → 布尔」对象。`);
      }
      const version = f_versionValueOf(groupDef.version, imports, routerDir, stackDirAbs);
      if (version.error) {
        report(`栈文件版本无法静态核对：${language}/${group} 的 ${version.error}（version 必须能静态读出且为 1）。`);
      } else if (version.value !== 1) {
        report(`栈文件版本不合规：${language}/${group} 的 version 应为 1，实际为 ${JSON.stringify(version.value)}（版本核对由本规则在开发期承担，不再设启动门禁）。`);
      }
    }
  }
  // 清单侧 → 装配：清单登记了但没装配的分组（整语言缺失或该分组缺失都点名）。
  for (const [group, listedGroup] of Object.entries(groups)) {
    const methods = listedGroup?.methods;
    if (!methods || typeof methods !== 'object' || Array.isArray(methods)) {
      if (methods !== undefined) report(`清单结构不合规：groups.${group}.methods 应为「语言 → 方法对象」。`);
      continue;
    }
    for (const language of Object.keys(methods)) {
      if (!assembly[language]?.[group]) {
        const required = Array.isArray(listedGroup?.requiredIn) && listedGroup.requiredIn.includes(language);
        report(`公共接口清单不一致（少一项）：清单为 ${language} 语言登记了分组 ${group}${required ? '（requiredIn 标为必选）' : ''}，lang-router.mjs 的 i_stackOf 没有装配它。`);
      }
    }
    for (const language of Array.isArray(listedGroup?.requiredIn) ? listedGroup.requiredIn : []) {
      if (!(language in methods)) {
        report(`清单结构不合规：groups.${group}.requiredIn 声明了 ${language}，但 groups.${group}.methods 没有该语言的登记。`);
      }
    }
  }
}

// 私有：code-parser 契约文件的扩展名冲突核对——本文件（可能带探针改动）的声明读被检源码，
// 其他语言的声明读仓库真实盘；同一扩展名跨语言重复即报错并点名冲突的两个栈。
function f_checkStackParserExtensionConflicts(report, source, language, stackDirAbs) {
  const own = f_extensionsOf(source);
  if (own === null) {
    report(`无法静态核对扩展名：${language}/code-parser.mjs 的 i_extensions 缺少返回数组字面量（扩展名跨语言比对需要读到各语言 code-parser 的声明）。`);
    return;
  }
  let languageDirs = [];
  try {
    languageDirs = fs.readdirSync(stackDirAbs, { withFileTypes: true }).filter(item => item.isDirectory()).map(item => item.name);
  } catch {
    report('无法静态核对扩展名：栈目录 scripts/lib/stack-support 读不到（扩展名跨语言比对需要各语言 code-parser 的声明）。');
    return;
  }
  for (const other of languageDirs) {
    if (other === language) continue;
    const otherAbs = path.join(stackDirAbs, other, 'code-parser.mjs');
    if (!fs.existsSync(otherAbs)) continue; // 该语言没有 code-parser 分组，没有声明可比
    let otherExtensions = null;
    try {
      otherExtensions = f_extensionsOf(fs.readFileSync(otherAbs, 'utf8'));
    } catch {
      otherExtensions = null;
    }
    if (otherExtensions === null) {
      report(`无法静态核对扩展名：${other}/code-parser.mjs 的 i_extensions 读不出数组字面量（扩展名跨语言比对需要读到声明）。`);
      continue;
    }
    for (const extension of own) {
      if (otherExtensions.includes(extension)) {
        report(`扩展名冲突：${extension} 同时由栈 ${language} 与 ${other} 的 code-parser 声明（扩展名跨语言不得重复，冲突方须移除或改用不冲突的扩展名）。`);
      }
    }
  }
}

// 私有：本地规则——公共接口清单一致性（路由文件三方比对 + code-parser 扩展名冲突）。
function f_makeStackApiManifestConsistencyRule(context) {
  return {
    Program(programNode) {
      const filename = context.filename ?? context.getFilename();
      const cwd = context.cwd ?? process.cwd();
      const root = f_repoRootOf(filename, cwd);
      const rel = path.relative(root, filename).split(path.sep).join('/');
      const stackDirAbs = path.join(root, 'scripts', 'lib', 'stack-support');
      const source = (context.sourceCode ?? context.getSourceCode()).getText();
      const report = message => context.report({ node: programNode, message });
      if (rel === 'scripts/lib/stack-support/lang-router.mjs') {
        f_checkStackApiRouterConsistency(report, source, stackDirAbs);
      }
      const parserMatch = rel.match(/^scripts\/lib\/stack-support\/([^/]+)\/code-parser\.mjs$/);
      if (parserMatch) {
        f_checkStackParserExtensionConflicts(report, source, parserMatch[1], stackDirAbs);
      }
    },
  };
}

// 包内协作：本地插件对象——只被根配置 eslint.config.mjs 以 plugins: { 'atb-local': i_atbLocalPlugin }
// 注入（REQ-20261218-002 待人工决策 q2 答复：按仓内访问级别惯例整理导出，包内 i_ 命名，
// 不设默认导出；规则不经 atb-eslint-plugin 分发，无包外使用面）。
export const i_atbLocalPlugin = {
  meta: { name: 'atb-local' },
  rules: {
    'no-stack-detection-outside-stack-support': {
      meta: { type: 'problem', schema: [{ type: 'object', properties: { allowedFiles: { type: 'array', items: { type: 'string' } } }, additionalProperties: false }] },
      create: f_makeNoStackDetectionRule,
    },
    // REQ-20261221-005 SPEC-02 / SPEC-03：公共接口清单一致性（清单 / 导出 / 装配三方 + 版本 / 必选 / 扩展名）。
    'stack-api-manifest-consistency': {
      meta: { type: 'problem', schema: [] },
      create: f_makeStackApiManifestConsistencyRule,
    },
  },
};
